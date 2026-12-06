#!/usr/bin/env python3
"""Local-only render viewer + secure wipe. Binds 127.0.0.1 only.
Filenames and file contents NEVER leave this machine: the gallery UI is
served to the local browser only, stdout carries ONLY aggregate counts
(by suffix) and sizes, items are addressed by numeric index, never by name.
Wipe = overwrite bytes with random data, flush+fsync, then unlink.
Refresh button rescans the folder on demand (no restart needed)."""
import json
import mimetypes
import os
import time
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import urlparse, parse_qs

ROOT = os.environ.get("RV_ROOT", os.path.expanduser("~/Downloads/local_generator/renders"))
COMFY_ROOT = os.environ.get("RV_COMFY_ROOT", os.path.expanduser("~/ComfyUI/output"))
PORT = int(os.environ.get("RV_PORT", "7888"))
IMG_SUFFIXES = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp"}


def scan():
    items = []
    for root, src in ((ROOT, "local"), (COMFY_ROOT, "comfy")):
        for dirpath, _dirs, files in os.walk(root):
            for fn in sorted(files):
                suf = os.path.splitext(fn)[1].lower()
                if suf not in IMG_SUFFIXES:
                    continue
                p = os.path.join(dirpath, fn)
                try:
                    sz = os.path.getsize(p)
                except OSError:
                    continue
                has_json = os.path.exists(os.path.splitext(p)[0] + ".json")
                items.append({"path": p, "suffix": suf, "size": sz,
                              "is_img": True, "has_json": has_json, "src": src})
    return items


ITEMS = scan()
SCANNED_AT = time.strftime("%H:%M:%S")


def refresh():
    global ITEMS, SCANNED_AT
    ITEMS = scan()
    SCANNED_AT = time.strftime("%H:%M:%S")
    total = sum(it["size"] for it in ITEMS) / 1048576
    print(f"RESCAN files={len(ITEMS)} total_mb={total:.1f}", flush=True)
    return len(ITEMS)


def secure_wipe(path):
    try:
        sz = os.path.getsize(path)
        with open(path, "r+b") as f:
            chunk = 1024 * 1024
            written = 0
            while written < sz:
                n = min(chunk, sz - written)
                f.write(os.urandom(n))
                written += n
            f.flush()
            os.fsync(f.fileno())
        os.unlink(path)
        return sz
    except OSError:
        return 0


