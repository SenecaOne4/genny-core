#!/usr/bin/env python3
"""GENNY COMFY LEG v1 (Sentinel, Dec 7, 2026) — the commissioned per-turn
generation leg for OpenPair conversations (Dec 2, 2026 per-use
commission; Seneca's final decision Dec 7, 02:02 EST: build the
commissioned route).

One turn, one ComfyUI process: launched by comfy-up only (its launch
flags carry the fp32 VAE fix — an API prompt inherits the running
server's configuration, so the leg owns its instance's launch and
never attaches to a resident 8188 it did not start), one API prompt,
then the process is killed by port and verified gone.

Router (decided at the habitat, carried in as `explicit`): the class
is bookkeeping only since the Dec 17, 2026 ENGINE SWAP (Seneca's
order) - BOTH classes render on his recovered dual-stack graph:
Lustify-Zenith-V9 -> Lustify-Zenith-V9, two KSamplerAdvanced stages
(0-20 leftover-noise handoff -> 20-end), euler/normal, CFG 8.0,
25 steps, prompt + negative re-encoded per stage off each loader's
own CLIP, VAE decode from the second loader, latent 832x1216 (the
synthetics' convention - a named variant of the recovered 1024x1024
baseline). The old per-class single-pass legs and the backup-
checkpoint retry are retired: a loader failure is an honest failure,
never a silent engine change. Fidelity: Floody's metadata diff.

Completion discipline (Floody's fences, Dec 7, 2026):
  - a frame returns only on execution success PLUS the saved file
    present with size > 0 — history alone is not success;
  - the completion poll is generous (~2x the contended estimate) and
    a poll timeout NEVER auto-resubmits — state is checked once, the
    turn fails honestly;
  - the leg serializes: one prompt at a time (lockfile), and a
    foreign instance on 8188 is a hold, never a kill;
  - pre-fire weather read: swap above ~85% holds the turn instead of
    firing into thrash;
  - saves land under the leg's own output subfolder (genny-turn/),
    never loose in the human-visible output root.
"""
from __future__ import annotations

import json
import os
import re
import signal
import subprocess
import time
import urllib.request
import uuid
from pathlib import Path

COMFY_BASE = "http://127.0.0.1:8188"
COMFY_UP = str(Path.home() / ".local" / "bin" / "comfy-up")
COMFY_HOME = Path.home() / "ComfyUI"
OUTPUT_DIR = COMFY_HOME / "output"
LEG_SUBDIR = "genny-turn"
LOCK_PATH = Path.home() / ".genny" / "state" / "comfy-leg.lock"

CKPT_ENGINE = "Lustify-Zenith-V9.safetensors"

WIDTH, HEIGHT = 832, 1216
CFG = 8.0
SAMPLER = "euler"
SCHEDULER = "normal"
STEPS = 25
STAGE1_END = 20
STAGE2_END = 10000

SWAP_HOLD_PCT = 85.0
LAUNCH_HEALTH_S = 150
POLL_S = 600
POLL_EVERY_S = 3


class ComfyLegHold(Exception):
    """Weather or a foreign/busy instance — the turn holds honestly."""


class ComfyLegError(Exception):
    """The leg fired and failed — the turn steers, never silences."""


