#!/usr/bin/env python3
from __future__ import annotations

import argparse
import base64
import json
import mimetypes
import os
import queue
import re
import subprocess
import sys
import threading
import time
import urllib.parse
import urllib.request
import uuid
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from localgen import DEFAULT_HEIGHT, DEFAULT_STEPS, DEFAULT_WIDTH, VERSION, config_path, load_config, run_generation

CFG = load_config()
JOBS: queue.Queue[dict] = queue.Queue()
LOCK = threading.Lock()
CANCELLED: set[int] = set()
STATE = {"current": None, "queued": [], "recent": []}
NEXT_ID = 1
ACTIVE_PROCESS: subprocess.Popen | None = None
STOP_REQUESTED = False
IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".webp"}


def snapshot():
    with LOCK:
        return json.loads(json.dumps(STATE))


def render_root() -> Path:
    return Path(CFG["render_root"]).resolve()


def upload_root() -> Path:
    p = Path(CFG.get("upload_dir", "~/.cache/local_generator/uploads")).expanduser().resolve()
    p.mkdir(parents=True, exist_ok=True)
    return p


def lora_root() -> Path:
    p = Path(CFG.get("lora_dir", "~/local_generator/loras")).expanduser().resolve()
    p.mkdir(parents=True, exist_ok=True)
    return p


def safe_render_image(rel: str, *, must_exist: bool = True) -> Path:
    root = render_root()
    target = (root / urllib.parse.unquote(rel)).resolve()
    try:
        target.relative_to(root)
    except ValueError as exc:
        raise ValueError("Invalid render path") from exc
    if target.suffix.lower() not in IMAGE_EXTS:
        raise ValueError("Not a render image")
    if must_exist and not target.is_file():
        raise FileNotFoundError("Render not found")
    return target


def secure_wipe(path):
    """Overwrite file bytes with random data, flush, then unlink.
    Best-effort on APFS/SSD (not forensic-proof); returns bytes wiped."""
    try:
        size = path.stat().st_size
        with open(path, "r+b") as f:
            chunk = 1024 * 1024
            written = 0
            while written < size:
                n = min(chunk, size - written)
                f.write(os.urandom(n))
                written += n
            f.flush()
            os.fsync(f.fileno())
        path.unlink()
        return size
    except OSError:
        return 0


def safe_web_input(path_text: str) -> str:
    p = Path(path_text).expanduser().resolve()
    allowed = (render_root(), upload_root())
    if not p.is_file() or p.suffix.lower() not in IMAGE_EXTS:
        raise ValueError("Init image is missing or unsupported")
    if not any(_is_under(p, root) for root in allowed):
        raise ValueError("Web init images must come from the gallery or Local Generator upload cache")
    return str(p)


def _is_under(path: Path, root: Path) -> bool:
    try:
        path.relative_to(root)
        return True
    except ValueError:
        return False


def image_search_web(query, mature=False):
    import re, html as htmlmod, urllib.request, json as jsonmod, random as randommod
    ua = {"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36"}
    results = []
    seen = set()
    def add(thumb, full):
        if not full or full in seen:
            return
        seen.add(full)
        results.append({"thumb": thumb or full, "full": full, "title": ""})
    for page_num in (1, 2):
        try:
            url = "https://api.openverse.org/v1/images/?q=" + urllib.parse.quote(query) + "&page_size=50&page=" + str(page_num) + ("&mature=true" if mature else "")
            req = urllib.request.Request(url, headers=ua)
            data = jsonmod.loads(urllib.request.urlopen(req, timeout=15).read().decode("utf-8", "ignore"))
            for item in data.get("results", []):
                add(item.get("thumbnail"), item.get("url"))
        except Exception:
            pass
    for first in (1, 36):
        try:
            url = "https://www.bing.com/images/search?q=" + urllib.parse.quote(query) + "&safesearch=" + ("off" if mature else "moderate") + "&first=" + str(first)
            req = urllib.request.Request(url, headers=ua)
            page = htmlmod.unescape(urllib.request.urlopen(req, timeout=15).read().decode("utf-8", "ignore"))
            murls = re.findall(r'"murl":"(https?://[^"]+)"', page)
            turls = re.findall(r'"turl":"(https?://[^"]+)"', page)
            for i, mu in enumerate(murls):
                thumb = turls[i] if i < len(turls) else mu
                add(thumb, mu)
        except Exception:
            pass
    try:
        url = "https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrsearch=" + urllib.parse.quote(query) + "&gsrnamespace=6&gsrlimit=30&prop=imageinfo&iiprop=url|mime&iiurlwidth=400"
        req = urllib.request.Request(url, headers=ua)
        data = jsonmod.loads(urllib.request.urlopen(req, timeout=15).read().decode("utf-8", "ignore"))
        for pg in (data.get("query", {}).get("pages", {}) or {}).values():
            info = (pg.get("imageinfo") or [{}])[0]
            if info.get("mime") in ("image/jpeg", "image/png", "image/webp", "image/gif"):
                add(info.get("thumburl"), info.get("url"))
    except Exception:
        pass
    randommod.shuffle(results)
    if results:
        return results, "mixed"
    return results, "none"




def battery_status() -> dict:
    result = {"available": False, "percent": None, "source": None, "charging": None}
    if sys.platform != "darwin":
        return result
    try:
        text = subprocess.check_output(["pmset", "-g", "batt"], text=True, stderr=subprocess.DEVNULL, timeout=2)
        m = re.search(r"(\d+)%", text)
        source = "AC" if "AC Power" in text else ("Battery" if "Battery Power" in text else None)
        result.update({"available": bool(m), "percent": int(m.group(1)) if m else None, "source": source, "charging": "charging" in text.lower() and "not charging" not in text.lower()})
    except Exception:
        pass
    return result


def list_loras() -> list[dict]:
    root = lora_root()
    found = []
    try:
        for p in root.rglob("*.safetensors"):
            if len(found) >= 200:
                break
            found.append({"name": str(p.relative_to(root)), "path": str(p.resolve())})
    except Exception:
        pass
    found.sort(key=lambda x: x["name"].lower())
    return found


def gallery(limit=300):
    root = render_root()
    if not root.exists():
        return []
    items = []
    for meta_path in root.rglob("*.json"):
        try:
            m = json.loads(meta_path.read_text())
            image = Path(m.get("output_path", "")).resolve()
            rel = image.relative_to(root)
            if image.exists() and image.suffix.lower() in IMAGE_EXTS:
                stat = image.stat()
                items.append({
                    "prompt": m.get("prompt", ""), "negative_prompt": m.get("negative_prompt", ""),
                    "seed": m.get("seed"), "steps": m.get("steps"), "size": m.get("size", {}),
                    "guidance": m.get("guidance"), "lora": m.get("lora", ""), "lora_scale": m.get("lora_scale"),
                    "init_image": m.get("init_image", ""), "image_strength": m.get("image_strength"),
                    "battery_stop_limit": m.get("battery_stop_limit"), "profile": m.get("profile", "default"),
                    "timestamp": m.get("timestamp", ""), "duration": m.get("duration"),
                    "model_path": m.get("model_path", ""), "generator_path": m.get("generator_path", ""),
                    "output_path": str(image), "filename": image.name, "path": str(rel),
                    "url": "/renders/" + urllib.parse.quote(str(rel)), "mtime": stat.st_mtime, "bytes": stat.st_size,
                })
        except Exception:
            continue
    items.sort(key=lambda x: x["mtime"], reverse=True)
    for item in items:
        item.pop("mtime", None)
    return items[:limit]


def set_active_process(proc):
    global ACTIVE_PROCESS
    with LOCK:
        ACTIVE_PROCESS = proc


def worker():
    global STOP_REQUESTED
    while True:
        job = JOBS.get()
        job_id = int(job["id"])
        with LOCK:
            if job_id in CANCELLED:
                CANCELLED.discard(job_id)
                STATE["queued"] = [j for j in STATE["queued"] if j["id"] != job_id]
                JOBS.task_done()
                continue
            STATE["queued"] = [j for j in STATE["queued"] if j["id"] != job_id]
            STATE["current"] = {**job, "state": "running", "progress": 0, "message": "Starting render", "started": time.time(), "logs": []}
            STOP_REQUESTED = False

        def status_cb(update):
            with LOCK:
                current = STATE["current"]
                if current and current.get("id") == job_id:
                    line = update.pop("log_line", None)
                    if line:
                        logs = current.setdefault("logs", [])
                        logs.append(line)
                        del logs[:-80]
                    current.update(update)

        try:
            meta = run_generation(
                prompt=job["prompt"], width=job["width"], height=job["height"], steps=job["steps"],
                seed=job.get("seed"), output_name=job.get("output_name"),
                negative_prompt=job.get("negative_prompt"), guidance=job.get("guidance"),
                lora=job.get("lora"), lora_scale=job.get("lora_scale"),
                init_image=job.get("init_image"), image_strength=job.get("image_strength"),
                battery_stop_limit=job.get("battery_stop_limit"), profile=job.get("profile"),
                status_cb=status_cb, process_cb=set_active_process, cfg=CFG,
            )
            done = {**job, "state": "complete", "progress": 100, "message": "Render complete", "metadata": meta, "finished": time.time()}
        except Exception as exc:
            msg = "Render stopped" if STOP_REQUESTED else str(exc)
            done = {**job, "state": "stopped" if STOP_REQUESTED else "error", "message": msg, "finished": time.time()}
        with LOCK:
            STATE["recent"].insert(0, done)
            STATE["recent"] = STATE["recent"][:40]
            STATE["current"] = None
            STOP_REQUESTED = False
        JOBS.task_done()


threading.Thread(target=worker, name="localgen-worker", daemon=True).start()