def page(items):
    cards = []
    for i, it in enumerate(items):
        suf = it["suffix"] or "noext"
        mb = it["size"] / 1048576
        visual = f'<img src="/img?i={i}" loading="lazy" alt="">'
        jbadge = ' <span class="jbadge">JSON</span>' if it.get("has_json") else ' <span class="jbadge no">no json</span>'
        sbadge = ' <span class="srcbadge">comfy</span>' if it.get("src") == "comfy" else ''
        cards.append(
            f'<label class="card"><input type="checkbox" value="{i}">'
            f"{visual}"
            f'<div class="meta">{suf} &middot; {mb:.1f} MB{jbadge}{sbadge}</div></label>'
        )
    n_local = sum(1 for it in items if it.get("src") == "local")
    n_comfy = len(items) - n_local
    return f"""<!doctype html>
<html><head><meta charset="utf-8">
<title>Render viewer (local only)</title>
<style>
body{{background:#111;color:#ddd;font-family:-apple-system,Helvetica,Arial,sans-serif;margin:0;padding:16px}}
h1{{font-size:18px;margin:0 0 4px}}p.sub{{color:#888;font-size:12px;margin:0 0 12px}}
.bar{{position:sticky;top:0;background:#111;padding:10px 0;display:flex;gap:10px;align-items:center;flex-wrap:wrap}}
button{{font-size:15px;padding:10px 18px;border:0;border-radius:8px;cursor:pointer}}
#wipe{{background:#b3261e;color:#fff}}#wipe:disabled{{background:#444;color:#999}}
#refresh{{background:#1f6feb;color:#fff}}
#count{{color:#aaa;font-size:13px}}
.grid{{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px;user-select:none;-webkit-user-select:none}}
.card{{background:#1c1c1c;border:1px solid #333;border-radius:10px;overflow:hidden;cursor:pointer;display:block}}
.card input{{margin:8px}}
.card img{{width:100%;height:160px;object-fit:cover;display:block;background:#000}}
.nosuf{{height:160px;display:flex;align-items:center;justify-content:center;font-size:28px;color:#666;background:#181818}}
.meta{{padding:8px;font-size:12px;color:#aaa}}
.jbadge{{font-size:10px;background:#1d4d2b;color:#7ce38b;border-radius:4px;padding:2px 6px;margin-left:6px}}
.jbadge.no{{background:#4d1d1d;color:#e38b7c}}
.srcbadge{{font-size:10px;background:#2b3a4d;color:#8ab4f8;border-radius:4px;padding:2px 6px;margin-left:6px}}
.card:has(input:checked){{border-color:#b3261e;box-shadow:0 0 0 2px #b3261e}}
.warn{{color:#e8a33d;font-size:12px}}
#lightbox{{position:fixed;inset:0;background:rgba(0,0,0,.93);display:none;align-items:center;justify-content:center;z-index:200}}
#lightbox.open{{display:flex}}
#lightbox img{{max-width:96vw;max-height:90vh;object-fit:contain;background:#000}}
#lightbox button{{position:absolute;background:rgba(255,255,255,.12);color:#fff;font-size:22px;padding:10px 16px}}
#lbClose{{top:14px;right:14px}}
#lbPrev{{left:14px;top:50%;transform:translateY(-50%)}}
#lbNext{{right:14px;top:50%;transform:translateY(-50%)}}
#lbMeta{{position:absolute;bottom:14px;left:0;right:0;text-align:center;color:#aaa;font-size:13px}}
</style></head><body>
<h1>Render viewer &mdash; local only</h1>
<p class="sub">{len(items)} photos ({n_local} local &middot; {n_comfy} comfy) &middot; scanned {SCANNED_AT} &middot; nothing here leaves this Mac &middot; drag on empty space to mass-select</p>
<div class="bar">
<button id="refresh">REFRESH</button>
<button id="wipe" disabled>WIPE SELECTED</button>
<label style="font-size:13px;color:#aaa;white-space:nowrap"><input type="checkbox" id="withjson" checked style="margin:0 4px 0 0">linked JSON too</label>
<span id="count"></span>
<span class="warn">Wipe overwrites file bytes, then deletes. Cannot be undone.</span>
</div>
<div class="grid">{''.join(cards)}</div>
<div id="lightbox"><button id="lbClose">&#10005;</button><button id="lbPrev">&#8249;</button><img id="lbImg" alt=""><button id="lbNext">&#8250;</button><div id="lbMeta"></div></div>
<script>
const boxes=[...document.querySelectorAll('.card input[type=checkbox]')];
const btn=document.getElementById('wipe'),count=document.getElementById('count');
function upd(){{const n=boxes.filter(b=>b.checked).length;btn.disabled=!n;count.textContent=n?n+' selected':'';}}
boxes.forEach(b=>b.onchange=upd);upd();
const grid=document.querySelector('.grid');
let ds=null;
const dsBox=document.createElement('div');
dsBox.style.cssText='position:fixed;border:1px solid #1f6feb;background:rgba(31,111,235,.18);z-index:99;display:none;pointer-events:none;';
document.body.appendChild(dsBox);
let suppressClick=false;
grid.addEventListener('mousedown',e=>{{if(e.button!==0)return;ds={{x0:e.clientX,y0:e.clientY,drag:false}};}});
grid.addEventListener('dragstart',e=>{{e.preventDefault();}});
window.addEventListener('mousemove',e=>{{if(!ds)return;if(!ds.drag){{if(Math.abs(e.clientX-ds.x0)<6&&Math.abs(e.clientY-ds.y0)<6)return;ds.drag=true;dsBox.style.display='block';}}const x=Math.min(ds.x0,e.clientX),y=Math.min(ds.y0,e.clientY),w=Math.abs(e.clientX-ds.x0),h=Math.abs(e.clientY-ds.y0);ds.x=x;ds.y=y;ds.w=w;ds.h=h;dsBox.style.left=x+'px';dsBox.style.top=y+'px';dsBox.style.width=w+'px';dsBox.style.height=h+'px';}});
window.addEventListener('mouseup',()=>{{if(!ds)return;dsBox.style.display='none';const wasDrag=ds.drag&&ds.w>4&&ds.h>4;if(wasDrag){{document.querySelectorAll('.card').forEach(card=>{{const r=card.getBoundingClientRect();if(!(r.right<ds.x||r.left>ds.x+ds.w||r.bottom<ds.y||r.top>ds.y+ds.h)){{const b=card.querySelector('input[type=checkbox]');if(b)b.checked=true;}}}});upd();suppressClick=true;setTimeout(()=>{{suppressClick=false;}},150);}}ds=null;}});
window.addEventListener('click',e=>{{if(suppressClick){{e.preventDefault();e.stopPropagation();}}}},true);
document.getElementById('refresh').onclick=async()=>{{
await fetch('/rescan',{{method:'POST'}});
location.reload();
}};
btn.onclick=async()=>{{
const idx=boxes.filter(b=>b.checked).map(b=>+b.value);
if(!idx.length)return;
if(!confirm('Wipe '+idx.length+' file(s)? Bytes are overwritten, then deleted. This cannot be undone.'))return;
const _wj=document.getElementById('withjson');const with_json=!_wj||_wj.checked;
const r=await fetch('/wipe',{{method:'POST',headers:{{'Content-Type':'application/json'}},body:JSON.stringify({{idx,with_json}})}});
const j=await r.json();
alert('Wiped '+j.wiped+' file(s).');
location.reload();
}};
const lb=document.getElementById('lightbox'),lbImg=document.getElementById('lbImg'),lbMeta=document.getElementById('lbMeta');
const lbImgs=[...document.querySelectorAll('.card img')];
const lbMetas=[...document.querySelectorAll('.card .meta')].map(m=>m.textContent);
let lbIdx=0;
function openLb(i){{lbIdx=i;lbImg.src=lbImgs[i].src;lbMeta.textContent=(i+1)+' / '+lbImgs.length+'  '+lbMetas[i];lb.classList.add('open');document.body.style.overflow='hidden';}}
function closeLb(){{lb.classList.remove('open');document.body.style.overflow='';}}
function stepLb(d){{openLb((lbIdx+d+lbImgs.length)%lbImgs.length);}}
lbImgs.forEach((im,i)=>{{im.addEventListener('click',e=>{{e.preventDefault();e.stopPropagation();if(suppressClick)return;openLb(i);}});}});
document.getElementById('lbClose').onclick=e=>{{e.stopPropagation();closeLb();}};
document.getElementById('lbPrev').onclick=e=>{{e.stopPropagation();stepLb(-1);}};
document.getElementById('lbNext').onclick=e=>{{e.stopPropagation();stepLb(1);}};
lb.addEventListener('click',e=>{{if(e.target===lb)closeLb();}});
window.addEventListener('keydown',e=>{{if(!lb.classList.contains('open'))return;if(e.key==='Escape')closeLb();if(e.key==='ArrowLeft')stepLb(-1);if(e.key==='ArrowRight')stepLb(1);}});
</script></body></html>"""


