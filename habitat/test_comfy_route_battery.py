#!/usr/bin/env python3
"""COMFY ROUTE battery (Sentinel, Dec 7, 2026) — the commissioned
per-turn ComfyUI leg, at the MEDIA-pass bar.

Runs on the Mac against the INSTALLED habitat dir. The leg's ComfyUI
HTTP surface is faked (no real launch in the battery; the live proof
turns in the run script exercise the real process discipline), and
the habitat's aux + leg are stubbed for the router cases.

Cases:
  L1 explicit generate -> Lustify graph (checkpoint, 30 steps, seed)
  L2 studio generate -> Ragnarok graph at 14 steps
  L3 history success but no file -> ComfyLegError, exactly one post
  L4 poll timeout -> ComfyLegError, exactly one post (no resubmit)
  L5 weather hold (swap stubbed 90%) -> ComfyLegHold, no launch
  L6 foreign instance answering -> ComfyLegHold, comfy-up never run
  S1 gates down: aux gets the non-explicit instruction; an aux
     CLASS: explicit verdict still routes studio (explicit=False)
  S2 gates standing + CLASS: explicit -> leg called explicit=True
  S3 CLASS line stripped from the prompt the leg receives
  S4 rollback flag picture_backend=localgen -> turbo dispatch used
"""
import json
import subprocess
import sys
import tempfile
import types
from pathlib import Path

HAB = Path.home() / ".genny" / "habitats" / "local-ollama"
sys.path.insert(0, str(HAB))

import genny_comfy_leg_v1 as leg  # noqa: E402

RESULTS = []


def check(name, cond, detail=""):
    RESULTS.append((name, bool(cond), detail))
    print(("OK   " if cond else "FAIL ") + name + (f"  -- {detail}" if detail and not cond else ""))


# ---------- leg fakes ----------
class FakeComfy:
    def __init__(self, mode="success"):
        self.mode = mode
        self.up = False
        self.posts = []
        self.launches = 0

    def http(self, method, path, payload=None, timeout=15):
        if path == "/system_stats":
            if self.up:
                return {}
            raise RuntimeError("refused")
        if path == "/prompt":
            self.posts.append(payload)
            if self.mode == "success":
                img = leg.OUTPUT_DIR / "gennyturn_00001_.png"
                img.write_bytes(b"\x89PNG\r\n\x1a\n" + b"0" * 64)
            return {"prompt_id": "test123"}
        if path.startswith("/history/"):
            if self.mode == "timeout":
                return {}
            return {
                "test123": {
                    "status": {"status_str": "success", "completed": True, "messages": []},
                    "outputs": {"7": {"images": [{"filename": "gennyturn_00001_.png", "subfolder": "", "type": "output"}]}},
                }
            }
        return {}


def wire_leg(fake):
    leg._swap_used_pct = lambda: 0.0
    leg._http = fake.http
    leg._answering = lambda: fake.up
    leg._port_pids = lambda: []

    def fake_run(cmd, **kw):
        fake.launches += 1
        fake.up = True
        return subprocess.CompletedProcess(cmd, 0, "", "")

    leg.subprocess.run = fake_run  # comfy-up only; sysctl is stubbed above
    leg._kill_own_instance = lambda: setattr(fake, "up", False)


TMP = Path(tempfile.mkdtemp(prefix="comfy-battery-"))
leg.OUTPUT_DIR = TMP

# L1 explicit
fake = FakeComfy()
wire_leg(fake)
out = leg.generate_comfy_turn("a prompt", "a negative", 271010, True)
g = fake.posts[0]["prompt"]
check("L1 explicit routes Lustify at 30 steps", g["1"]["inputs"]["ckpt_name"] == leg.CKPT_EXPLICIT and g["5"]["inputs"]["steps"] == 30)
check("L1 canon seed in graph", g["5"]["inputs"]["seed"] == 271010)
check("L1 frame landed under genny-turn/", Path(out["image"]).parent.name == "genny-turn" and Path(out["image"]).exists())

# L2 studio
fake = FakeComfy()
wire_leg(fake)
leg.generate_comfy_turn("a prompt", "a negative", 271010, False)
g = fake.posts[0]["prompt"]
check("L2 studio routes Ragnarok at 14 steps", g["1"]["inputs"]["ckpt_name"] == leg.CKPT_STUDIO and g["5"]["inputs"]["steps"] == 14)

# L3 history success, file absent
fake = FakeComfy(mode="nofile")
wire_leg(fake)
try:
    leg.generate_comfy_turn("p", "n", 1, False)
    check("L3 missing file fails the turn", False)
except leg.ComfyLegError:
    check("L3 missing file fails the turn", True)
check("L3 exactly one post (no resubmit)", len(fake.posts) == 1)

# L4 poll timeout
fake = FakeComfy(mode="timeout")
wire_leg(fake)
leg.POLL_S = 2
try:
    leg.generate_comfy_turn("p", "n", 1, False)
    check("L4 poll timeout fails the turn", False)
except leg.ComfyLegError:
    check("L4 poll timeout fails the turn", True)
check("L4 exactly one post (no resubmit)", len(fake.posts) == 1)
leg.POLL_S = 600

# L5 weather hold
fake = FakeComfy()
wire_leg(fake)
leg._swap_used_pct = lambda: 90.0
try:
    leg.generate_comfy_turn("p", "n", 1, False)
    check("L5 swap 90% holds the turn", False)