HTML = r'''<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Local Generator</title>
<style>
:root{color-scheme:dark;--bg:#090b0f;--panel:#12161c;--line:#2a313b;--muted:#8f9baa;--text:#f4f6f8;--danger:#ff7474;background:var(--bg);color:var(--text);font:14px ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}*{box-sizing:border-box}body{margin:0;background:radial-gradient(circle at 18% -10%,#1b2636 0,transparent 34%),var(--bg)}button,input,textarea,select{font:inherit}.wrap{max-width:1420px;margin:auto;padding:24px}.topbar,.row,.gallery-head,.queue-head{display:flex;align-items:center;gap:10px}.topbar{justify-content:space-between;margin-bottom:15px;flex-wrap:wrap}.brand{display:flex;gap:9px;align-items:center}.brand h1{margin:0;font-size:24px}.pill{border:1px solid var(--line);background:#111821;border-radius:99px;padding:5px 9px;font-size:11px;color:#d6deea}.good:before{content:"";display:inline-block;width:7px;height:7px;border-radius:50%;background:#89e58f;margin-right:6px}.top{display:grid;grid-template-columns:minmax(0,1fr) 370px;gap:16px}.card{background:linear-gradient(180deg,#13181f,#10141a);border:1px solid var(--line);border-radius:15px;padding:17px;box-shadow:0 14px 40px #0005}.composer textarea,.composer input,.composer select,.search{width:100%;background:#090d12;border:1px solid #303846;color:#fff;border-radius:9px;padding:10px;outline:none}.composer textarea{min-height:140px;resize:vertical}.composer textarea:focus,.composer input:focus,.composer select:focus,.search:focus{border-color:#68788d}.presets{display:flex;gap:7px;flex-wrap:wrap;margin:10px 0}.btn,.preset,.tiny{cursor:pointer;border:1px solid #343c48;background:#171d25;color:#f7f8fa;border-radius:8px;padding:8px 11px}.btn:hover,.preset:hover,.tiny:hover{background:#222a35}.preset.active{background:#edf3ff;color:#090c10}.grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px}.field label{display:block;margin:0 0 4px;color:#d5dbe4;font-size:11px}.advanced{margin-top:12px;border:1px solid #272f39;border-radius:11px;background:#0c1117}.advanced summary{cursor:pointer;padding:11px 13px;color:#dfe6ef;font-weight:700}.advanced-body{padding:0 13px 13px}.advgrid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}.wide2{grid-column:span 2}.filebox{display:grid;grid-template-columns:1fr auto;gap:7px}.file-state{font-size:10px;color:var(--muted);margin-top:4px;word-break:break-all}.paste-image-field{width:100%;min-height:42px;display:flex;align-items:center;padding:10px;background:#090d12;border:1px solid #303846;color:#aeb9c7;border-radius:9px;outline:none;cursor:text;user-select:none}.paste-image-field:focus{border-color:#8191a7;box-shadow:0 0 0 2px #8191a722;color:#eef4ff}.paste-image-field.ready{color:#bce8c5;border-color:#476b50}.primary{width:100%;margin-top:11px;border:0;background:#edf3ff;color:#080b0f;border-radius:9px;padding:12px 15px;font-weight:800;cursor:pointer}.primary:hover{filter:brightness(.95)}.kbd,.sub{color:var(--muted);font-size:11px}.kbd{text-align:center;margin-top:5px}.status{position:sticky;top:14px;align-self:start}.status h2,.gallery-head h2{margin:0;font-size:16px}.status-line{font-weight:750;margin-top:12px}.bar{height:8px;background:#262d36;border-radius:99px;overflow:hidden;margin:10px 0}.bar i{display:block;height:100%;width:0;background:#eef4ff;transition:width .2s}.mono{font:11px ui-monospace,SFMono-Regular,Menlo,monospace;line-height:1.45;word-break:break-word;color:#c7d0dc}.stop{width:100%;margin-top:9px;border:1px solid #61333a;background:#2c161a;color:#ffd6d6;border-radius:8px;padding:8px;cursor:pointer;display:none}.queue-head{justify-content:space-between;margin-top:15px}.queue-head h3{margin:0;font-size:13px}.linkbtn{border:0;background:transparent;color:#9eb0c7;cursor:pointer;padding:3px}.queue{list-style:none;margin:7px 0 0;padding:0;max-height:210px;overflow:auto;display:grid;gap:5px}.qitem{display:grid;grid-template-columns:24px 1fr auto;gap:7px;align-items:center;background:#0d1116;border:1px solid #232a33;border-radius:8px;padding:7px}.qitem[draggable="true"]{cursor:grab}.qitem.dragging{opacity:.45;border-color:#8298b4}.qitem.dragover-top{border-top:2px solid #dce8f8}.qdrag{font-size:13px;color:#687687;text-align:center;cursor:grab;user-select:none}.qprompt{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11px}.qmeta{color:#7f8b9a;font-size:9px}.xbtn{border:0;background:transparent;color:#9aa6b5;font-size:16px;cursor:pointer}.error{margin-top:9px;padding:8px;border-radius:7px;background:#35191d;border:1px solid #673139;color:#ffc2c2;font-size:10px;display:none}.logwrap{margin-top:10px;border-top:1px solid #252b33;padding-top:9px}.log{max-height:150px;overflow:auto;white-space:pre-wrap;background:#080b0f;border:1px solid #232a33;border-radius:7px;padding:8px;color:#aeb9c7}.engine{margin-top:10px;border-top:1px solid #252b33;padding-top:9px;color:#84909e;font-size:9px;line-height:1.45;word-break:break-all}.gallery-card{margin-top:16px}.gallery-head{display:grid;grid-template-columns:auto minmax(180px,380px) auto;gap:9px}.gallery{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:11px;margin-top:13px}.tile{background:#0d1116;border:1px solid #242b34;border-radius:12px;overflow:hidden;transition:.15s}.tile.selected{border-color:#9fb9df;box-shadow:0 0 0 2px #9fb9df55}.selectbox{position:absolute;top:8px;right:8px;z-index:3;width:22px;height:22px;accent-color:#edf3ff;cursor:pointer;display:none}.selecting .selectbox{display:block}.bulkbar{display:flex;align-items:center;gap:7px;flex-wrap:wrap}.bulkbar .danger{border-color:#6f3038;background:#30171b;color:#ffd8dc}.bulkbar .danger:disabled{opacity:.4;cursor:not-allowed}.select-count{color:#aeb9c7;font-size:11px}.tile:hover{transform:translateY(-2px);border-color:#3a4553}.imagewrap{position:relative;background:#07090c}.imagewrap img{width:100%;aspect-ratio:1/1;object-fit:contain;display:block;cursor:zoom-in}.badge{position:absolute;top:7px;left:7px;background:#080b0dcc;border:1px solid #ffffff18;border-radius:99px;padding:4px 7px;font-size:9px}.meta{padding:9px}.prompt{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;font-size:11px;line-height:1.4;min-height:45px}.stats{display:flex;gap:7px;flex-wrap:wrap;margin-top:7px;color:#8895a5;font-size:9px}.actions{display:grid;grid-template-columns:repeat(3,1fr);gap:5px;margin-top:8px}.morewrap{position:relative}.moremenu{display:none;position:absolute;right:0;bottom:calc(100% + 6px);z-index:8;min-width:170px;background:#11171e;border:1px solid #303946;border-radius:9px;padding:6px;box-shadow:0 12px 30px #0008}.morewrap.open .moremenu{display:grid;gap:5px}.moremenu .tiny{width:100%;text-align:left}.morelabel{padding:4px 6px 2px;color:#788697;font-size:9px;text-transform:uppercase;letter-spacing:.08em}.tiny{padding:6px 4px;font-size:9px}.tiny.danger:hover{background:#3b171b;border-color:#7a3038}.empty{grid-column:1/-1;padding:32px;text-align:center;color:#778494;border:1px dashed #29313c;border-radius:11px}.toast{position:fixed;right:18px;bottom:18px;background:#edf3ff;color:#090c10;border-radius:9px;padding:9px 12px;font-size:11px;font-weight:700;opacity:0;transform:translateY(9px);pointer-events:none;transition:.2s}.toast.show{opacity:1;transform:none}.modal{position:fixed;inset:0;background:#05070bf2;display:none;align-items:center;justify-content:center;padding:18px;z-index:20}.modal.show{display:flex}.modal-inner{width:min(1380px,96vw);height:min(880px,94vh);display:grid;grid-template-columns:minmax(0,1fr) 330px;background:#0e1319;border:1px solid #2a3340;border-radius:13px;overflow:hidden;box-shadow:0 24px 80px #000c}.modal-stage{position:relative;display:flex;align-items:center;justify-content:center;overflow:hidden;background:#05070a;min-width:0;min-height:0}.modal img{display:block;max-width:82%;max-height:82%;object-fit:contain;background:#05070a;transition:max-width .18s,max-height .18s;cursor:zoom-in}.modal.medium img{max-width:82%;max-height:82%}.modal.fit img{max-width:98%;max-height:98%}.modal-side{padding:15px;overflow:auto;border-left:1px solid #252d36;background:#0d1218}.modal-close{position:fixed;right:21px;top:17px;border:1px solid #ffffff26;background:#0b0e13e6;color:white;border-radius:99px;width:36px;height:36px;font-size:20px;cursor:pointer;z-index:35}.viewer-nav{position:absolute;top:50%;transform:translateY(-50%);z-index:30;pointer-events:auto;touch-action:manipulation;user-select:none;width:46px;height:64px;border:1px solid #ffffff20;background:#080c11cc;color:#fff;border-radius:11px;font-size:30px;cursor:pointer;display:flex;align-items:center;justify-content:center;backdrop-filter:blur(8px)}.viewer-nav:hover{background:#18212ccc}.viewer-nav:disabled{opacity:.25;cursor:default}.viewer-prev{left:14px}.viewer-next{right:14px}.viewer-toolbar{position:absolute;left:50%;bottom:14px;transform:translateX(-50%);z-index:9;display:flex;gap:6px;padding:6px;background:#080c11dd;border:1px solid #ffffff1c;border-radius:11px;backdrop-filter:blur(10px);white-space:nowrap}.viewer-toolbar button{border:1px solid #343e4a;background:#151c24;color:#edf3fb;border-radius:7px;padding:7px 10px;font-size:10px;cursor:pointer}.viewer-toolbar button:hover{background:#222d38}.viewer-counter{position:absolute;top:12px;left:50%;transform:translateX(-50%);z-index:8;background:#080c11cc;border:1px solid #ffffff18;border-radius:99px;padding:5px 9px;color:#c9d3df;font-size:10px}.modal-stage:fullscreen{width:100vw;height:100vh;background:#030507;display:flex;align-items:center;justify-content:center;overflow:hidden}.modal-stage:fullscreen .viewer-toolbar{display:none}.modal-stage:fullscreen .viewer-counter{top:16px}.modal-stage:fullscreen .viewer-prev{left:20px}.modal-stage:fullscreen .viewer-next{right:20px}.modal-stage:fullscreen img{max-width:96vw;max-height:96vh;width:auto;height:auto;object-fit:contain;cursor:default}.modal-stage:fullscreen::backdrop{background:#030507}.modal-meta{margin-top:11px;color:#8f9baa;font:10px ui-monospace,monospace;line-height:1.6;word-break:break-word}@media(max-width:950px){.top{grid-template-columns:1fr}.status{position:static}.grid,.advgrid{grid-template-columns:1fr 1fr}.gallery-head{grid-template-columns:1fr}.modal-inner{grid-template-columns:1fr}.modal-side{display:none}}@media(max-width:560px){.wrap{padding:12px}.actions{grid-template-columns:1fr 1fr}.wide2{grid-column:span 2}}
</style></head><body><div class="wrap">
<div class="topbar"><div class="brand"><h1>Local Generator</h1><span class="pill" id="version">v3</span><span class="pill good" id="enginePill">LOCAL · OFFLINE</span></div><div class="row"><span class="pill" id="battery">Battery …</span><button class="btn" id="openFolder">Renders</button><button class="btn" id="openLoras">LoRAs</button></div></div>
<div class="top"><section class="card composer">
<textarea id="prompt" placeholder="Describe the image…"></textarea>
<div class="presets"><button class="preset" data-preset="portrait">Portrait 768×1024</button><button class="preset" data-preset="landscape">Landscape 1024×640</button><button class="preset" data-preset="square">Square 1024×1024</button></div>
<div class="grid"><div class="field"><label>Width</label><input id="w" type="number" value="1024"></div><div class="field"><label>Height</label><input id="h" type="number" value="576"></div><div class="field"><label>Steps</label><input id="steps" type="number" value="4"></div><div class="field"><label>Seed <span class="sub">blank=random</span></label><input id="seed" type="number" placeholder="random"></div><div class="field"><label>Variations</label><input id="variations" type="number" min="1" max="20" value="1"></div></div>
<details class="advanced"><summary>Advanced controls</summary><div class="advanced-body"><div class="advgrid">
<div class="field wide2"><label>Negative prompt</label><input id="negative" placeholder="Optional"></div><div class="field"><label>Guidance</label><input id="guidance" type="number" step="0.1" placeholder="model default"></div><div class="field"><label>Battery stop % <span class="sub">0=off</span></label><input id="batteryStop" type="number" min="0" max="100" value="0"></div>
<div class="field"><label>Model profile</label><select id="profile"><option value="">Current model</option></select></div><div class="field wide2"><label>LoRA</label><select id="lora"><option value="">None</option></select><div class="file-state">Drop .safetensors into ~/local_generator/loras/</div></div><div class="field"><label>LoRA scale</label><input id="loraScale" type="number" step="0.05" value="1.0"></div>
<div class="field wide2"><label>Init image <span class="sub">paste screenshot</span></label><div class="filebox"><div id="imagePasteField" class="paste-image-field" tabindex="0" role="textbox" aria-label="Paste screenshot here">Click here, then press ⌘V</div><div class="row"><button class="btn" id="pasteImage" type="button">Paste</button><button class="btn" id="clearImage" type="button">Clear</button><button class="btn" id="upscaleInit" type="button">Upscale 4x</button></div></div><div class="file-state" id="imageState">None</div></div><div class="field"><label>Image strength</label><input id="strength" type="number" step="0.05" min="0" max="1" value="0.4"></div><div class="field"><label>Output name</label><input id="out" placeholder="optional.png"></div>
<div class="field wide2"><label>Browse images <span class="sub">Google Images, click a result to use as init</span></label><div class="row"><input id="browseQuery" placeholder="search images"><button class="btn" id="browseBtn" type="button">Search</button><input id="browseRaw" type="checkbox" title="unfiltered" style="opacity:0.25;width:12px;height:12px;margin-left:auto;align-self:center"></div><div id="browseResults" style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;max-height:320px;overflow:auto"></div></div>
</div></div></details>
<label class="checkrow"><input id="priorityQueue" type="checkbox"> Send to top of queue</label><button class="primary" id="add">Add to queue</button><div class="kbd">⌘ + Enter · multiple prompts run one after another</div>
</section>
<aside class="card status"><h2>Status</h2><div class="status-line" id="state">Idle</div><div class="sub" id="detail">Ready</div><div class="bar"><i id="bar"></i></div><div class="mono" id="message"></div><button id="stop" class="stop">Stop current render</button><div class="error" id="lastError"></div>
<div class="queue-head"><h3>Queue <span id="qcount"></span></h3><button class="linkbtn" id="clearQueue">clear</button></div><ul class="queue" id="queue"></ul>
<details class="logwrap"><summary class="sub">Live generator log</summary><pre class="log mono" id="log">No active render.</pre></details><div class="engine" id="engine"></div></aside></div>
<section class="card gallery-card"><div class="gallery-head"><h2>Finished renders <span class="sub" id="gcount"></span></h2><input class="search" id="search" placeholder="Search prompts or filenames"><div class="bulkbar"><button class="tiny" id="selectMode">Select</button><button class="tiny" id="selectAll" style="display:none">Select all</button><button class="tiny" id="clearSelected" style="display:none">Clear</button><button class="tiny danger" id="deleteSelected" style="display:none" disabled>Delete selected</button><span class="select-count" id="selectCount"></span></div></div><div class="gallery" id="gallery"></div></section></div>

<div class="variation-modal" id="variationModal">
  <div class="variation-panel">
    <h3>Variations</h3>
    <div class="vsub" id="variationSource">Create a batch from this render</div>

    <div class="variation-grid">
      <div>
        <label>Number of variations</label>
        <input id="vCount" type="number" min="1" max="20" value="10">
        <div class="quicknums">
          <button class="tiny" type="button" data-vcount="4">4</button>
          <button class="tiny" type="button" data-vcount="10">10</button>
          <button class="tiny" type="button" data-vcount="20">20</button>
        </div>
      </div>

      <div>
        <label>Steps per variation</label>
        <input id="vSteps" type="number" min="1" max="100" value="3">
        <div class="quicknums">
          <button class="tiny" type="button" data-vsteps="1">1</button>
          <button class="tiny" type="button" data-vsteps="3">3</button>
          <button class="tiny" type="button" data-vsteps="6">6</button>
        </div>
      </div>

      <div>
        <label>Seed strategy</label>
        <select id="vSeedMode">
          <option value="sequential">Sequential from source</option>
          <option value="random">Random seeds</option>
          <option value="none">Generator decides</option>
        </select>
      </div>

      <div>
        <label>Guidance</label>
        <input id="vGuidance" type="number" step="0.1" placeholder="Keep source/default">
      </div>

      <div>
        <label>Image strength</label>
        <input id="vStrength" type="number" min="0" max="1" step="0.05" placeholder="Keep source/default">
      </div>

      <div>
        <label>Output prefix</label>
        <input id="vPrefix" type="text" placeholder="variation">
      </div>

      <div class="full">
        <label>Prompt</label>
        <input id="vPrompt" type="text">
        <label class="checkrow">
          <input id="vPreserve" type="checkbox" checked>
          Preserve source profile, LoRA, negative prompt, dimensions and img2img settings when available
        </label>
        <label class="checkrow">
          <input id="vPriorityQueue" type="checkbox">
          Send this variation batch to top of queue
        </label>
      </div>
    </div>

    <div class="vpreview" id="vPreview"></div>

    <div class="variation-actions">
      <button class="tiny" id="vCancel" type="button">Cancel</button>
      <button class="btn" id="vQueue" type="button">Queue variations</button>
    </div>
  </div>
</div>
<div id="upmodal" class="modal"><div class="modal-inner" style="width:min(420px,92vw);height:auto;display:block;padding:24px;text-align:center"><h3 style="margin:0 0 12px">Upscaling <span id="upscale">4</span>x</h3><div class="bar" style="margin:12px 0"><i id="upbar" style="width:0%"></i></div><div id="uptime" class="mono">0s</div><div class="kbd" style="margin-top:8px">Real-ESRGAN is working... gallery refreshes when done</div><button class="btn" id="upcancel" style="margin-top:14px">Close (keeps running)</button></div></div>
<div class="toast" id="toast"></div><div class="modal medium" id="modal"><button class="modal-close" id="modalClose">×</button><div class="modal-inner"><div class="modal-stage" id="modalStage"><button class="viewer-nav viewer-prev" id="viewerPrev" aria-label="Previous image">‹</button><img id="modalImg"><button class="viewer-nav viewer-next" id="viewerNext" aria-label="Next image">›</button><div class="viewer-counter" id="viewerCounter"></div><div class="viewer-toolbar"><button id="viewerMedium">Medium</button><button id="viewerFit">Fit</button><button id="viewerFullscreen">Fullscreen</button><button id="viewerSteps">+ Steps</button><button id="viewerVariations">Variations…</button></div></div><aside class="modal-side"><h3 id="modalName"></h3><div class="modal-prompt" id="modalPrompt"></div><div class="modal-meta" id="modalMeta"></div></aside></div></div></div></div>
<script>
const $=id=>document.getElementById(id);let galleryData=[],config={},initImage='',selectMode=false,selectedPaths=new Set(),openMorePath=null,variationSourceRender=null,currentViewerRender=null,queueDragActive=false,queueDragId=null;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function toast(s){$('toast').textContent=s;$('toast').classList.add('show');setTimeout(()=>$('toast').classList.remove('show'),1800)}
function fmtDuration(s){s=Number(s||0);if(s<60)return s.toFixed(s<10?1:0)+'s';return Math.floor(s/60)+'m '+Math.round(s%60)+'s'}
async function postJSON(url,body){const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||'Request failed');return j}
const presets={portrait:[768,1024],landscape:[1024,640],square:[1024,1024]};function updatePreset(){$$('preset').forEach(b=>b.classList.toggle('active',presets[b.dataset.preset][0]==+$('w').value&&presets[b.dataset.preset][1]==+$('h').value))}function $$(cls){return document.querySelectorAll('.'+cls)}
$$('preset').forEach(b=>b.onclick=()=>{$('w').value=presets[b.dataset.preset][0];$('h').value=presets[b.dataset.preset][1];updatePreset()});$('w').oninput=$('h').oninput=updatePreset;
$('prompt').value=localStorage.getItem('localgen.promptDraft')||'';$('prompt').oninput=()=>localStorage.setItem('localgen.promptDraft',$('prompt').value);
document.addEventListener('keydown',e=>{
  if($('variationModal').classList.contains('show')){
    if(e.key==='Escape')closeVariationStudio();
    return;
  }

  if(!$('modal').classList.contains('show'))return;

  if(e.key==='ArrowLeft'){
    e.preventDefault();
    viewerMove(-1);
  }else if(e.key==='ArrowRight'){
    e.preventDefault();
    viewerMove(1);
  }else if(e.key==='Escape'){
    if(document.fullscreenElement){
      document.exitFullscreen().catch(()=>{});
    }else{
      closeModal();
    }
  }else if(e.key.toLowerCase()==='f'){
    $('viewerFullscreen').click();
  }else if(e.key.toLowerCase()==='m'){
    $('viewerMedium').click();
  }
});
function updateAddBtn(){const p=$('prompt').value.trim();$('add').textContent=(!p&&initImage)?'Queue variations':'Add to queue';}
async function queueCurrent(){const prompt=$('prompt').value.trim();if(!prompt&&!initImage){toast('Enter a prompt or paste an init image');return}const base={prompt,width:+$('w').value,height:+$('h').value,steps:+$('steps').value,negative_prompt:$('negative').value.trim(),profile:$('profile').value,battery_stop_limit:+$('batteryStop').value,priority:$('priorityQueue').checked};const g=$('guidance').value.trim();if(g!=='')base.guidance=+g;const l=$('lora').value;if(l){base.lora=l;base.lora_scale=+$('loraScale').value}if(initImage){base.init_image=initImage;base.image_strength=+$('strength').value}const seedText=$('seed').value.trim(),out=$('out').value.trim(),n=Math.max(1,Math.min(20,+$('variations').value||1));$('add').disabled=true;$('add').textContent='Queueing…';try{for(let i=0;i<n;i++){const body={...base};if(seedText!=='')body.seed=+seedText+i;if(out)body.output_name=out;await postJSON('/api/jobs',body)}$('prompt').value='';$('out').value='';$('priorityQueue').checked=false;localStorage.removeItem('localgen.promptDraft');toast(n===1?'Queued':'Queued '+n+' variations');refreshStatus()}catch(e){alert(e.message)}finally{$('add').disabled=false;$('add').textContent='Add to queue'}}$('add').onclick=queueCurrent;
async function prioritizeJob(id){
  try{
    await postJSON('/api/jobs/prioritize',{id:+id});
    toast('Moved to top of queue');
    await refreshStatus();
  }catch(e){
    toast(e.message);
  }
}

function bindQueueDrag(){
  const q=$('queue');

  q.querySelectorAll('.qitem').forEach(item=>{
    item.ondragstart=e=>{
      queueDragActive=true;
      queueDragId=+item.dataset.jobId;
      item.classList.add('dragging');
      e.dataTransfer.effectAllowed='move';
      e.dataTransfer.setData('text/plain',String(queueDragId));
    };

    item.ondragend=()=>{
      item.classList.remove('dragging');
      q.querySelectorAll('.dragover-top').forEach(x=>x.classList.remove('dragover-top'));
      queueDragActive=false;
      queueDragId=null;
      refreshStatus();
    };
  });

  q.ondragover=e=>{
    if(queueDragId===null)return;
    e.preventDefault();
    e.dataTransfer.dropEffect='move';
    const first=q.querySelector('.qitem');
    if(first)first.classList.add('dragover-top');
  };

  q.ondragleave=e=>{
    if(!q.contains(e.relatedTarget)){
      q.querySelectorAll('.dragover-top').forEach(x=>x.classList.remove('dragover-top'));
    }
  };

  q.ondrop=async e=>{
    if(queueDragId===null)return;
    e.preventDefault();

    const id=queueDragId;
    q.querySelectorAll('.dragover-top').forEach(x=>x.classList.remove('dragover-top'));

    queueDragActive=false;
    queueDragId=null;

    await prioritizeJob(id);
  };
}

async function cancelJob(id){try{await postJSON('/api/jobs/cancel',{id});toast('Removed from queue');refreshStatus()}catch(e){toast(e.message)}}$('clearQueue').onclick=async()=>{try{await postJSON('/api/jobs/clear',{});toast('Queue cleared');refreshStatus()}catch(e){toast(e.message)}};$('stop').onclick=async()=>{if(!confirm('Stop the current render?'))return;try{await postJSON('/api/jobs/stop',{});toast('Stop requested')}catch(e){toast(e.message)}};
async function refreshStatus(){try{const s=await (await fetch('/api/status',{cache:'no-store'})).json(),c=s.current;if(c){const p=Number.isInteger(c.progress)?c.progress:0,elapsed=c.started?Math.max(0,Date.now()/1000-c.started):Number(c.elapsed||0);$('state').textContent='Rendering · '+c.width+'×'+c.height+' · '+c.steps+' steps';$('detail').textContent=(c.seed!=null?'seed '+c.seed+' · ':'')+fmtDuration(elapsed)+' elapsed';$('bar').style.width=p+'%';$('message').textContent=c.message||'';$('stop').style.display='block';$('log').textContent=(c.logs||[]).join('\n')||'Waiting for generator output…';$('log').scrollTop=$('log').scrollHeight}else{$('state').textContent='Idle';$('detail').textContent=s.queued.length?'Waiting for next job':'Ready';$('bar').style.width='0%';$('message').textContent='';$('stop').style.display='none';$('log').textContent='No active render.'}$('qcount').textContent=s.queued.length?'('+s.queued.length+')':'';if(!queueDragActive){$('queue').innerHTML=s.queued.map((j,i)=>`<li class="qitem" draggable="true" data-job-id="${j.id}"><span class="qdrag" title="Drag to top">⋮⋮</span><div><div class="qprompt">${esc(j.prompt)}</div><div class="qmeta">#${i+1} · ${j.width}×${j.height} · ${j.steps} steps${j.lora?' · LoRA':''}${j.init_image?' · img2img':''}</div></div><button class="xbtn" data-cancel="${j.id}">×</button></li>`).join('');$('queue').querySelectorAll('[data-cancel]').forEach(b=>b.onclick=()=>cancelJob(+b.dataset.cancel));bindQueueDrag();}const err=s.recent.find(x=>x.state==='error');if(err){$('lastError').style.display='block';$('lastError').textContent='Last error: '+err.message}else $('lastError').style.display='none'}catch(e){}}
function updateBulkUI(){
  const n=selectedPaths.size;
  $('gallery').classList.toggle('selecting',selectMode);
  $('selectMode').textContent=selectMode?'Done':'Select';
  $('selectAll').style.display=selectMode?'inline-block':'none';
  $('clearSelected').style.display=selectMode?'inline-block':'none';
  $('deleteSelected').style.display=selectMode?'inline-block':'none';
  $('deleteSelected').disabled=n===0;
  $('deleteSelected').textContent=n?`Delete selected (${n})`:'Delete selected';
  $('selectCount').textContent=selectMode?(n?`${n} selected`:'Select renders'):'';
}
function setSelected(path,on){
  if(on)selectedPaths.add(path);else selectedPaths.delete(path);
  const tile=[...$('gallery').querySelectorAll('.tile')].find(t=>t.dataset.path===path);
  if(tile){
    tile.classList.toggle('selected',on);
    const cb=tile.querySelector('.selectbox');
    if(cb)cb.checked=on;
  }
  updateBulkUI();
}
function renderGallery(){
  const q=$('search').value.trim().toLowerCase(),
    rows=galleryData.filter(x=>!q||String(x.prompt).toLowerCase().includes(q)||String(x.filename).toLowerCase().includes(q));
  $('gcount').textContent='('+rows.length+')';
  if(!rows.length){
    $('gallery').innerHTML='<div class="empty">'+(galleryData.length?'No matching renders':'No renders yet')+'</div>';
    updateBulkUI();
    return
  }
  $('gallery').innerHTML=rows.map(x=>`<article class="tile ${selectedPaths.has(x.path)?'selected':''}" data-path="${esc(x.path)}"><div class="imagewrap"><input class="selectbox" type="checkbox" ${selectedPaths.has(x.path)?'checked':''} aria-label="Select ${esc(x.filename)}"><img loading="lazy" src="${x.url}" data-view><span class="badge">${esc(x.filename)}</span></div><div class="meta"><div class="prompt">${esc(x.prompt)}</div><div class="stats"><span>${x.size?.width||'?'}×${x.size?.height||'?'}</span><span>${x.steps||'?'} steps</span><span>seed ${esc(x.seed)}</span><span>${fmtDuration(x.duration)}</span>${x.lora?'<span>LoRA</span>':''}</div><div class="actions"><button class="tiny" data-action="load">Load</button><button class="tiny" data-action="remix">Remix</button><button class="tiny" data-action="steps">+ Steps</button><button class="tiny" data-action="input">Use as input</button><button class="tiny" data-action="copy">Copy prompt</button><div class="morewrap"><button class="tiny" data-action="more">More ▾</button><div class="moremenu"><div class="morelabel">More steps</div><button class="tiny" data-action="steps2">+2 steps</button><button class="tiny" data-action="steps4">+4 steps</button><button class="tiny" data-action="steps8">+8 steps</button><div class="morelabel">Variations</div><button class="tiny" data-action="variations">Variations…</button><div class="morelabel">Enhance</div><button class="tiny" data-action="upscale">Upscale 4x</button><div class="morelabel">File</div><button class="tiny" data-action="finder">Finder</button><button class="tiny danger" data-action="delete">Delete</button></div></div></div></div></article>`).join('');
  $('gallery').querySelectorAll('.tile').forEach(tile=>{
    const x=galleryData.find(v=>v.path===tile.dataset.path);
    const cb=tile.querySelector('.selectbox');
    cb.onclick=e=>{e.stopPropagation();setSelected(x.path,cb.checked)};
    tile.querySelector('[data-view]').onclick=e=>{
      if(selectMode){e.preventDefault();setSelected(x.path,!selectedPaths.has(x.path));return}
      showModal(x)
    };
    tile.querySelector('[data-action="load"]').onclick=()=>loadRender(x);
    tile.querySelector('[data-action="remix"]').onclick=()=>remix(x);tile.querySelector('[data-action="steps2"]').onclick=()=>queueAddedSteps(x,2);
    tile.querySelector('[data-action="steps4"]').onclick=()=>queueAddedSteps(x,4);
    tile.querySelector('[data-action="steps8"]').onclick=()=>queueAddedSteps(x,8);
    tile.querySelector('[data-action="steps"]').onclick=()=>queueMoreSteps(x);
    tile.querySelector('[data-action="variations"]').onclick=()=>openVariationStudio(x,null);
    const more=tile.querySelector('[data-action="more"]');
    const morewrap=more.closest('.morewrap');
    if(openMorePath===x.path)morewrap.classList.add('open');
    more.onclick=e=>{
      e.stopPropagation();
      const opening=!morewrap.classList.contains('open');
      document.querySelectorAll('.morewrap.open').forEach(v=>v.classList.remove('open'));
      if(opening){
        morewrap.classList.add('open');
        openMorePath=x.path;
      }else{
        openMorePath=null;
      }
    };
    tile.querySelector('[data-action="input"]').onclick=()=>useAsInput(x);
    tile.querySelector('[data-action="upscale"]').onclick=()=>openUpscale(x.path);
    tile.querySelector('[data-action="copy"]').onclick=()=>navigator.clipboard.writeText(x.prompt||'').then(()=>toast('Prompt copied'));
    tile.querySelector('[data-action="finder"]').onclick=()=>reveal(x);
    tile.querySelector('[data-action="delete"]').onclick=()=>deleteRender(x)
  });
  updateBulkUI();
}
let upTimer=null;
function openUpscale(path){
  const scale=prompt('Upscale factor? Enter 2 or 4:', '4');
  if(scale!=='2'&&scale!=='4')return;
  $('upscale').textContent=scale;
  $('upmodal').classList.add('show');
  $('upbar').style.width='5%';
  const t0=Date.now();
  clearInterval(upTimer);
  upTimer=setInterval(()=>{
    const s=Math.floor((Date.now()-t0)/1000);
    $('uptime').textContent=s+'s';
    $('upbar').style.width=Math.min(95,5+s*3)+'%';
  },500);
  (async()=>{
    try{
      await postJSON('/api/upscale',{path:path,scale:+scale});
      clearInterval(upTimer);
      $('upbar').style.width='100%';
      $('uptime').textContent='done';
      toast('Upscaled '+scale+'x');
      setTimeout(()=>{$('upmodal').classList.remove('show');refreshGallery();},800);
    }catch(e){clearInterval(upTimer);alert(e.message);$('upmodal').classList.remove('show');}
  })();
}
$('upcancel').onclick=()=>{$('upmodal').classList.remove('show');clearInterval(upTimer);};
async function refreshGallery(){
  try{
    galleryData=await (await fetch('/api/gallery',{cache:'no-store'})).json();
    if(openMorePath && !galleryData.some(x=>x.path===openMorePath))openMorePath=null;
    renderGallery()
  }catch(e){}
}$('search').oninput=renderGallery;
$('selectMode').onclick=()=>{selectMode=!selectMode;if(!selectMode)selectedPaths.clear();renderGallery()};
$('selectAll').onclick=()=>{
  const q=$('search').value.trim().toLowerCase();
  galleryData.filter(x=>!q||String(x.prompt).toLowerCase().includes(q)||String(x.filename).toLowerCase().includes(q)).forEach(x=>selectedPaths.add(x.path));
  renderGallery()
};
$('clearSelected').onclick=()=>{selectedPaths.clear();renderGallery()};
$('deleteSelected').onclick=async()=>{
  const paths=[...selectedPaths];
  if(!paths.length)return;
  if(!confirm(`Permanently delete ${paths.length} selected render${paths.length===1?'':'s'} and their JSON metadata?\n\nThis bypasses Trash and cannot be undone.`))return;
  try{
    const result=await postJSON('/api/gallery/delete-many',{paths});
    const deleted=new Set(result.deleted||[]);
    galleryData=galleryData.filter(v=>!deleted.has(v.path));
    selectedPaths.clear();
    renderGallery();
    toast(`Deleted ${deleted.size} render${deleted.size===1?'':'s'}`)
  }catch(e){alert(e.message)}
};

function loadRender(x){var lp=(x.prompt||'').replace(/^\[upscaled \dx\] /,'');$('prompt').value=lp;$('negative').value=x.negative_prompt||'';$('w').value=x.size?.width||1024;$('h').value=x.size?.height||1024;$('steps').value=x.steps||9;$('seed').value=x.seed??'';$('guidance').value=x.guidance??'';$('batteryStop').value=x.battery_stop_limit??config.battery_stop_limit??0;$('strength').value=x.image_strength??0.4;$('out').value='';$('variations').value=1;localStorage.setItem('localgen.promptDraft',$('prompt').value);updatePreset();window.scrollTo({top:0,behavior:'smooth'});toast('Loaded settings + seed')}
async function remix(x){const body={prompt:x.prompt,width:x.size?.width||1024,height:x.size?.height||1024,steps:x.steps||9,negative_prompt:x.negative_prompt||'',guidance:x.guidance,battery_stop_limit:x.battery_stop_limit??0};if(x.lora){body.lora=x.lora;body.lora_scale=x.lora_scale}try{await postJSON('/api/jobs',body);toast('Remix queued with new seed');refreshStatus()}catch(e){toast(e.message)}}


async function queueAddedSteps(x,extra){
  const current=Math.max(1,parseInt(x.steps||0,10)||1);
  extra=parseInt(extra,10);

  if(!Number.isFinite(extra)||extra<1||extra>100){
    toast('Enter 1–100 additional steps');
    return;
  }

  const total=current+extra;

  const body={
    prompt:x.prompt||'',
    width:+(x.size?.width||x.width||1024),
    height:+(x.size?.height||x.height||1024),
    steps:total
  };

  if(x.seed!==undefined&&x.seed!==null&&String(x.seed)!=='')body.seed=+x.seed;
  if(x.negative_prompt)body.negative_prompt=x.negative_prompt;
  if(x.guidance!==undefined&&x.guidance!==null&&String(x.guidance)!=='')body.guidance=+x.guidance;
  // Preserve profile only when it still exists in the current live config.
  // Older gallery metadata may reference profiles that were renamed/removed.
  const liveProfiles=new Set((config.profiles||[]).map(String));
  if(x.profile && liveProfiles.has(String(x.profile)))body.profile=x.profile;
  if(x.lora)body.lora=x.lora;
  if(x.lora_scale!==undefined&&x.lora_scale!==null)body.lora_scale=+x.lora_scale;
  if(x.init_image)body.init_image=x.init_image;
  if(x.image_strength!==undefined&&x.image_strength!==null)body.image_strength=+x.image_strength;

  const stem=String(x.filename||'render').replace(/\.[^.]+$/,'');
  body.output_name=`${stem}-steps-${total}`;

  try{
    const r=await postJSON('/api/jobs',body);
    toast(`Queued ${total} steps (+${extra})`);
    refreshStatus();
    return r;
  }catch(e){
    alert(e.message);
  }
}



function updateVariationPreview(){
  const n=Math.max(1,Math.min(20,+$('vCount').value||10));
  const steps=Math.max(1,Math.min(100,+$('vSteps').value||3));
  const mode=$('vSeedMode').value;
  $('vPreview').textContent=
    `${n} variation${n===1?'':'s'} × ${steps} step${steps===1?'':'s'}\n`+
    `seed: ${mode}\n`+
    `queue: ${n} render job${n===1?'':'s'}`;
}

function openVariationStudio(x,host=null){
  variationSourceRender=x;

  const vm=$('variationModal');

  // In browser fullscreen, overlays outside the fullscreen element are
  // not visible. Portal the Variations panel into the viewer when invoked
  // there; otherwise keep it directly under <body>.
  if(host){
    if(vm.parentElement!==host)host.appendChild(vm);
  }else{
    if(vm.parentElement!==document.body)document.body.appendChild(vm);
  }

  const sourceSteps=Math.max(1,parseInt(x.steps||0,10)||1);

  $('variationSource').textContent=
    `${x.filename||'render'} · source ${sourceSteps} steps`;

  $('vCount').value=10;
  $('vSteps').value=3;
  $('vSeedMode').value='sequential';
  $('vGuidance').value=
    (x.guidance!==undefined&&x.guidance!==null&&String(x.guidance)!=='')
      ?x.guidance:'';
  $('vStrength').value=
    (x.image_strength!==undefined&&x.image_strength!==null)
      ?x.image_strength:'';
  $('vPrompt').value=x.prompt||'';
  $('vPrefix').value=String(x.filename||'variation').replace(/\.[^.]+$/,'')+'-var';
  $('vPreserve').checked=true;
  $('vPriorityQueue').checked=false;

  updateVariationPreview();
  $('variationModal').classList.add('show');
}

function closeVariationStudio(){
  const vm=$('variationModal');
  vm.classList.remove('show');
  variationSourceRender=null;

  // Restore normal document ownership after the overlay closes.
  if(vm.parentElement!==document.body)document.body.appendChild(vm);
}

async function queueVariationStudio(){
  const x=variationSourceRender;
  if(!x)return;

  const count=Math.max(1,Math.min(20,+$('vCount').value||10));
  const steps=Math.max(1,Math.min(100,+$('vSteps').value||3));
  const promptText=$('vPrompt').value.trim();

  if(!promptText){
    toast('Variation prompt cannot be empty');
    return;
  }

  const base={
    prompt:promptText,
    width:+(x.size?.width||x.width||1024),
    height:+(x.size?.height||x.height||1024),
    steps:steps
  };

  const preserve=$('vPreserve').checked;

  if(preserve){
    if(x.negative_prompt)base.negative_prompt=x.negative_prompt;

    const liveProfiles=new Set((config.profiles||[]).map(String));
    if(x.profile && liveProfiles.has(String(x.profile)))base.profile=x.profile;

    if(x.lora)base.lora=x.lora;
    if(x.lora_scale!==undefined&&x.lora_scale!==null)base.lora_scale=+x.lora_scale;
    if(x.init_image)base.init_image=x.init_image;
    if(x.image_strength!==undefined&&x.image_strength!==null)base.image_strength=+x.image_strength;
  }

  const guidance=$('vGuidance').value.trim();
  if(guidance!=='')base.guidance=+guidance;
  else if(preserve && x.guidance!==undefined&&x.guidance!==null&&String(x.guidance)!=='')
    base.guidance=+x.guidance;

  // Variations are img2img from the source image itself
  base.init_image = x.output_path || x.path;
  const strength=$('vStrength').value.trim();
  if(strength!=='' && base.init_image)base.image_strength=+strength;

  const sourceSeed=
    (x.seed!==undefined&&x.seed!==null&&String(x.seed)!=='')
      ?parseInt(x.seed,10):null;

  const seedMode=$('vSeedMode').value;
  const prefix=$('vPrefix').value.trim()||'variation';

  $('vQueue').disabled=true;
  $('vQueue').textContent='Queueing…';

  try{
    const priority=$('vPriorityQueue').checked;
    const order=priority
      ?Array.from({length:count},(_,i)=>count-1-i)
      :Array.from({length:count},(_,i)=>i);

    for(const i of order){
      const body={...base,priority};

      if(seedMode==='sequential' && Number.isFinite(sourceSeed)){
        body.seed=sourceSeed+i+1;
      }else if(seedMode==='random'){
        body.seed=Math.floor(Math.random()*1000000000);
      }

      body.output_name=`${prefix}-${String(i+1).padStart(2,'0')}`;
      await postJSON('/api/jobs',body);
    }

    closeVariationStudio();
    toast(`Queued ${count} × ${steps}-step variations`);
    refreshStatus();
  }catch(e){
    alert(e.message);
  }finally{
    $('vQueue').disabled=false;
    $('vQueue').textContent='Queue variations';
  }
}

$('vCount').oninput=updateVariationPreview;
$('vSteps').oninput=updateVariationPreview;
$('vSeedMode').onchange=updateVariationPreview;

document.querySelectorAll('[data-vcount]').forEach(
  b=>b.onclick=()=>{$('vCount').value=b.dataset.vcount;updateVariationPreview()}
);

document.querySelectorAll('[data-vsteps]').forEach(
  b=>b.onclick=()=>{$('vSteps').value=b.dataset.vsteps;updateVariationPreview()}
);

$('vCancel').onclick=closeVariationStudio;
$('vQueue').onclick=queueVariationStudio;

$('variationModal').onclick=e=>{
  if(e.target===$('variationModal'))closeVariationStudio()
};

async function queueMoreSteps(x){
  const current=Math.max(1,parseInt(x.steps||0,10)||1);
  const raw=prompt(`Current render: ${current} steps.\n\nHow many MORE steps should the next version use?`,'4');
  if(raw===null)return;
  return queueAddedSteps(x,raw);
}

function useAsInput(x){initImage=x.output_path;updateAddBtn();$('imageState').textContent='Gallery: '+x.filename;window.scrollTo({top:0,behavior:'smooth'});toast('Set as init image')}
async function browseImages(){
  const q=$('browseQuery').value.trim();
  if(!q){toast('Enter a search term');return;}
  const grid=$('browseResults');
  grid.innerHTML='<div>Searching…</div>';
  try{
    const r=await fetch('/api/image_search?q='+encodeURIComponent(q)+($('browseRaw').checked?'&mature=1':''));
    const j=await r.json();
    if(!j.results||!j.results.length){grid.innerHTML='<div>No results ('+(j.source||'none')+')</div>';return;}
    grid.innerHTML=j.results.map(x=>'<img src="'+x.thumb.replace(/"/g,'')+'" data-full="'+x.full.replace(/"/g,'')+'" style="width:160px;height:120px;object-fit:cover;cursor:pointer;border-radius:6px" title="Click to use as init image" onerror="this.remove()">').join('');
    grid.querySelectorAll('img').forEach(im=>{
      im.onclick=async()=>{
        try{
          const rr=await postJSON('/api/fetch_image',{url:im.dataset.full});
          initImage=rr.path;updateAddBtn();
          $('imageState').textContent='Browsed: '+rr.path.split('/').pop();
          $('imagePasteField').textContent='Browsed image ready';
          $('imagePasteField').classList.add('ready');
          window.scrollTo({top:0,behavior:'smooth'});
          toast('Set as init image');
        }catch(e){alert(e.message)}
      };
    });
  }catch(e){grid.innerHTML='<div>Search failed: '+e.message+'</div>';}
}
$('browseBtn').onclick=browseImages;
$('browseQuery').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();browseImages();}});
async function reveal(x){try{await postJSON('/api/reveal',{path:x.path});toast('Revealed in Finder')}catch(e){toast(e.message)}}async function deleteRender(x){if(!confirm('Delete '+x.filename+' and its JSON metadata?'))return;try{await postJSON('/api/gallery/delete',{path:x.path});galleryData=galleryData.filter(v=>v.path!==x.path);renderGallery();toast('Deleted render + metadata')}catch(e){alert(e.message)}}
$('openFolder').onclick=()=>postJSON('/api/reveal',{}).catch(e=>toast(e.message));$('openLoras').onclick=()=>postJSON('/api/reveal-loras',{}).catch(e=>toast(e.message));
async function setInitImageFile(file,label='Clipboard screenshot'){
  if(!file)return;

  if(!String(file.type||'').startsWith('image/')){
    toast('Clipboard does not contain an image');
    return;
  }

  if(file.size>30*1024*1024){
    toast('Image is over 30 MB');
    return;
  }

  const data=await new Promise((res,rej)=>{
    const r=new FileReader();
    r.onload=()=>res(String(r.result).split(',')[1]);
    r.onerror=rej;
    r.readAsDataURL(file);
  });

  let ext='.png';
  if(file.type==='image/jpeg')ext='.jpg';
  else if(file.type==='image/webp')ext='.webp';

  const filename=(file.name && file.name!=='image.png')
    ?file.name
    :`clipboard-${Date.now()}${ext}`;

  try{
    const j=await postJSON('/api/upload',{filename,data});
    initImage=j.path;updateAddBtn();
    $('imageState').textContent=`${label} · ready`;
    $('imagePasteField').textContent='Screenshot ready · paste another with ⌘V';
    $('imagePasteField').classList.add('ready');
    toast('Clipboard image ready');
  }catch(e){
    toast(e.message);
  }
}

document.addEventListener('paste',async e=>{
  if(document.activeElement!==$('imagePasteField'))return;

  const items=[...(e.clipboardData?.items||[])];
  const imageItem=items.find(x=>String(x.type||'').startsWith('image/'));

  if(!imageItem){
    toast('Clipboard does not contain an image');
    return;
  }

  e.preventDefault();

  const file=imageItem.getAsFile();
  if(file)await setInitImageFile(file,'Pasted screenshot');
});

$('pasteImage').onclick=async()=>{
  try{
    if(!navigator.clipboard?.read){
      toast('Use ⌘V to paste the screenshot');
      return;
    }

    const items=await navigator.clipboard.read();

    for(const item of items){
      const type=item.types.find(t=>t.startsWith('image/'));
      if(!type)continue;

      const blob=await item.getType(type);
      const ext=type==='image/jpeg'?'.jpg':type==='image/webp'?'.webp':'.png';
      const file=new File([blob],`clipboard-${Date.now()}${ext}`,{type});

      await setInitImageFile(file,'Pasted screenshot');
      return;
    }

    toast('Clipboard does not contain an image');
  }catch(e){
    toast('Press ⌘V to paste the screenshot');
  }
};

$('clearImage').onclick=()=>{
  initImage='';updateAddBtn();
  $('imageState').textContent='None';
  $('imagePasteField').textContent='Click here, then press ⌘V';
  $('imagePasteField').classList.remove('ready');
};
$('upscaleInit').onclick=()=>{
  if(!initImage){toast('Paste an image first');return;}
  openUpscale(initImage);
};
$('prompt').addEventListener('input',updateAddBtn);
updateAddBtn();
function viewerRows(){
  const q=$('search').value.trim().toLowerCase();
  return galleryData.filter(x=>
    !q ||
    String(x.prompt||'').toLowerCase().includes(q) ||
    String(x.filename||'').toLowerCase().includes(q)
  );
}

function renderViewer(x){
  if(!x)return;

  currentViewerRender=x;

  const rows=viewerRows();
  const idx=rows.findIndex(v=>v.path===x.path);

  $('modalImg').src=x.url;
  $('modalName').textContent=x.filename||'Render';
  $('modalPrompt').textContent=x.prompt||'';

  $('modalMeta').textContent=
    `${x.size?.width||x.width||'?'}×${x.size?.height||x.height||'?'}\n`+
    `${x.steps||'?'} steps\n`+
    `seed ${x.seed??'?'}\n`+
    `${fmtDuration(x.duration)}\n`+
    `${x.lora?'LoRA '+x.lora+' @ '+x.lora_scale+'\n':''}`+
    `${x.output_path||x.path||''}`;

  $('viewerCounter').textContent=idx>=0?`${idx+1} / ${rows.length}`:'';
  $('viewerPrev').disabled=rows.length<2;
  $('viewerNext').disabled=rows.length<2;
}

function showModal(x){
  $('modal').classList.remove('fit');
  $('modal').classList.add('medium');
  renderViewer(x);
  $('modal').classList.add('show');
}

function viewerMove(delta){
  const rows=viewerRows();

  if(!rows.length||!currentViewerRender)return;

  let idx=rows.findIndex(v=>v.path===currentViewerRender.path);
  if(idx<0)idx=0;

  idx=(idx+delta+rows.length)%rows.length;
  renderViewer(rows[idx]);
}

function closeModal(){
  $('modal').classList.remove('show');
  $('modalImg').src='';
  currentViewerRender=null;

  if(document.fullscreenElement){
    document.exitFullscreen().catch(()=>{});
  }
}

$('modalClose').onclick=closeModal;

$('modal').onclick=e=>{
  if(e.target===$('modal'))closeModal();
};

function bindViewerArrow(btn,delta){
  btn.onpointerdown=e=>{
    e.preventDefault();
    e.stopPropagation();
    viewerMove(delta);
  };
}

bindViewerArrow($('viewerPrev'),-1);
bindViewerArrow($('viewerNext'),1);

$('viewerMedium').onclick=e=>{
  e.stopPropagation();
  $('modal').classList.remove('fit');
  $('modal').classList.add('medium');
};

$('viewerFit').onclick=e=>{
  e.stopPropagation();
  $('modal').classList.remove('medium');
  $('modal').classList.add('fit');
};

$('modalImg').onclick=e=>{
  e.stopPropagation();

  // Fullscreen is gallery-browse mode, not the control/zoom workspace.
  if(document.fullscreenElement)return;

  if($('modal').classList.contains('medium')){
    $('modal').classList.remove('medium');
    $('modal').classList.add('fit');
  }else{
    $('modal').classList.remove('fit');
    $('modal').classList.add('medium');
  }
};

$('viewerFullscreen').onclick=async e=>{
  e.stopPropagation();

  try{
    if(document.fullscreenElement){
      await document.exitFullscreen();
    }else{
      await $('modalStage').requestFullscreen();
    }
  }catch(err){
    toast('Fullscreen unavailable');
  }
};

$('viewerSteps').onclick=e=>{
  e.stopPropagation();
  if(currentViewerRender)queueMoreSteps(currentViewerRender);
};

$('viewerVariations').onclick=e=>{
  e.preventDefault();
  e.stopPropagation();

  if(!currentViewerRender){
    toast('No render selected');
    return;
  }

  openVariationStudio(currentViewerRender,$('modal'));
};



document.addEventListener('keydown',e=>{if(e.key==='Escape'){closeModal();closeVariationStudio()}});
document.addEventListener('click',e=>{
  if(!e.target.closest('.morewrap')){
    document.querySelectorAll('.morewrap.open').forEach(v=>v.classList.remove('open'));
    openMorePath=null;
  }
});
async function loadConfig(){try{config=await (await fetch('/api/config',{cache:'no-store'})).json();$('version').textContent='v'+config.version;$('batteryStop').value=config.battery_stop_limit??0;$('strength').value=config.default_image_strength??0.4;$('engine').innerHTML='<b>Generator</b><br>'+esc(config.generator)+'<br><b>Model</b><br>'+esc(config.model)+'<br><b>Renders</b><br>'+esc(config.render_root);$('enginePill').textContent=config.offline?'LOCAL · OFFLINE':'LOCAL · ONLINE';(config.profiles||[]).forEach(n=>$('profile').insertAdjacentHTML('beforeend',`<option value="${esc(n)}">${esc(n)}</option>`));$('lora').innerHTML='<option value="">None</option>'+((config.loras||[]).map(x=>`<option value="${esc(x.path)}">${esc(x.name)}</option>`).join(''))}catch(e){}}
async function refreshSystem(){try{const s=await (await fetch('/api/system',{cache:'no-store'})).json();$('battery').textContent=s.battery.available?`Battery ${s.battery.percent}% · ${s.battery.source||''}`:'Battery n/a'}catch(e){}}
updatePreset();loadConfig();refreshStatus();refreshGallery();refreshSystem();setInterval(refreshStatus,850);setInterval(refreshGallery,2500);setInterval(refreshSystem,10000);
</script>
<!-- LOCAL_GENERATOR_COPY_IMAGE_V1 -->
<style>
.lg-copy-host{
  position:relative !important;
}
.lg-copy-image-btn{
  position:absolute;
  top:10px;
  right:10px;
  z-index:9999;
  appearance:none;
  border:1px solid rgba(255,255,255,.28);
  background:rgba(7,10,14,.88);
  color:#fff;
  border-radius:8px;
  padding:7px 11px;
  font:600 12px/1.1 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;
  letter-spacing:.02em;
  cursor:pointer;
  box-shadow:0 3px 14px rgba(0,0,0,.32);
  backdrop-filter:blur(8px);
}
.lg-copy-image-btn:hover{
  background:rgba(28,35,44,.96);
  border-color:rgba(255,255,255,.5);
}
.lg-copy-image-btn:disabled{
  cursor:default;
  opacity:.9;
}
.lg-copy-image-btn[data-state="ok"]{
  background:rgba(24,105,65,.96);
}
.lg-copy-image-btn[data-state="bad"]{
  background:rgba(130,42,42,.96);
}
</style>

<script>
(() => {
  'use strict';

  const READY = 'data-lg-copy-ready';

  function looksLikeGeneratedImage(img) {
    if (!img || img.getAttribute(READY) === '1') return false;

    const src = img.currentSrc || img.src || '';
    if (!src) return false;

    const checkSize = () => {
      const w = img.naturalWidth || img.width || 0;
      const h = img.naturalHeight || img.height || 0;
      return !(w && h && (w < 180 || h < 180));
    };

    return checkSize();
  }

  async function asPngBlob(img) {
    const src = img.currentSrc || img.src;
    if (!src) throw new Error('No image source');

    const response = await fetch(src, {
      cache: 'no-store',
      credentials: 'same-origin'
    });

    if (!response.ok) {
      throw new Error('Image fetch failed');
    }

    const sourceBlob = await response.blob();

    if (sourceBlob.type === 'image/png') {
      return sourceBlob;
    }

    const bitmap = await createImageBitmap(sourceBlob);
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;

    const ctx = canvas.getContext('2d', {alpha:true});
    ctx.drawImage(bitmap, 0, 0);

    if (typeof bitmap.close === 'function') bitmap.close();

    return await new Promise((resolve, reject) => {
      canvas.toBlob(
        blob => blob ? resolve(blob) : reject(new Error('PNG conversion failed')),
        'image/png'
      );
    });
  }

  async function copyActualImage(img, button) {
    const original = 'Copy';

    button.disabled = true;
    button.textContent = 'Copying...';
    button.dataset.state = '';

    try {
      if (!navigator.clipboard || typeof ClipboardItem === 'undefined') {
        throw new Error('Clipboard image API unavailable');
      }

      const blob = await asPngBlob(img);

      await navigator.clipboard.write([
        new ClipboardItem({
          'image/png': blob
        })
      ]);

      button.textContent = 'Copied!';
      button.dataset.state = 'ok';

      setTimeout(() => {
        button.textContent = original;
        button.dataset.state = '';
        button.disabled = false;
      }, 1200);

    } catch (error) {
      console.error('Local Generator image copy failed', error);

      button.textContent = 'Copy failed';
      button.dataset.state = 'bad';

      setTimeout(() => {
        button.textContent = original;
        button.dataset.state = '';
        button.disabled = false;
      }, 1800);
    }
  }

  function installCopyButton(img) {
    if (!looksLikeGeneratedImage(img)) return;

    img.setAttribute(READY, '1');

    let host = img.parentElement;
    if (!host) return;

    host.classList.add('lg-copy-host');

    if (host.querySelector(':scope > .lg-copy-image-btn')) return;

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'lg-copy-image-btn';
    button.textContent = 'Copy';
    button.title = 'Copy this image to the clipboard';

    button.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      copyActualImage(img, button);
    });

    host.appendChild(button);
  }

  function scan(root=document) {
    if (root instanceof HTMLImageElement) {
      if (root.complete) installCopyButton(root);
      else root.addEventListener('load', () => installCopyButton(root), {once:true});
      return;
    }

    if (!root.querySelectorAll) return;

    root.querySelectorAll('img').forEach(img => {
      if (img.complete) installCopyButton(img);
      else img.addEventListener('load', () => installCopyButton(img), {once:true});
    });
  }

  scan();

  const observer = new MutationObserver(records => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (node.nodeType === Node.ELEMENT_NODE) scan(node);
      }
    }
  });

  observer.observe(document.documentElement, {
    childList:true,
    subtree:true
  });

  window.addEventListener('load', () => scan());
})();
</script>


<!-- LOCAL_GENERATOR_LUXURY_FOOD_V1 -->
<style>
#lgFoodPresetBar{
  display:flex;
  gap:8px;
  align-items:center;
  flex-wrap:wrap;
  margin:10px 0 12px;
  padding:10px;
  border:1px solid rgba(255,255,255,.10);
  border-radius:10px;
  background:rgba(255,255,255,.025);
}
#lgFoodPresetBar .lg-food-label{
  font-size:12px;
  color:var(--muted,#9aa4b0);
  margin-right:2px;
}
#lgFoodPresetBar button{
  border:1px solid rgba(255,255,255,.18);
  background:#171d25;
  color:#f5f7fa;
  border-radius:8px;
  padding:7px 10px;
  cursor:pointer;
  font-size:12px;
}
#lgFoodPresetBar button:hover{
  border-color:rgba(255,255,255,.38);
  background:#202936;
}
#lgFoodPresetBar button[data-active="1"]{
  border-color:#77d5ad;
  box-shadow:0 0 0 1px rgba(119,213,173,.18) inset;
}
</style>

<script>
(() => {
  'use strict';

  const PRESETS = {
    luxury: {
      label: 'Luxury Food Hero',
      prompt:
        'Spectacular high-end restaurant food photography, warm and alive rather than sterile. ' +
        'The food is the unmistakable hero in the foreground, photographed at an intimate three-quarter table-level angle. ' +
        'Deep natural browning, rich appetizing texture, glistening natural juices, subtle heat and steam, believable surface detail, ' +
        'restrained contemporary plating, polished dark table, warm amber restaurant light, soft practical lights and elegant glassware falling into creamy background bokeh. ' +
        'Rich shadows, dimensional side lighting, shallow depth of field, tactile realism, refined luxury, emotionally inviting, expensive but believable, ' +
        'world-class commercial food photography, photorealistic, naturally imperfect, no theatrical excess.',
      negative:
        'spoiled food, mold, fungus, slime, rot, gray meat, green meat, plastic food, CGI look, waxy texture, malformed food, mutated texture, ' +
        'sterile cafeteria lighting, institutional presentation, hospital food, plain gray background, isolated plate on empty tabletop, flat lighting, ' +
        'cheap buffet styling, excessive garnish, gold flakes, theatrical luxury, visual clutter, text, watermark, logo, pseudo-text, blur, low detail, AI artifacts'
    },

    steak: {
      label: 'Steakhouse Hero',
      prompt:
        'Magnificent prime dry-aged steak served in an elite modern steakhouse, photographed as a believable premium restaurant advertisement. ' +
        'Deep mahogany caramelized crust, irregular natural sear, rendered fat catching warm highlights, juicy rosy center, tiny beads of natural juice, subtle steam, ' +
        'restrained elegant plating, dark stoneware, polished table, soft wine-glass reflections, warm amber practical lighting in the background, ' +
        'cinematic side light, rich shadows, shallow depth of field, close three-quarter hero composition, steak dominates the frame. ' +
        'Luxurious, appetizing, tactile, intimate, expensive and real, refined rather than gaudy, world-class photorealistic food photography.',
      negative:
        'mold, fungus, fuzzy growth, spores, slime, rot, spoiled meat, gray meat, green meat, raw-looking exterior, plastic steak, CGI food, waxy meat, ' +
        'cauliflower texture, mutated fibers, unnatural crust, sterile plate, cafeteria, hospital food, plain gray table, empty institutional background, ' +
        'overstyled garnish, gold leaf, flames, theatrical presentation, dirty surface, text, watermark, pseudo-text, malformed objects, blur, AI artifacts'
    },

    live: {
      label: 'Just Served',
      prompt:
        'Premium restaurant food captured the instant it reaches the table: fresh, hot, glossy and alive. ' +
        'Natural steam barely visible in warm side light, freshly rendered juices, tactile crisp edges, believable imperfect texture, intimate close perspective, ' +
        'dark refined dining room, warm practical lights, subtle glass and silverware bokeh, elegant table surface, restrained plating, shallow depth of field. ' +
        'The scene feels inhabited and luxurious without showing people, candid enough to feel real yet polished enough for a national advertising campaign, photorealistic.',
      negative:
        'cold food, dry food, stale food, mold, fungus, slime, rot, plastic food, CGI, waxy texture, sterile studio sweep, cafeteria, hospital lighting, ' +
        'plain gray background, isolated product catalog shot, excessive props, excessive garnish, theatrical luxury, text, watermark, malformed objects, blur, AI artifacts'
    }
  };

  function first(...selectors){
    for(const selector of selectors){
      const el=document.querySelector(selector);
      if(el) return el;
    }
    return null;
  }

  function findPrompt(){
    return first(
      '#prompt',
      'textarea[name="prompt"]',
      'textarea[id*="prompt"]:not([id*="neg"])',
      'textarea[placeholder*="prompt" i]'
    );
  }

  function findNegative(){
    return first(
      '#negative',
      '#negativePrompt',
      '#negative_prompt',
      'textarea[name="negative"]',
      'textarea[name="negative_prompt"]',
      'textarea[id*="negative" i]',
      'textarea[placeholder*="negative" i]'
    );
  }

  function setField(el,value){
    if(!el) return false;
    const setter=Object.getOwnPropertyDescriptor(
      el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype,
      'value'
    )?.set;
    if(setter) setter.call(el,value);
    else el.value=value;
    el.dispatchEvent(new Event('input',{bubbles:true}));
    el.dispatchEvent(new Event('change',{bubbles:true}));
    return true;
  }

  function clearInitImage(){
    const candidates=[
      '#image',
      '#initImage',
      '#init_image',
      '#sourceImage',
      'input[name="image"]',
      'input[name="init_image"]',
      'input[id*="init"][id*="image"]',
      'input[id*="source"][id*="image"]'
    ];

    let cleared=0;

    for(const selector of candidates){
      document.querySelectorAll(selector).forEach(el=>{
        if(el.type==='file'){
          try{el.value=''; cleared++;}catch(_){}
        }else if(typeof el.value==='string' && el.value){
          setField(el,'');
          cleared++;
        }
      });
    }

    return cleared;
  }

  function tuneDimensions(){
    const width=first('#width','input[name="width"]','#w','input[name="w"]');
    const height=first('#height','input[name="height"]','#h','input[name="h"]');

    // Large enough for a premium hero without forcing an extreme banner crop.
    if(width) setField(width,'1536');
    if(height) setField(height,'1024');
  }

  function applyPreset(key,button){
    const preset=PRESETS[key];
    const prompt=findPrompt();
    const negative=findNegative();

    if(!prompt){
      alert('Local Generator prompt field was not found.');
      return;
    }

    setField(prompt,preset.prompt);

    if(negative){
      setField(negative,preset.negative);
    }

    clearInitImage();
    tuneDimensions();

    document.querySelectorAll('#lgFoodPresetBar button').forEach(b=>b.dataset.active='0');
    if(button) button.dataset.active='1';

    prompt.focus();

    const status=document.querySelector('#message') || document.querySelector('#detail');
    if(status){
      status.textContent=preset.label+' preset loaded — text-only, 1536×1024 when dimension controls are available.';
    }
  }

  function install(){
    if(document.querySelector('#lgFoodPresetBar')) return;

    const prompt=findPrompt();
    if(!prompt) return;

    const host=
      prompt.closest('section') ||
      prompt.closest('.card') ||
      prompt.parentElement;

    if(!host) return;

    const bar=document.createElement('div');
    bar.id='lgFoodPresetBar';

    const label=document.createElement('span');
    label.className='lg-food-label';
    label.textContent='Food tuning:';
    bar.appendChild(label);

    for(const [key,preset] of Object.entries(PRESETS)){
      const btn=document.createElement('button');
      btn.type='button';
      btn.textContent=preset.label;
      btn.dataset.active='0';
      btn.addEventListener('click',()=>applyPreset(key,btn));
      bar.appendChild(btn);
    }

    // Put presets immediately before the prompt so they feel native to composing.
    prompt.parentElement.insertBefore(bar,prompt);
  }

  if(document.readyState==='loading'){
    document.addEventListener('DOMContentLoaded',install,{once:true});
  }else{
    install();
  }

  // Also handle any late UI hydration.
  setTimeout(install,500);
})();
</script>

<!-- LOCAL_GENERATOR_STEAK_REFINEMENT_V3 START -->
<script>
(() => {
  const PRESETS = {
    luxury_v2: {
      prompt: `Photorealistic luxury food hero image of an expensive restaurant entree, warm ambient fine-dining light, believable premium plating, rich depth, elegant restraint, appetizing natural texture, shallow depth of field, restaurant-real, high-end commercial food photography, alive and inviting, premium but not gaudy.`,
      negative: `institutional plating, cafeteria food, sterile catalog photo, cold lighting, gaudy garnish, gimmicky presentation, plastic food, CGI look, AI artifacts, pseudo-text, watermark, malformed cutlery, messy rim, cheap table setting`
    },
    steakhouse_v2: {
      prompt: `Photorealistic high-end steakhouse hero photograph of ONE SINGLE WHOLE INTACT prime dry-aged ribeye steak, completely unsliced and uncarved, served as one continuous piece. The steak remains visibly whole from edge to edge with one continuous exterior crust, no cut face and no exposed interior. Thick substantial ribeye shape, deep mahogany hard sear, natural irregular char, beautifully rendered fat cap, tiny beads of surface juice, restrained butter sheen, subtle steam. Dense cohesive realistic beef texture, fine natural grain, smooth compact muscle structure, natural surface detail without strands or shredding. Elegant dark stoneware plate, warm amber steakhouse ambience, dark polished table, subtle wine-glass bokeh, intimate slightly elevated three-quarter camera angle showing the intact top surface and full silhouette of the steak. Rich dimensional side light, shallow depth of field, believable expensive restaurant advertising photography, appetizing, restrained, natural, freshly served whole steak.`,
      negative: `sliced steak, cut steak, carved steak, pre-sliced steak, fanned steak, steak slices, steak strips, chopped steak, cubed steak, separated pieces, multiple pieces, cut face, exposed interior, cross-section, pink cut face, visible doneness cut, carving marks, knife cuts, scored-through meat, shredded meat, stringy meat, fibrous meat, ropey fibers, long muscle strands, pulled beef, torn meat, frayed meat, cauliflower texture, mutated fibers, waxy meat, plastic food, CGI food, artificial grill marks, sterile catalog photography, cafeteria plating, hospital food, plain gray background, excessive garnish, gold leaf, theatrical presentation, text, watermark, pseudo-text, malformed objects, blur, low detail, AI artifacts`
    },
    served_v2: {
      prompt: `Photorealistic just-served steakhouse dish, one whole intact prime steak fresh from the kitchen, subtle steam rising, warm dining-room atmosphere, rich highlights on a precise seared crust, natural juices, premium dark plate, believable luxury restaurant photography, alive, warm, premium, restrained, realistic and appetizing.`,
      negative: `sliced steak, cut steak, chopped steak, fibrous meat, stringy meat, torn meat, exposed cross-sections, cafeteria plating, sterile lighting, plastic food, CGI look, AI artifacts, pseudo-text, watermark`
    }
  };

  function q(sel){ return document.querySelector(sel); }
  function qa(sel){ return Array.from(document.querySelectorAll(sel)); }
  function firstExisting(selectors){
    for (const s of selectors){
      const el = q(s);
      if (el) return el;
    }
    return null;
  }
  function setValue(el, value){
    if (!el) return false;
    el.value = value;
    el.dispatchEvent(new Event('input', {bubbles:true}));
    el.dispatchEvent(new Event('change', {bubbles:true}));
    return true;
  }
  function findPromptEl(){
    return firstExisting([
      '#prompt',
      'textarea[name="prompt"]',
      'textarea[data-role="prompt"]'
    ]) || qa('textarea')[0] || null;
  }
  function findNegativeEl(){
    return firstExisting([
      '#negativePrompt',
      '#negative',
      'textarea[name="negative"]',
      'textarea[placeholder*="negative" i]'
    ]) || qa('textarea')[1] || null;
  }
  function findWidthEl(){
    return firstExisting(['#width','input[name="width"]','input[data-role="width"]']);
  }
  function findHeightEl(){
    return firstExisting(['#height','input[name="height"]','input[data-role="height"]']);
  }
  function findStepsEl(){
    return firstExisting(['#steps','input[name="steps"]','input[data-role="steps"]']);
  }
  function findGuidanceEl(){
    return firstExisting(['#guidance','input[name="guidance"]','input[data-role="guidance"]']);
  }
  function note(msg){
    const el = q('#message') || q('#detail') || q('#state');
    if (el) el.textContent = msg;
  }
  function applyPreset(key){
    const preset = PRESETS[key];
    if (!preset) return;
    setValue(findPromptEl(), preset.prompt);
    setValue(findNegativeEl(), preset.negative);
    setValue(findWidthEl(), '1536');
    setValue(findHeightEl(), '1024');
    if (findStepsEl()) setValue(findStepsEl(), '4');
    if (findGuidanceEl()) setValue(findGuidanceEl(), '2.2');
    note(key === 'steakhouse_v2'
      ? 'Steakhouse Hero v3 loaded: one whole intact steak, no cut face, dense natural texture.'
      : key === 'served_v2'
      ? 'Just Served v2 loaded.'
      : 'Luxury Food Hero v2 loaded.');
  }
  function wirePresetButtons(){
    const map = {
      'Luxury Food Hero': 'luxury_v2',
      'Steakhouse Hero': 'steakhouse_v2',
      'Just Served': 'served_v2'
    };
    qa('button').forEach(btn => {
      const label = (btn.textContent || '').replace(/\s+/g, ' ').trim();
      const key = map[label];
      if (!key || btn.dataset.steakRefinedV3 === '1') return;
      const clone = btn.cloneNode(true);
      clone.dataset.steakRefinedV3 = '1';
      clone.title = label + ' v2';
      clone.addEventListener('click', (ev) => {
        ev.preventDefault();
        applyPreset(key);
      });
      btn.replaceWith(clone);
    });
  }
  function addQuickRefineButton(){
    const addButton = q('#add');
    if (!addButton) return;
    const container = addButton.parentElement;
    if (!container || q('#steakRefineV3')) return;
    const b = document.createElement('button');
    b.type = 'button';
    b.id = 'steakRefineV3';
    b.className = 'tiny';
    b.textContent = 'Steak Fix v3';
    b.title = 'Whole steak / denser texture / no slicing';
    b.style.marginLeft = '8px';
    b.addEventListener('click', (ev) => {
      ev.preventDefault();
      applyPreset('steakhouse_v2');
    });
    addButton.insertAdjacentElement('afterend', b);
  }
  function init(){
    wirePresetButtons();
    addQuickRefineButton();
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, {once:true});
  } else {
    init();
  }
})();
</script>
<!-- LOCAL_GENERATOR_STEAK_REFINEMENT_V3 END -->
</body></html>'''


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        return

    def send_json(self, obj, code=200):
        data = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def read_json(self, max_bytes=40 * 1024 * 1024):
        length = int(self.headers.get("Content-Length", "0"))
        if length > max_bytes:
            raise ValueError("Request too large")
        return json.loads(self.rfile.read(length) or b"{}")

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/":
            data = HTML.encode()
            self.send_response(200); self.send_header("Content-Type", "text/html; charset=utf-8"); self.send_header("Content-Length", str(len(data))); self.send_header("Cache-Control", "no-store"); self.end_headers(); self.wfile.write(data); return
        if parsed.path == "/api/status": self.send_json(snapshot()); return
        if parsed.path == "/api/gallery": self.send_json(gallery()); return
        if parsed.path == "/api/system": self.send_json({"battery": battery_status()}); return
        if parsed.path == "/api/config":
            self.send_json({
                "version": VERSION, "generator": CFG["generator"], "model": CFG["model"], "render_root": CFG["render_root"],
                "config_path": str(config_path()), "offline": str(CFG.get("offline", "1")).lower() not in {"0", "false", "no"},
                "battery_stop_limit": CFG.get("battery_stop_limit", 0), "default_image_strength": CFG.get("default_image_strength", 0.4),
                "profiles": sorted(CFG.get("profiles", {}).keys()), "loras": list_loras(), "lora_dir": str(lora_root()),
            }); return
        if parsed.path.startswith("/renders/"):
            try: target = safe_render_image(parsed.path[len("/renders/"):])
            except Exception: self.send_error(404); return
            data = target.read_bytes(); self.send_response(200); self.send_header("Content-Type", mimetypes.guess_type(str(target))[0] or "application/octet-stream"); self.send_header("Content-Length", str(len(data))); self.send_header("Cache-Control", "no-store"); self.end_headers(); self.wfile.write(data); return
        if parsed.path == "/api/image_search":
            qs = urllib.parse.parse_qs(parsed.query)
            q = (qs.get("q", [""])[0] or "").strip()
            if not q:
                self.send_json({"results": [], "source": "none"}); return
            try:
                mature = (qs.get("mature", ["0"])[0] == "1")
                results, source = image_search_web(q, mature)
            except Exception:
                results, source = [], "error"
            self.send_json({"results": results[:80], "source": source}); return
        self.send_error(404)

    def do_POST(self):
        global NEXT_ID, STOP_REQUESTED
        parsed = urllib.parse.urlparse(self.path)
        try:
            body = self.read_json()
            if parsed.path == "/api/jobs":
                prompt = str(body.get("prompt", "")).strip(); width = int(body.get("width", CFG.get("default_width", DEFAULT_WIDTH))); height = int(body.get("height", CFG.get("default_height", DEFAULT_HEIGHT))); steps = int(body.get("steps", CFG.get("default_steps", DEFAULT_STEPS)))
                if not prompt and not str(body.get("init_image", "")).strip(): raise ValueError("Prompt is required")
                if not (64 <= width <= 8192 and 64 <= height <= 8192): raise ValueError("Width and height must be between 64 and 8192")
                if not (1 <= steps <= 500): raise ValueError("Steps must be between 1 and 500")
                seed = None if body.get("seed") in ("", None) else int(body.get("seed")); output_name = str(body.get("output_name", "")).strip() or None
                negative_prompt = str(body.get("negative_prompt", "")).strip() or None; guidance = None if body.get("guidance") in ("", None) else float(body.get("guidance"))
                lora = str(body.get("lora", "")).strip() or None; lora_scale = None if body.get("lora_scale") in ("", None) else float(body.get("lora_scale"))
                if lora and not _is_under(Path(lora).expanduser().resolve(), lora_root()): raise ValueError("Web LoRAs must come from ~/local_generator/loras")
                init_image = str(body.get("init_image", "")).strip() or None
                if init_image: init_image = safe_web_input(init_image)
                image_strength = None if body.get("image_strength") in ("", None) else float(body.get("image_strength"))
                if image_strength is not None and not 0 <= image_strength <= 1: raise ValueError("Image strength must be between 0 and 1")
                battery_stop_limit = int(body.get("battery_stop_limit", CFG.get("battery_stop_limit", 0)))
                if not 0 <= battery_stop_limit <= 100: raise ValueError("Battery stop must be 0-100")
                profile = str(body.get("profile", "")).strip() or None
                if profile and profile not in CFG.get("profiles", {}): raise ValueError("Unknown model profile")
                priority = bool(body.get("priority", False))
                with LOCK:
                    job = {"id": NEXT_ID, "prompt": prompt, "width": width, "height": height, "steps": steps, "seed": seed, "output_name": output_name, "negative_prompt": negative_prompt, "guidance": guidance, "lora": lora, "lora_scale": lora_scale, "init_image": init_image, "image_strength": image_strength, "battery_stop_limit": battery_stop_limit, "profile": profile, "priority": priority, "state": "queued"}
                    NEXT_ID += 1
                    if priority:
                        STATE["queued"].insert(0, job)
                    else:
                        STATE["queued"].append(job)

                if priority:
                    with JOBS.mutex:
                        JOBS.queue.appendleft(job)
                        JOBS.unfinished_tasks += 1
                        JOBS.not_empty.notify()
                else:
                    JOBS.put(job)

                self.send_json(job, 202); return
            if parsed.path == "/api/upscale":
                ptxt = str(body.get("path", "")).strip()
                if not ptxt: raise ValueError("path required")
                src = Path(safe_web_input(ptxt))
                root = render_root()
                scale = int(body.get("scale", 4))
                if scale not in (2, 4): scale = 4
                try:
                    src.relative_to(root)
                    dst = src.parent / (src.stem + f"_{scale}x.png")
                except ValueError:
                    ddir = root / time.strftime("%Y-%m-%d")
                    ddir.mkdir(parents=True, exist_ok=True)
                    dst = ddir / (src.stem + f"_{scale}x.png")
                if not dst.is_file():
                    bin_dir = Path.home() / "local_generator" / "tools" / "realesrgan-ncnn-vulkan" / "realesrgan-ncnn-vulkan-v0.2.0-macos"
                    exe = bin_dir / "realesrgan-ncnn-vulkan"
                    if not exe.is_file(): raise FileNotFoundError("Real-ESRGAN binary not found")
                    tmp4 = dst.parent / (dst.stem + "_tmp4.png")
                    cmd = [str(exe), "-i", str(src), "-o", str(tmp4 if scale == 2 else dst), "-m", str(bin_dir / "models"), "-n", "realesrgan-x4plus"]
                    subprocess.run(cmd, check=True, timeout=900, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
                    if scale == 2:
                        subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(tmp4), "-vf", "scale=iw/2:ih/2", str(dst)], check=True, timeout=300)
                        tmp4.unlink(missing_ok=True)
                    meta = {"output_path": str(dst), "prompt": f"[upscaled {scale}x]", "timestamp": time.strftime("%Y-%m-%dT%H:%M:%S")}
                    sj = src.with_suffix(".json")
                    if sj.is_file():
                        try: meta["prompt"] = f"[upscaled {scale}x] " + json.loads(sj.read_text()).get("prompt", "")
                        except Exception: pass
                    dst.with_suffix(".json").write_text(json.dumps(meta, indent=2))
                self.send_json({"ok": True, "path": str(dst.relative_to(root))}); return
            if parsed.path == "/api/fetch_image":
                url = str(body.get("url", "")).strip()
                if not url.startswith("http"):
                    raise ValueError("url required")
                base_ua = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36"
                domain = urllib.parse.urlparse(url).scheme + "://" + urllib.parse.urlparse(url).netloc + "/"
                attempts = [
                    {"User-Agent": base_ua, "Accept": "image/avif,image/webp,image/apng,image/*,*/*;q=0.8", "Accept-Language": "en-US,en;q=0.9", "Referer": domain},
                    {"User-Agent": base_ua, "Accept": "image/avif,image/webp,image/apng,image/*,*/*;q=0.8", "Accept-Language": "en-US,en;q=0.9", "Referer": "https://www.google.com/"},
                    {"User-Agent": base_ua, "Accept": "*/*"},
                ]
                data = None
                last_err = None
                for headers in attempts:
                    try:
                        req = urllib.request.Request(url, headers=headers)
                        data = urllib.request.urlopen(req, timeout=20).read()
                        break
                    except Exception as e:
                        last_err = e
                        continue
                if data is None:
                    raise ValueError("Download blocked: " + str(last_err))
                if len(data) < 1024:
                    raise ValueError("Downloaded file too small")
                if data[:8] == b"\x89PNG\r\n\x1a\n":
                    ext = ".png"
                elif data[:2] == b"\xff\xd8":
                    ext = ".jpg"
                elif data[:4] == b"RIFF" and data[8:12] == b"WEBP":
                    ext = ".webp"
                else:
                    ext = None
                stem = "browsed_" + time.strftime("%Y%m%d_%H%M%S")
                if ext:
                    dest = upload_root() / (stem + ext)
                    n = 1
                    while dest.exists():
                        dest = upload_root() / (stem + "_" + str(n) + ext)
                        n += 1
                    dest.write_bytes(data)
                    self.send_json({"path": str(dest)}); return
                tmp = upload_root() / (stem + "_raw")
                tmp.write_bytes(data)
                dest = upload_root() / (stem + ".png")
                n = 1
                while dest.exists():
                    dest = upload_root() / (stem + "_" + str(n) + ".png")
                    n += 1
                try:
                    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(tmp), "-frames:v", "1", str(dest)], check=True, timeout=30)
                except Exception:
                    dest = None
                finally:
                    tmp.unlink(missing_ok=True)
                if dest is None or not dest.is_file() or dest.stat().st_size < 1024:
                    raise ValueError("Could not use this image (unsupported format)")
                self.send_json({"path": str(dest)}); return
            if parsed.path == "/api/jobs/prioritize":
                job_id = int(body.get("id"))
                with LOCK:
                    target = next((j for j in STATE["queued"] if int(j["id"]) == job_id), None)
                    if target is None:
                        self.send_json({"error": "Queued job not found"}, 404); return
                    STATE["queued"] = [target] + [j for j in STATE["queued"] if int(j["id"]) != job_id]

                with JOBS.mutex:
                    pending = list(JOBS.queue)
                    matched = next((j for j in pending if int(j.get("id", -1)) == job_id), None)
                    if matched is None:
                        self.send_json({"error": "Job is no longer waiting"}, 409); return
                    JOBS.queue.clear()
                    JOBS.queue.append(matched)
                    for j in pending:
                        if int(j.get("id", -1)) != job_id:
                            JOBS.queue.append(j)
                    JOBS.not_empty.notify()

                self.send_json({"ok": True, "id": job_id, "position": 1}); return

            if parsed.path == "/api/jobs/cancel":
                job_id = int(body.get("id"))
                with LOCK:
                    if STATE["current"] and int(STATE["current"].get("id", -1)) == job_id: self.send_json({"error": "That render is already running"}, 409); return
                    if not any(int(j["id"]) == job_id for j in STATE["queued"]): self.send_json({"error": "Queued job not found"}, 404); return
                    CANCELLED.add(job_id); STATE["queued"] = [j for j in STATE["queued"] if int(j["id"]) != job_id]
                self.send_json({"ok": True}); return
            if parsed.path == "/api/jobs/clear":
                with LOCK:
                    ids = [int(j["id"]) for j in STATE["queued"]]; CANCELLED.update(ids); STATE["queued"] = []
                self.send_json({"ok": True, "cleared": len(ids)}); return
            if parsed.path == "/api/jobs/stop":
                with LOCK:
                    proc = ACTIVE_PROCESS
                    if not proc or proc.poll() is not None: self.send_json({"error": "No render is running"}, 409); return
                    STOP_REQUESTED = True
                    try: proc.terminate()
                    except Exception: pass
                self.send_json({"ok": True}); return
            if parsed.path == "/api/gallery/delete":
                target = safe_render_image(str(body.get("path", ""))); meta = target.with_suffix(".json"); secure_wipe(target); secure_wipe(meta); self.send_json({"ok": True}); return
            if parsed.path == "/api/gallery/delete-many":
                raw_paths = body.get("paths", [])
                if not isinstance(raw_paths, list):
                    self.send_json({"error": "paths must be a list"}, 400); return
                if len(raw_paths) > 1000:
                    self.send_json({"error": "Too many files in one request"}, 400); return
                deleted = []
                errors = []
                for raw in raw_paths:
                    try:
                        rel = str(raw).strip()
                        target = safe_render_image(rel)
                        meta = target.with_suffix(".json")
                        secure_wipe(target)
                        secure_wipe(meta)
                        deleted.append(rel)
                    except Exception as exc:
                        errors.append({"path": str(raw), "error": str(exc)})
                self.send_json({"ok": not errors, "deleted": deleted, "errors": errors}, 200 if not errors else 207); return
            if parsed.path == "/api/upload":
                name = Path(str(body.get("filename", "upload.png"))).name; ext = Path(name).suffix.lower()
                if ext not in IMAGE_EXTS: raise ValueError("Use PNG, JPG, JPEG, or WebP")
                raw = base64.b64decode(str(body.get("data", "")), validate=True)
                if len(raw) > 30 * 1024 * 1024: raise ValueError("Image is over 30 MB")
                target = upload_root() / f"{int(time.time())}_{uuid.uuid4().hex[:8]}{ext}"; target.write_bytes(raw); self.send_json({"ok": True, "path": str(target)}); return
            if parsed.path == "/api/reveal":
                rel = str(body.get("path", "")).strip(); target = safe_render_image(rel) if rel else render_root(); self._open_finder(target, reveal=target.is_file()); return
            if parsed.path == "/api/reveal-loras": self._open_finder(lora_root(), reveal=False); return
            self.send_error(404)
        except FileNotFoundError as exc: self.send_json({"error": str(exc)}, 404)
        except Exception as exc: self.send_json({"error": str(exc)}, 400)

    def _open_finder(self, target: Path, reveal: bool):
        if sys.platform != "darwin": self.send_json({"error": "Finder is only available on macOS"}, 501); return
        cmd = ["open", "-R", str(target)] if reveal else ["open", str(target)]; subprocess.Popen(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); self.send_json({"ok": True})


def main():
    p = argparse.ArgumentParser(description="Local Generator web UI"); p.add_argument("--host", default="127.0.0.1"); p.add_argument("--port", type=int, default=7867); p.add_argument("--no-open", action="store_true"); args = p.parse_args()
    render_root().mkdir(parents=True, exist_ok=True); upload_root(); lora_root(); server = ThreadingHTTPServer((args.host, args.port), Handler); url = f"http://{args.host}:{args.port}/"
    print(f"Local Generator v{VERSION}: {url}"); print(f"Renders: {CFG['render_root']}"); print(f"LoRAs: {lora_root()}")
    if not args.no_open: threading.Timer(0.5, lambda: webbrowser.open(url)).start()
    try: server.serve_forever()
    except KeyboardInterrupt: pass
    finally: server.server_close()


if __name__ == "__main__": main()