class H(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def _send(self, code, body, ctype):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Pragma", "no-cache")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        u = urlparse(self.path)
        if u.path == "/":
            self._send(200, page(ITEMS).encode(), "text/html; charset=utf-8")
        elif u.path == "/img":
            try:
                i = int(parse_qs(u.query).get("i", ["-1"])[0])
                it = ITEMS[i]
            except (ValueError, IndexError):
                self._send(404, b"no", "text/plain")
                return
            if not it["is_img"]:
                self._send(404, b"no", "text/plain")
                return
            try:
                with open(it["path"], "rb") as f:
                    data = f.read()
            except OSError:
                self._send(404, b"no", "text/plain")
                return
            ctype = mimetypes.guess_type(it["path"])[0] or "application/octet-stream"
            self._send(200, data, ctype)
        else:
            self._send(404, b"no", "text/plain")

    def do_POST(self):
        global ITEMS
        path = urlparse(self.path).path
        if path == "/rescan":
            n = refresh()
            self._send(200, json.dumps({"files": n}).encode(), "application/json")
            return
        if path != "/wipe":
            self._send(404, b"no", "text/plain")
            return
        try:
            ln = int(self.headers.get("Content-Length", 0))
            body = json.loads(self.rfile.read(ln) or b"{}")
            idxs = [int(x) for x in body.get("idx", [])]
        except (ValueError, json.JSONDecodeError):
            self._send(400, b"bad", "text/plain")
            return
        with_json = bool(body.get("with_json", True))
        wiped_n, wiped_b = 0, 0
        for i in sorted(set(idxs), reverse=True):
            if 0 <= i < len(ITEMS):
                it = ITEMS[i]
                b = secure_wipe(it["path"])
                if b:
                    wiped_n += 1
                    wiped_b += b
                if with_json and it["is_img"]:
                    jp = os.path.splitext(it["path"])[0] + ".json"
                    if os.path.exists(jp):
                        bj = secure_wipe(jp)
                        if bj:
                            wiped_n += 1
                            wiped_b += bj
        ITEMS = scan()
        print(f"WIPED count={wiped_n} mb={wiped_b / 1048576:.1f}", flush=True)
        self._send(200, json.dumps({"wiped": wiped_n}).encode(), "application/json")


if __name__ == "__main__":
    if not os.path.isdir(ROOT):
        print("VIEWER_ERR root_missing")
        raise SystemExit(1)
    by_suf, total = {}, 0
    for it in ITEMS:
        by_suf[it["suffix"]] = by_suf.get(it["suffix"], 0) + 1
        total += it["size"]
    sufs = " ".join(f"{k or 'noext'}={v}" for k, v in sorted(by_suf.items()))
    print(f"VIEWER_UP port={PORT} files={len(ITEMS)} ({sufs}) "
          f"total_mb={total / 1048576:.1f}", flush=True)
    HTTPServer(("127.0.0.1", PORT), H).serve_forever()