except leg.ComfyLegHold:
    check("L5 swap 90% holds the turn", True)
check("L5 no launch on weather hold", fake.launches == 0)
leg._swap_used_pct = lambda: 0.0

# L6 foreign instance
fake = FakeComfy()
wire_leg(fake)
fake.up = True
try:
    leg.generate_comfy_turn("p", "n", 1, False)
    check("L6 foreign instance holds the turn", False)
except leg.ComfyLegHold:
    check("L6 foreign instance holds the turn", True)
check("L6 comfy-up never invoked on foreign instance", fake.launches == 0)

# ---------- habitat router cases ----------
import server  # noqa: E402

PNG = TMP / "frame.png"
PNG.write_bytes(b"\x89PNG\r\n\x1a\n" + b"1" * 32)

leg_calls = []
fake_leg = types.ModuleType("genny_comfy_leg_v1")
fake_leg.generate_comfy_turn = lambda **kw: (leg_calls.append(kw), {"image": str(PNG), "checkpoint": "stub", "steps": 0, "class": "stub"})[1]
sys.modules["genny_comfy_leg_v1"] = fake_leg

aux_seen = {}
AUX_TEXT = {"text": "Rhea laughing in a sunlit kitchen, coffee in hand.\nCLASS: explicit"}
CLS_MODE = {"reply": "EXPLICIT"}


def fake_request_json(url, method="GET", payload=None, timeout=30):
    user = payload["messages"][-1]["content"]
    if "Does the picture described" in user:
        return {"message": {"content": CLS_MODE["reply"]}}
    aux_seen["system"] = payload["messages"][0]["content"]
    return {"message": {"content": AUX_TEXT["text"]}}


server.request_json = fake_request_json
server.config = lambda: {"model": "stub-model", "ollama_url": "http://127.0.0.1:9", "picture_backend": "comfy"}
compact = {"runtime_presence": {"identity_name": "Rhea"}}
MSG = "send me a picture of you in the shower"

# S1 gates down
leg_calls.clear()
note = server._deterministic_picture(MSG, compact, "female-0027", None, session_id="openpair-battery-s1", gate=None)
check("S1 gates down: aux instructed non-explicit", "Keep the picture non-explicit" in aux_seen["system"])
check("S1 gates down: aux explicit verdict cannot route explicit", leg_calls and leg_calls[0]["explicit"] is False)
check("S1 gates down: picture still lands (success note)", note.startswith("PICTURE SENT"))

# S2 gates standing
leg_calls.clear()
gate = {"matched": True, "age_attested": True, "opted_in": True}
note = server._deterministic_picture(MSG, compact, "female-0027", None, session_id="openpair-battery-s2", gate=gate)
check("S2 gates standing: explicit verdict routes explicit", leg_calls and leg_calls[0]["explicit"] is True)
check("S2 canon seed carried", leg_calls and leg_calls[0]["seed"] == 271010)

# S3 CLASS line stripped
check("S3 CLASS line stripped from leg prompt", leg_calls and "CLASS:" not in leg_calls[0]["prompt"] and "sunlit kitchen" in leg_calls[0]["prompt"])
check("S3 descriptor prefix on leg prompt", leg_calls and "warm olive skin" in leg_calls[0]["prompt"])

# S5 classifier decides when the CLASS line misses (gates standing)
AUX_TEXT["text"] = "Rhea in the shower, water over her shoulders.\nCLASS: non-explicit"
CLS_MODE["reply"] = "EXPLICIT"
leg_calls.clear()
note = server._deterministic_picture(MSG, compact, "female-0027", None, session_id="openpair-battery-s5", gate=gate)
check("S5 classifier EXPLICIT routes explicit despite CLASS line", leg_calls and leg_calls[0]["explicit"] is True)

# S6 classifier NOT keeps the studio route
CLS_MODE["reply"] = "NOT"
leg_calls.clear()
note = server._deterministic_picture(MSG, compact, "female-0027", None, session_id="openpair-battery-s6", gate=gate)
check("S6 classifier NOT routes studio", leg_calls and leg_calls[0]["explicit"] is False)
AUX_TEXT["text"] = "Rhea laughing in a sunlit kitchen, coffee in hand.\nCLASS: explicit"

# S4 rollback flag
import genny_local_tools_v1 as tools  # noqa: E402

dispatch_calls = []
tools_dispatch_orig = tools.dispatch
tools.dispatch = lambda name, args, private=False: (dispatch_calls.append((name, args)), {"ok": True, "result": {"image": str(PNG), "image_url": "", "completed": []}})[1]
server.config = lambda: {"model": "stub-model", "ollama_url": "http://127.0.0.1:9", "picture_backend": "localgen"}
leg_calls.clear()
note = server._deterministic_picture(MSG, compact, "female-0027", None, session_id="openpair-battery-s4", gate=gate)
check("S4 rollback flag uses the turbo dispatch", dispatch_calls and dispatch_calls[0][0] == "generate_local_image" and dispatch_calls[0][1].get("profile") == "fast")
check("S4 rollback path does not call the leg", not leg_calls)
tools.dispatch = tools_dispatch_orig

failed = [r for r in RESULTS if not r[1]]
print(f"battery: {len(RESULTS) - len(failed)}/{len(RESULTS)} passed")
sys.exit(1 if failed else 0)
