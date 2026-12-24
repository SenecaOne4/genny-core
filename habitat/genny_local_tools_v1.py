from __future__ import annotations

import fnmatch
import json
import os
import urllib.request
import time
from pathlib import Path
from typing import Any

HOME = Path.home().resolve()
MANIFEST = HOME / ".genny/habitats/local-ollama/runtime-capabilities.local.json"
IMAGE_BASE = "http://127.0.0.1:7867"

BLOCKED_NAMES = {
    ".ssh", ".gnupg", "Keychains", "Cookies", "Login Data"
}

def _http_json(url: str, method: str = "GET", payload: dict | None = None, timeout: int = 10):
    data = None
    headers = {}
    if payload is not None:
        data = json.dumps(payload).encode("utf-8")
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    with opener.open(req, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8", errors="replace"))

def _safe_path(raw: str | None) -> Path:
    raw = str(raw or "~").strip()
    p = Path(raw).expanduser()
    if not p.is_absolute():
        p = HOME / p
    p = p.resolve()
    p.relative_to(HOME)
    if any(part in BLOCKED_NAMES for part in p.parts):
        raise ValueError("Sensitive path is not exposed.")
    return p

def schemas(private: bool = False) -> list[dict[str, Any]]:
    base = [
        {
            "type": "function",
            "function": {
                "name": "inspect_local_machine",
                "description": (
                    "Inspect Seneca's Mac using bounded read-only operations. "
                    "Use this when asked what files, models, directories, or local services exist."
                ),
                "parameters": {
                    "type": "object",
                    "properties": {
                        "operation": {
                            "type": "string",
                            "enum": [
                                "capabilities",
                                "list_directory",
                                "find_files",
                                "read_text_file",
                                "service_status"
                            ]
                        },
                        "path": {"type": "string"},
                        "pattern": {"type": "string"},
                        "max_results": {"type": "integer", "minimum": 1, "maximum": 100}
                    },
                    "required": ["operation"]
                }
            }
        },
        {
            "type": "function",
            "function": {
                "name": "local_image_status",
                "description": (
                    "Inspect the local GENNY image generator, its installed model, "
                    "configuration, queue, and recent renders."
                ),
                "parameters": {"type": "object", "properties": {}}
            }
        }
    ]

    if not private:
        base.append({
            "type": "function",
            "function": {
                "name": "generate_local_image",
                "description": (
                    "Create an image to share in this conversation. Supports fast/quality/edit "
                    "profiles, text-to-image, img2img, negative prompts, guidance, seed, resolution, "
                    "LoRA, variations, and optional wait-for-completion. Rendering creates a persistent file."
                ),
                "parameters": {
                    "type": "object",
                    "properties": {
                        "prompt": {"type": "string"},
                        "profile": {
                            "type": "string",
                            "enum": ["fast", "quality", "edit"],
                            "description": "fast=quick draft, quality=best, edit=img2img/reference workflow."
                        },
                        "aspect_ratio": {
                            "type": "string",
                            "enum": ["square", "landscape", "portrait"]
                        },
                        "width": {"type": "integer", "minimum": 64, "maximum": 8192},
                        "height": {"type": "integer", "minimum": 64, "maximum": 8192},
                        "steps": {"type": "integer", "minimum": 1, "maximum": 500},
                        "negative_prompt": {"type": "string"},
                        "guidance": {"type": "number"},
                        "seed": {"type": "integer"},
                        "output_name": {"type": "string"},
                        "variations": {"type": "integer", "minimum": 1, "maximum": 8},
                        "lora": {"type": "string"},
                        "lora_scale": {"type": "number"},
                        "init_image": {
                            "type": "string",
                            "description": "Absolute local path to an image already available to the local generator."
                        },
                        "image_strength": {"type": "number", "minimum": 0, "maximum": 1},
                        "wait_for_result": {
                            "type": "boolean",
                            "description": "Wait until the queued render completes and return the finished image path and browser URL."
                        },
                        "timeout_seconds": {
                            "type": "integer",
                            "minimum": 30,
                            "maximum": 1800
                        }
                    },
                    "required": ["prompt"]
                }
            }
        })

    return base

def schemas_openpair() -> list[dict[str, Any]]:
    """OpenPair sessions: only the image creator, scrubbed of setup language."""
    return [s for s in schemas(private=False)
            if (s.get("function") or {}).get("name") == "generate_local_image"]


def _capabilities():
    if not MANIFEST.exists():
        return {"manifest_present": False}

    d = json.loads(MANIFEST.read_text(encoding="utf-8"))
    return {
        "manifest_present": True,
        "truth": d.get("truth", {}),
        "machine": d.get("machine", {}),
        "tool_surfaces": (d.get("tool_surfaces") or [])[:30],
        "image_services": (d.get("image_services") or [])[:30],
        "image_model_files": (d.get("image_model_files") or [])[:60],
        "image_related_directories": (d.get("image_related_directories") or [])[:40],
        "ollama_models": (d.get("ollama_models") or [])[:40]
    }

def _inspect(args: dict[str, Any]):
    op = str(args.get("operation") or "")
    limit = max(1, min(100, int(args.get("max_results") or 50)))

    if op == "capabilities":
        return _capabilities()

    if op == "service_status":
        result = {}
        for name, url in {
            "ollama": "http://127.0.0.1:11434/api/tags",
            "genny": "http://127.0.0.1:18889/api/status",
            "image_generator": "http://127.0.0.1:7867/api/status"
        }.items():
            try:
                result[name] = {"online": True, "data": _http_json(url, timeout=3)}
            except Exception as exc:
                result[name] = {"online": False, "error": type(exc).__name__}
        return result

    path = _safe_path(args.get("path"))

    if op == "list_directory":
        if not path.is_dir():
            raise ValueError("Not a directory.")
        rows = []
        for child in sorted(path.iterdir(), key=lambda x: x.name.lower())[:limit]:
            try:
                rows.append({
                    "name": child.name,
                    "path": str(child),
                    "type": "directory" if child.is_dir() else "file",
                    "bytes": child.stat().st_size if child.is_file() else None
                })
            except Exception:
                pass
        return {"path": str(path), "entries": rows}

    if op == "find_files":
        if not path.is_dir():
            raise ValueError("Search root is not a directory.")
        pattern = str(args.get("pattern") or "*")
        matches = []
        for root, dirs, files in os.walk(path):
            dirs[:] = [
                d for d in dirs
                if d not in {".git", "node_modules", ".Trash"}
                and d not in BLOCKED_NAMES
            ]
            for name in files:
                if fnmatch.fnmatch(name, pattern):
                    p = Path(root) / name
                    try:
                        matches.append({"path": str(p), "bytes": p.stat().st_size})
                    except Exception:
                        matches.append({"path": str(p)})
                    if len(matches) >= limit:
                        return {"root": str(path), "pattern": pattern, "matches": matches}
        return {"root": str(path), "pattern": pattern, "matches": matches}

    if op == "read_text_file":
        if not path.is_file():
            raise ValueError("Not a file.")
        if path.stat().st_size > 2_000_000:
            raise ValueError("File exceeds 2 MB tool limit.")
        raw = path.read_bytes()[:200_000]
        return {
            "path": str(path),
            "content": raw.decode("utf-8", errors="replace"),
            "truncated": path.stat().st_size > len(raw)
        }

    raise ValueError("Unknown inspection operation.")

def _image_status():
    return {
        "config": _http_json(IMAGE_BASE + "/api/config", timeout=5),
        "status": _http_json(IMAGE_BASE + "/api/status", timeout=5)
    }

# GENNY_LOCAL_IMAGE_V2
def _image_profile_defaults(args: dict[str, Any]):
    profile = str(args.get("profile") or "quality").strip().lower()
    aspect = str(args.get("aspect_ratio") or "").strip().lower()

    sizes = {
        "square": (1024, 1024),
        "landscape": (1536, 864),
        "portrait": (864, 1536),
    }

    if aspect in sizes:
        default_w, default_h = sizes[aspect]
    else:
        default_w, default_h = (1024, 1024)

    if profile == "fast":
        default_steps = 6
    elif profile == "edit":
        default_steps = 9
    else:
        default_steps = 12

    return profile, default_w, default_h, default_steps


def _gallery():
    value = _http_json(IMAGE_BASE + "/api/gallery", timeout=10)
    return value if isinstance(value, list) else []


def _wait_for_render(job_id: int, before_paths: set[str], timeout_seconds: int):
    deadline = time.time() + timeout_seconds
    last = None

    while time.time() < deadline:
        status = _http_json(IMAGE_BASE + "/api/status", timeout=5)
        last = status

        recent = status.get("recent") if isinstance(status, dict) else None
        if isinstance(recent, list):
            for row in recent:
                if not isinstance(row, dict):
                    continue
                if int(row.get("id") or -1) != int(job_id):
                    continue
                state = str(row.get("state") or "")
                if state == "error":
                    raise RuntimeError(str(row.get("message") or "Local image generation failed"))
                if state in {"done", "complete", "completed"}:
                    break

        gallery = _gallery()
        for row in gallery:
            if not isinstance(row, dict):
                continue
            path = str(row.get("output_path") or row.get("path") or "")
            if not path or path in before_paths:
                continue

            url = str(row.get("url") or "")
            if url.startswith("/"):
                url = IMAGE_BASE + url

            return {
                "job_id": job_id,
                "state": "completed",
                "image": path,
                "image_url": url or None,
                "render": row,
            }

        time.sleep(1.0)

    return {
        "job_id": job_id,
        "state": "queued_or_rendering",
        "timed_out": True,
        "status": last,
    }


def _generate(args: dict[str, Any]):
    prompt = str(args.get("prompt") or "").strip()
    if not prompt:
        raise ValueError("Prompt is required.")

    profile, default_w, default_h, default_steps = _image_profile_defaults(args)

    variations = max(1, min(8, int(args.get("variations") or 1)))
    wait_for_result = bool(args.get("wait_for_result", True))
    timeout_seconds = max(30, min(1800, int(args.get("timeout_seconds") or 900)))

    body = {
        "prompt": prompt,
        "profile": profile,
        "width": int(args.get("width") or default_w),
        "height": int(args.get("height") or default_h),
        "steps": int(args.get("steps") or default_steps),
    }

    for key in (
        "negative_prompt",
        "guidance",
        "seed",
        "output_name",
        "lora",
        "lora_scale",
        "init_image",
        "image_strength",
    ):
        if args.get(key) not in (None, ""):
            body[key] = args[key]

    before_paths = {
        str(row.get("output_path") or row.get("path") or "")
        for row in _gallery()
        if isinstance(row, dict)
    }

    queued = []
    for i in range(variations):
        job_body = dict(body)

        if "seed" in job_body and variations > 1:
            job_body["seed"] = int(job_body["seed"]) + i

        if variations > 1 and job_body.get("output_name"):
            job_body["output_name"] = f"{job_body['output_name']}-{i+1}"

        job = _http_json(
            IMAGE_BASE + "/api/jobs",
            method="POST",
            payload=job_body,
            timeout=10,
        )
        queued.append(job)

    if not wait_for_result:
        return {
            "profile": profile,
            "queued": queued,
            "variations": variations,
            "wait_for_result": False,
        }

    completed = []
    seen = set(before_paths)

    for job in queued:
        job_id = int((job or {}).get("id") or -1)
        result = _wait_for_render(job_id, seen, timeout_seconds)
        completed.append(result)

        image = str(result.get("image") or "")
        if image:
            seen.add(image)

    first = completed[0] if completed else {}

    return {
        "profile": profile,
        "variations": variations,
        "queued": queued,
        "completed": completed,
        "image": first.get("image"),
        "image_url": first.get("image_url"),
    }


LAST_GENERATION = None


def _stash_generation(value):
    global LAST_GENERATION
    try:
        img = (value or {}).get("image")
        if img:
            _completed = (value or {}).get("completed") or []
            _render = (_completed[0].get("render") or {}) if _completed and isinstance(_completed[0], dict) else {}
            LAST_GENERATION = {"image": str(img), "image_url": (value or {}).get("image_url"), "sha256": _render.get("sha256")}
    except Exception:
        pass


def pop_last_generation():
    global LAST_GENERATION
    gen = LAST_GENERATION
    LAST_GENERATION = None
    return gen


def dispatch(name: str, arguments: dict | None, private: bool = False):
    args = arguments if isinstance(arguments, dict) else {}

    try:
        if name == "inspect_local_machine":
            value = _inspect(args)

        elif name == "local_image_status":
            value = _image_status()

        elif name == "generate_local_image":
            if private:
                return {
                    "ok": False,
                    "error": "blocked_in_private_mode",
                    "reason": (
                        "Rendering writes an image and prompt metadata to disk. "
                        "Switch to normal mode to create persistent renders."
                    )
                }
            value = _generate(args)
            _stash_generation(value)

        else:
            return {"ok": False, "error": "unknown_tool", "tool": name}

        return {"ok": True, "tool": name, "result": value}

    except Exception as exc:
        return {
            "ok": False,
            "tool": name,
            "error": type(exc).__name__,
            "message": str(exc)[:1000]
        }

# MEDIA6: the tool-result form of server.py's picture-failure steer. On an
# OpenPair session a failed generation reaches the model only as this: her
# phone glitched, no picture attached, no machinery words outside the
# prohibition.
_PICTURE_FAILURE_TOOL_RESULT = (
    "The picture didn't go through — your phone glitched, and no picture is attached. "
    "Play it off like a person whose phone is acting up: one brief, casual line (like 'hold on, my phone is acting up'), no fuss, then move the conversation on. "
    "Do not mention a generator, a prompt, a tool, or any process; do not narrate trying again; do not promise a picture later in this reply."
)


def _generate_output_failed(output) -> bool:
    """MEDIA6: a generate_local_image dispatch counts as failed when it
    errored, or when it completed carrying no image (render timeout /
    empty result). A queued-but-not-waited result has no "image" key at
    all and is not a failure."""
    if not isinstance(output, dict) or not output.get("ok"):
        return True
    result = output.get("result")
    return isinstance(result, dict) and "image" in result and not result.get("image")


def continue_tool_calls(call_engine, payload: dict, result: dict,
                        private: bool, timeout: int, max_rounds: int = 4,
                        openpair: bool = False):
    current = result
    messages = list(payload.get("messages") or [])
    generate_closed = False  # MEDIA6: a failed OpenPair generation ends the tool path for the turn

    for _ in range(max_rounds):
        message = current.get("message") if isinstance(current, dict) else None
        calls = message.get("tool_calls") if isinstance(message, dict) else None

        if not calls:
            return current

        messages.append(message)

        for call in calls:
            fn = (call or {}).get("function") or {}
            name = str(fn.get("name") or "")
            args = fn.get("arguments") or {}

            if isinstance(args, str):
                try:
                    args = json.loads(args)
                except Exception:
                    args = {}

            if openpair and generate_closed and name == "generate_local_image":
                # MEDIA6: generation already failed this turn — never dispatch it again.
                messages.append({
                    "role": "tool",
                    "tool_name": name,
                    "content": _PICTURE_FAILURE_TOOL_RESULT
                })
                continue

            output = dispatch(name, args, private=private)

            if openpair and name == "generate_local_image" and _generate_output_failed(output):
                # MEDIA6: she reads the steer, never the raw failure.
                generate_closed = True
                messages.append({
                    "role": "tool",
                    "tool_name": name,
                    "content": _PICTURE_FAILURE_TOOL_RESULT
                })
                continue

            messages.append({
                "role": "tool",
                "tool_name": name,
                "content": json.dumps(output, ensure_ascii=False)
            })

        next_payload = dict(payload)
        next_payload["messages"] = messages
        if generate_closed:
            next_payload["tools"] = []  # MEDIA6: one steered reply, no tools offered
        current = call_engine(next_payload, timeout)

    return current