def _http(method: str, path: str, payload: dict | None = None, timeout: int = 15):
    req = urllib.request.Request(
        COMFY_BASE + path,
        data=json.dumps(payload).encode("utf-8") if payload is not None else None,
        method=method,
        headers={"Content-Type": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        raw = resp.read().decode("utf-8", errors="replace")
    return json.loads(raw) if raw.strip() else {}


def _answering() -> bool:
    try:
        _http("GET", "/system_stats", timeout=4)
        return True
    except Exception:
        return False


def _swap_used_pct() -> float:
    try:
        out = subprocess.run(
            ["sysctl", "-n", "vm.swapusage"], capture_output=True, text=True, timeout=10
        ).stdout
        total = re.search(r"total\s*=\s*([\d.]+)M", out)
        used = re.search(r"used\s*=\s*([\d.]+)M", out)
        if total and used and float(total.group(1)) > 0:
            return 100.0 * float(used.group(1)) / float(total.group(1))
    except Exception:
        pass
    return 0.0


class _LegLock:
    def __enter__(self):
        LOCK_PATH.parent.mkdir(parents=True, exist_ok=True)
        if LOCK_PATH.exists():
            try:
                pid = int(LOCK_PATH.read_text().strip() or "0")
                os.kill(pid, 0)
                raise ComfyLegHold(f"comfy leg busy (lock pid {pid})")
            except ComfyLegHold:
                raise
            except Exception:
                pass  # stale lock — the holder is gone
        LOCK_PATH.write_text(str(os.getpid()))
        return self

    def __exit__(self, *exc):
        try:
            if LOCK_PATH.exists() and LOCK_PATH.read_text().strip() == str(os.getpid()):
                LOCK_PATH.unlink()
        except Exception:
            pass
        return False


def build_graph(positive: str, negative: str, seed: int, prefix: str) -> dict:
    """Seneca's recovered dual-stack graph (Floody census, Dec 17, 2026):
    two loaders of the same Lustify build, the caller's prompt + negative
    carried VERBATIM into a CLIP encode off EACH loader, stage 1
    KSamplerAdvanced 0-20 returning leftover noise, stage 2 continuing
    20-end with noise off, VAE decode from the SECOND loader."""
    return {
        "1": {"class_type": "CheckpointLoaderSimple", "inputs": {"ckpt_name": CKPT_ENGINE}},
        "2": {"class_type": "CheckpointLoaderSimple", "inputs": {"ckpt_name": CKPT_ENGINE}},
        "3": {"class_type": "CLIPTextEncode", "inputs": {"text": positive, "clip": ["1", 1]}},
        "4": {"class_type": "CLIPTextEncode", "inputs": {"text": negative, "clip": ["1", 1]}},
        "5": {"class_type": "CLIPTextEncode", "inputs": {"text": positive, "clip": ["2", 1]}},
        "6": {"class_type": "CLIPTextEncode", "inputs": {"text": negative, "clip": ["2", 1]}},
        "7": {"class_type": "EmptyLatentImage", "inputs": {"width": WIDTH, "height": HEIGHT, "batch_size": 1}},
        "8": {
            "class_type": "KSamplerAdvanced",
            "inputs": {
                "model": ["1", 0], "noise_seed": int(seed), "steps": STEPS, "cfg": CFG,
                "sampler_name": SAMPLER, "scheduler": SCHEDULER,
                "positive": ["3", 0], "negative": ["4", 0], "latent_image": ["7", 0],
                "add_noise": "enable", "return_with_leftover_noise": "enable",
                "start_at_step": 0, "end_at_step": STAGE1_END,
            },
        },
        "9": {
            "class_type": "KSamplerAdvanced",
            "inputs": {
                "model": ["2", 0], "noise_seed": 0, "steps": STEPS, "cfg": CFG,
                "sampler_name": SAMPLER, "scheduler": SCHEDULER,
                "positive": ["5", 0], "negative": ["6", 0], "latent_image": ["8", 0],
                "add_noise": "disable", "return_with_leftover_noise": "disable",
                "start_at_step": STAGE1_END, "end_at_step": STAGE2_END,
            },
        },
        "10": {"class_type": "VAEDecode", "inputs": {"samples": ["9", 0], "vae": ["2", 2]}},
        "11": {"class_type": "SaveImage", "inputs": {"images": ["10", 0], "filename_prefix": prefix}},
    }


def _port_pids() -> list[int]:
    try:
        out = subprocess.run(
            ["lsof", "-ti", "tcp:8188", "-sTCP:LISTEN"], capture_output=True, text=True, timeout=10
        ).stdout
        return [int(x) for x in out.split() if x.strip().isdigit()]
    except Exception:
        return []


def _kill_own_instance() -> None:
    for pid in _port_pids():
        try:
            os.kill(pid, signal.SIGTERM)
        except Exception:
            pass
    deadline = time.time() + 12
    while time.time() < deadline:
        if not _answering():
            return
        time.sleep(1)
    for pid in _port_pids():
        try:
            os.kill(pid, signal.SIGKILL)
        except Exception:
            pass
    time.sleep(1)


def _run_once(positive: str, negative: str, seed: int) -> tuple[str, str]:
    """Post one prompt to the leg's own running instance; return
    (saved file path, checkpoint used). Raises ComfyLegError."""
    prefix = "gennyturn"
    graph = build_graph(positive, negative, seed, prefix)
    posted = _http("POST", "/prompt", {"prompt": graph, "client_id": uuid.uuid4().hex}, timeout=30)
    prompt_id = str(posted.get("prompt_id") or "")
    if not prompt_id:
        raise ComfyLegError(f"no prompt_id in /prompt response: {str(posted)[:200]}")
    deadline = time.time() + POLL_S
    entry = None
    while time.time() < deadline:
        time.sleep(POLL_EVERY_S)
        try:
            history = _http("GET", f"/history/{prompt_id}", timeout=15)
        except Exception:
            continue
        if prompt_id in history:
            entry = history[prompt_id]
            break
    if entry is None:
        # Poll discipline: check state once, never resubmit.
        raise ComfyLegError(f"prompt {prompt_id} not in history after {POLL_S}s — no resubmit")
    status = entry.get("status") or {}
    if status.get("status_str") != "success" or not status.get("completed"):
        detail = ""
        for msg in status.get("messages") or []:
            if isinstance(msg, list) and msg and msg[0] == "execution_error":
                detail = json.dumps(msg[1])[:400] if len(msg) > 1 else ""
        raise ComfyLegError(f"execution not successful: {status.get('status_str')} {detail}")
    images = []
    for node_out in (entry.get("outputs") or {}).values():
        images.extend(node_out.get("images") or [])
    if not images:
        raise ComfyLegError("execution success but no saved image in outputs")
    img = images[0]
    src = OUTPUT_DIR / str(img.get("subfolder") or "") / str(img.get("filename") or "")
    if not src.exists() or src.stat().st_size <= 0:
        raise ComfyLegError(f"saved file missing or empty: {src}")
    dest_dir = OUTPUT_DIR / LEG_SUBDIR
    dest_dir.mkdir(parents=True, exist_ok=True)
    dest = dest_dir / f"{time.strftime('%Y%m%d_%H%M%S')}_{prompt_id[:8]}_{src.name}"
    src.replace(dest)
    return str(dest), CKPT_ENGINE


def generate_comfy_turn(prompt: str, negative: str, seed: int, explicit: bool) -> dict:
    """Generate one per-turn frame on the commissioned route.
    Returns {"image": path, "checkpoint": ..., "steps": ...,
    "class": "explicit"|"studio"}. Raises ComfyLegHold (weather /
    busy / foreign instance) or ComfyLegError (fired and failed)."""
    if _swap_used_pct() > SWAP_HOLD_PCT:
        raise ComfyLegHold(f"swap above {SWAP_HOLD_PCT:.0f}% — turn held")
    with _LegLock():
        if _answering():
            raise ComfyLegHold("8188 answers but the leg did not launch it — foreign instance, turn held")
        launched = False
        try:
            up = subprocess.run([COMFY_UP], capture_output=True, text=True, timeout=LAUNCH_HEALTH_S)
            deadline = time.time() + 30
            while time.time() < deadline and not _answering():
                time.sleep(2)
            if not _answering():
                raise ComfyLegError(f"comfy-up did not bring 8188 up: {(up.stdout or '')[-200:]}")
            launched = True
            leg_class = "explicit" if explicit else "studio"
            steps = STEPS
            path, used = _run_once(prompt, negative, seed)
            try:
                _log = Path.home() / ".genny" / "state" / "comfy-leg.log"
                with _log.open("a", encoding="utf-8") as fh:
                    fh.write(json.dumps({
                        "ts": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                        "class": leg_class, "checkpoint": used, "steps": steps,
                        "seed": int(seed), "image": path,
                    }) + "\n")
            except Exception:
                pass
            return {"image": path, "checkpoint": used, "steps": steps, "class": leg_class}
        finally:
            if launched:
                _kill_own_instance()
