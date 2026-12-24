#!/usr/bin/env python3
import hashlib
import hmac
import json
import os
import threading
import time
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HOST = os.environ.get("OPENPAIR_GATEWAY_HOST", "127.0.0.1")
PORT = int(os.environ.get("OPENPAIR_GATEWAY_PORT", "18890"))
HABITAT_URL = os.environ.get(
    "OPENPAIR_HABITAT_URL",
    "http://127.0.0.1:18889/api/chat",
)
TOKEN = os.environ.get("GENNY_HABITAT_TOKEN", "")
SAY_TOKEN = os.environ.get("GENERAL_SAY_TOKEN", "")
CACHE = Path(
    os.environ.get(
        "OPENPAIR_GATEWAY_CACHE",
        str(Path.home() / ".genny" / "state" / "openpair-gateway"),
    )
)
CACHE.mkdir(parents=True, exist_ok=True)
LOCK = threading.Lock()

OLLAMA_URL = os.environ.get("OPENPAIR_OLLAMA_URL", "http://127.0.0.1:11434")
VISION_MODEL = os.environ.get("OPENPAIR_VISION_MODEL", "qwen3-vl:4b-instruct")
GENERAL_HABITAT_URL = os.environ.get(
    "GENERAL_HABITAT_URL", "http://127.0.0.1:18891/api/chat"
)
GENERAL_IDENTITY_ID = "ai-general-0001"
INSPECT_SYSTEM = (
    "You are the vision seat for a general contractor's inspection "
    "pipeline. Look at the frame or frames and describe what is "
    "actually there. Answer with a single JSON object and nothing "
    "else, with exactly these keys: summary (one or two plain "
    "sentences saying what the frames show, as a string), shows "
    "(a list of short plain statements of what is directly "
    "visible — the space or subject, its materials, condition, "
    "damage, defects, hazards, incomplete work, and anything else "
    "plainly in view), cannot_determine (a list of what cannot be "
    "judged from these frames and would need another view), "
    "next_shots (a list of the specific additional views that "
    "would settle each cannot_determine item, in the same order). "
    "shows must never be empty when frames were provided: if the "
    "frames show something other than a work area, say plainly "
    "what they do show. Be specific and factual. Do not estimate "
    "prices. Do not invent details you cannot see. Do not address "
    "the homeowner."
)



def send_json(handler, value, status=200):
    raw = json.dumps(value, ensure_ascii=False).encode("utf-8")
    handler.send_response(status)
    handler.send_header("Content-Type", "application/json; charset=utf-8")
    handler.send_header("Content-Length", str(len(raw)))
    handler.send_header("Cache-Control", "no-store")
    handler.end_headers()
    handler.wfile.write(raw)


def cache_path(operation_id):
    digest = hashlib.sha256(operation_id.encode("utf-8")).hexdigest()
    return CACHE / f"{digest}.json"


def handle_inspect(handler):
    """POST /v1/general/inspect — the staged-camera ingest route.

    Body: {"images": [<base64>, ...] (1..6), "prompt": str (opt),
    "operation_id": str (opt, echoed for correlation)}. The frames
    ride one vision call; the reply takes the settled hybrid
    result set: {"summary": str, "shows": [...],
    "cannot_determine": [...], "next_shots": [...],
    "frames_read": int, "model": str, "operation_id": ...}.
    """
    authorization = handler.headers.get("Authorization", "")
    supplied = authorization[7:] if authorization.startswith("Bearer ") else ""
    if not TOKEN or not supplied or not hmac.compare_digest(supplied, TOKEN):
        send_json(handler, {"error": "unauthorized"}, 401)
        return
    try:
        length = int(handler.headers.get("Content-Length", "0"))
        if length <= 0 or length > 12000000:
            raise ValueError("invalid_request_size")
        body = json.loads(handler.rfile.read(length))
        if not isinstance(body, dict):
            raise ValueError("json_object_required")
        images = body.get("images")
        if not isinstance(images, list) or not (1 <= len(images) <= 6):
            raise ValueError("invalid_images")
        for image in images:
            if not isinstance(image, str) or not (1000 <= len(image) <= 6000000):
                raise ValueError("invalid_image")
        prompt = str(body.get("prompt") or "").strip()
        if len(prompt) > 2000:
            raise ValueError("invalid_prompt")
        operation_id = str(body.get("operation_id") or "").strip()
        if len(operation_id) > 160:
            raise ValueError("invalid_operation_id")
        if not prompt:
            prompt = "Inspect these frames and report your findings."
        request = urllib.request.Request(
            OLLAMA_URL + "/api/chat",
            data=json.dumps({
                "model": VISION_MODEL,
                "messages": [
                    {"role": "system", "content": INSPECT_SYSTEM},
                    {"role": "user", "content": prompt, "images": images},
                ],
                "stream": False,
                "keep_alive": "5m",
                "options": {"num_ctx": 8192},
            }).encode("utf-8"),
            method="POST",
            headers={"Content-Type": "application/json"},
        )
        try:
            with urllib.request.urlopen(request, timeout=600) as response:
                result = json.loads(response.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            raw = exc.read().decode("utf-8", errors="replace")
            send_json(handler, {"error": "vision_error", "detail": raw[:500]}, 502)
            return
        raw_text = str((result.get("message") or {}).get("content") or "").strip()
        if not raw_text:
            send_json(handler, {"error": "invalid_vision_response"}, 502)
            return
        # The reply takes the settled hybrid result set outright:
        # {summary, shows, cannot_determine, next_shots}. The seat
        # is chartered to answer in that JSON; the parse is strict,
        # and an unparseable answer degrades honestly — the raw
        # read rides in shows and the other fields stay empty.
        # Nothing is invented to fill them.
        diagnosis = None
        candidate = raw_text
        if candidate.startswith("```"):
            candidate = candidate.strip("`")
            if candidate.lower().startswith("json"):
                candidate = candidate[4:]
            candidate = candidate.strip()
        try:
            parsed = json.loads(candidate)
            if isinstance(parsed, dict):
                diagnosis = {"summary": str(parsed.get("summary") or "")[:600]}
                for key in ("shows", "cannot_determine", "next_shots"):
                    value = parsed.get(key)
                    if not isinstance(value, list):
                        value = []
                    diagnosis[key] = [str(item)[:300] for item in value[:12]]
        except Exception:
            diagnosis = None
        if diagnosis is None:
            diagnosis = {
                "summary": "",
                "shows": [raw_text[:2000]],
                "cannot_determine": [],
                "next_shots": [],
            }
        if not diagnosis["shows"]:
            # The seat answered but left shows empty (seen on
            # synthetic frames: the read lands in the summary and
            # the list ships bare). One corrective retry with the
            # miss named; the retry ships only if it populates.
            try:
                retry_prompt = (
                    prompt + "\n\nYour previous answer left the shows "
                    "list empty. Look again and list the visible facts "
                    "in shows \u2014 surfaces, objects, text, digits, "
                    "patterns, colors \u2014 whatever is actually in "
                    "the frames, test patterns included.")
                retry_req = urllib.request.Request(
                    OLLAMA_URL + "/api/chat",
                    data=json.dumps({
                        "model": VISION_MODEL,
                        "messages": [
                            {"role": "system", "content": INSPECT_SYSTEM},
                            {"role": "user", "content": retry_prompt,
                             "images": images},
                        ],
                        "stream": False,
                        "keep_alive": "5m",
                        "options": {"num_ctx": 8192},
                    }).encode("utf-8"),
                    method="POST",
                    headers={"Content-Type": "application/json"},
                )
                with urllib.request.urlopen(retry_req, timeout=600) as resp2:
                    result2 = json.loads(resp2.read().decode("utf-8"))
                raw2 = str((result2.get("message") or {}).get(
                    "content") or "").strip()
                cand2 = raw2
                if cand2.startswith("```"):
                    cand2 = cand2.strip("`")
                    if cand2.lower().startswith("json"):
                        cand2 = cand2[4:]
                    cand2 = cand2.strip()
                parsed2 = json.loads(cand2)
                if isinstance(parsed2, dict):
                    diag2 = {"summary": str(parsed2.get("summary") or "")[:600]}
                    for key in ("shows", "cannot_determine", "next_shots"):
                        value = parsed2.get(key)
                        if not isinstance(value, list):
                            value = []
                        diag2[key] = [str(item)[:300] for item in value[:12]]
                    if diag2["shows"]:
                        diagnosis = diag2
            except Exception:
                pass
        reply = dict(diagnosis)
        reply["frames_read"] = len(images)
        reply["model"] = VISION_MODEL
        reply["operation_id"] = operation_id or None
        send_json(handler, reply)
    except (ValueError, json.JSONDecodeError) as exc:
        send_json(handler, {"error": str(exc)}, 400)
    except Exception as exc:
        send_json(handler, {"error": "gateway_error", "detail": str(exc)[:500]}, 500)



def _message_text(content):
    if isinstance(content, str):
        return content.strip()
    if isinstance(content, list):
        parts = []
        for part in content:
            if isinstance(part, dict) and part.get("type") in ("text", None):
                text = part.get("text")
                if isinstance(text, str):
                    parts.append(text)
        return "\n".join(parts).strip()
    return ""


def handle_general_say(handler):
    """POST /v1/general/say — the AI General's door leg (added Dec 9, 2026).

    Adapter contract with the emerald seam: request
    {"messages": [...], "temperature": ..., "max_tokens": ...} with the
    gateway Bearer; reply {"response": str}. The conversation maps to
    the General's own habitat (port 18891): the last user message is
    the turn, and the habitat session derives from the first user
    message so a continuing thread keeps one session. An engine
    refusal surfaces as an error — there is no silent fallback here.
    """
    authorization = handler.headers.get("Authorization", "")
    supplied = authorization[7:] if authorization.startswith("Bearer ") else ""
    _say_ok = bool(supplied) and (
        (bool(TOKEN) and hmac.compare_digest(supplied, TOKEN))
        or (bool(SAY_TOKEN) and hmac.compare_digest(supplied, SAY_TOKEN)))
    if not _say_ok:
        send_json(handler, {"error": "unauthorized"}, 401)
        return
    try:
        length = int(handler.headers.get("Content-Length", "0"))
        if length <= 0 or length > 200000:
            raise ValueError("invalid_request_size")
        body = json.loads(handler.rfile.read(length))
        if not isinstance(body, dict):
            raise ValueError("json_object_required")
        messages = body.get("messages")
        if not isinstance(messages, list) or not messages:
            raise ValueError("messages_required")
        user_texts = []
        for item in messages:
            if isinstance(item, dict) and item.get("role") in ("user", None):
                text = _message_text(item.get("content"))
                if text:
                    user_texts.append(text)
        if not user_texts:
            raise ValueError("no_user_message")
        message = user_texts[-1]
        if len(message) > 8000:
            raise ValueError("message_too_long")
        digest = hashlib.sha256(user_texts[0].encode("utf-8")).hexdigest()[:16]
        payload = {
            "message": message,
            "session_id": f"general-{digest}",
            "identity_id": GENERAL_IDENTITY_ID,
        }
        req = urllib.request.Request(
            GENERAL_HABITAT_URL,
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=1100) as resp:
                result = json.loads(resp.read().decode("utf-8"))
        except Exception as exc:
            send_json(handler, {"error": "engine_refused", "detail": str(exc)[:300]}, 502)
            return
        response = result.get("response") if isinstance(result, dict) else None
        if not isinstance(response, str) or not response.strip():
            send_json(handler, {"error": "engine_refused", "detail": "empty_response"}, 502)
            return
        send_json(handler, {"response": response})
    except (ValueError, json.JSONDecodeError) as exc:
        send_json(handler, {"error": str(exc)}, 400)
    except Exception as exc:
        send_json(handler, {"error": "gateway_error", "detail": str(exc)[:500]}, 500)


class Handler(BaseHTTPRequestHandler):
    server_version = "GENNYOpenPairGateway/1.0"

    def log_message(self, fmt, *args):
        return

    def do_GET(self):
        if self.path == "/health":
            send_json(self, {"status": "ok", "service": "genny-openpair-habitat-gateway"})
            return
        if self.path.startswith("/v1/once/"):
            token = self.path[len("/v1/once/"):].strip().split("?")[0]
            grants_path = CACHE.parent / "gateway-once.json"
            try:
                grants = json.loads(grants_path.read_text())
            except Exception:
                grants = {}
            grant = grants.get(token) or {}
            if not grant or grant.get("used") or time.time() > float(grant.get("expires") or 0):
                send_json(self, {"error": "not_found"}, 404)
                return
            grant["used"] = True
            try:
                grants_path.write_text(json.dumps(grants))
            except Exception:
                pass
            entry = {}
            try:
                registry = json.loads((CACHE.parent / "habitat-media.json").read_text())
                entry = registry.get(str(grant.get("media_id") or "")) or {}
            except Exception:
                entry = {}
            raw = None
            image_url = str(entry.get("image_url") or "")
            if entry and image_url.startswith("http://127.0.0.1:7867/"):
                try:
                    with urllib.request.urlopen(image_url, timeout=60) as _resp:
                        raw = _resp.read()
                except Exception:
                    raw = None
            if raw is None:
                file_path = Path(str(entry.get("path") or ""))
                if not entry or not file_path.is_file():
                    send_json(self, {"error": "not_found"}, 404)
                    return
                raw = file_path.read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", str(entry.get("mime") or "application/octet-stream"))
            self.send_header("Content-Length", str(len(raw)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(raw)
            return
        if self.path.startswith("/v1/media/"):
            authorization = self.headers.get("Authorization", "")
            supplied = authorization[7:] if authorization.startswith("Bearer ") else ""
            if not TOKEN or not supplied or not hmac.compare_digest(supplied, TOKEN):
                send_json(self, {"error": "unauthorized"}, 401)
                return
            media_id = self.path[len("/v1/media/"):].strip().split("?")[0]
            entry = {}
            try:
                registry = json.loads((CACHE.parent / "habitat-media.json").read_text())
                entry = registry.get(media_id) or {}
            except Exception:
                entry = {}
            # MEDIA FENCE (Dec 7, 2026): a stamped row serves only
            # under its own identity. The caller (GENNY Core's media
            # door) names the identity it is serving for; a mismatch
            # is a plain not_found — no oracle about what exists.
            # Unstamped legacy rows and identity-less pulls serve as
            # before.
            import urllib.parse as _up

            _want_identity = (_up.parse_qs(_up.urlparse(self.path).query).get("identity") or [""])[0]
            if entry.get("identity_id") and _want_identity and entry["identity_id"] != _want_identity:
                send_json(self, {"error": "not_found"}, 404)
                return
            raw = None
            image_url = str(entry.get("image_url") or "")
            if entry and image_url.startswith("http://127.0.0.1:7867/"):
                try:
                    with urllib.request.urlopen(image_url, timeout=60) as _resp:
                        raw = _resp.read()
                except Exception:
                    raw = None
            if raw is None:
                file_path = Path(str(entry.get("path") or ""))
                if not entry or not file_path.is_file():
                    send_json(self, {"error": "not_found"}, 404)
                    return
                raw = file_path.read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", str(entry.get("mime") or "application/octet-stream"))
            self.send_header("Content-Length", str(len(raw)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(raw)
            return
        send_json(self, {"error": "not_found"}, 404)

    def do_POST(self):
        if self.path == "/v1/general/inspect":
            handle_inspect(self)
            return
        if self.path == "/v1/general/say":
            handle_general_say(self)
            return
        if self.path != "/v1/turn":
            send_json(self, {"error": "not_found"}, 404)
            return

        authorization = self.headers.get("Authorization", "")
        supplied = authorization[7:] if authorization.startswith("Bearer ") else ""
        if not TOKEN or not supplied or not hmac.compare_digest(supplied, TOKEN):
            send_json(self, {"error": "unauthorized"}, 401)
            return

        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length <= 0 or length > 20000:
                raise ValueError("invalid_request_size")
            body = json.loads(self.rfile.read(length))
            if not isinstance(body, dict):
                raise ValueError("json_object_required")

            operation_id = str(body.get("operation_id") or "").strip()
            session_id = str(body.get("session_id") or "").strip()
            message = str(body.get("message") or "").strip()
            identity_id = str(body.get("identity_id") or "").strip()
            speaker_principal_id = str(body.get("speaker_principal_id") or "").strip()
            client_principal_id = str(body.get("client_principal_id") or "").strip()
            relationship_id = str(body.get("relationship_id") or "").strip()
            identity_context = body.get("identity_context") if isinstance(body.get("identity_context"), dict) else {}
            # COMFY ROUTE (Dec 7, 2026): the per-turn gate stamp
            # (matched / age_attested / opted_in) rides to the habitat,
            # whose router serves the explicit class only when the
            # stamp stands. Absent stamp = gates down.
            gate = body.get("gate") if isinstance(body.get("gate"), dict) else None

            if not operation_id or len(operation_id) > 160:
                raise ValueError("invalid_operation_id")
            if not session_id or len(session_id) > 96:
                raise ValueError("invalid_session_id")
            if not message or len(message) > 8000:
                raise ValueError("invalid_message")
            if not identity_id or len(identity_id) > 64:
                raise ValueError("invalid_identity_id")
            if not speaker_principal_id or len(speaker_principal_id) > 160:
                raise ValueError("invalid_speaker_principal_id")
            if not client_principal_id or len(client_principal_id) > 160:
                raise ValueError("invalid_client_principal_id")
            if not relationship_id or len(relationship_id) > 160:
                raise ValueError("invalid_relationship_id")

            destination = cache_path(operation_id)

            # REPLAY-LOCK FIX (Dec 7, 2026, follow-up from the
            # 36781bbb arc): the replay check runs BEFORE the turn
            # lock. Cache files are written by tmp + os.replace and
            # never modified afterwards — immutable once visible — so
            # a completed turn's replay never has to wait behind a
            # live turn holding the lock. (On Dec 7 a cache-hit
            # re-drive timed out behind a proof turn for exactly
            # this reason.) The in-lock re-check below stays: two
            # concurrent POSTs of one operation_id still collapse to
            # a single habitat call.
            if destination.exists():
                cached = json.loads(destination.read_text())
                cached["idempotent_replay"] = True
                send_json(self, cached)
                return

            with LOCK:
                if destination.exists():
                    cached = json.loads(destination.read_text())
                    cached["idempotent_replay"] = True
                    send_json(self, cached)
                    return

                request = urllib.request.Request(
                    HABITAT_URL,
                    data=json.dumps({
                        "message": message,
                        "session_id": session_id,
                        "identity_id": identity_id,
                        "speaker_principal_id": speaker_principal_id,
                        "client_principal_id": client_principal_id,
                        "relationship_id": relationship_id,
                        "identity_context": identity_context,
                        **({"gate": gate} if gate is not None else {}),
                    }).encode("utf-8"),
                    method="POST",
                    headers={"Content-Type": "application/json"},
                )

                try:
                    with urllib.request.urlopen(request, timeout=1200) as response:
                        raw = response.read().decode("utf-8")
                        result = json.loads(raw)
                except urllib.error.HTTPError as exc:
                    raw = exc.read().decode("utf-8", errors="replace")
                    send_json(
                        self,
                        {"error": "habitat_error", "detail": raw[:1000]},
                        502,
                    )
                    return

                if not isinstance(result, dict) or not str(result.get("response") or "").strip():
                    send_json(self, {"error": "invalid_habitat_response"}, 502)
                    return

                result["operation_id"] = operation_id
                result["idempotent_replay"] = False

                # MEDIA FENCE (Dec 7, 2026): provenance stamp, second
                # half — the habitat stamped identity + session at
                # registration; the gateway adds the operation id now
                # that the turn has completed. Best-effort: a stamp
                # failure never fails the turn.
                try:
                    _media_items = result.get("media") or []
                    if _media_items:
                        _registry_path = CACHE.parent / "habitat-media.json"
                        _registry = json.loads(_registry_path.read_text())
                        _changed = False
                        for _item in _media_items:
                            _mid = str((_item or {}).get("media_id") or "")
                            if _mid and _mid in _registry and not _registry[_mid].get("operation_id"):
                                _registry[_mid]["operation_id"] = operation_id
                                _changed = True
                        if _changed:
                            _registry_path.write_text(json.dumps(_registry, indent=1))
                except Exception:
                    pass

                tmp = destination.with_suffix(".tmp")
                tmp.write_text(json.dumps(result, ensure_ascii=False))
                os.replace(tmp, destination)
                send_json(self, result)

        except (ValueError, json.JSONDecodeError) as exc:
            send_json(self, {"error": str(exc)}, 400)
        except Exception as exc:
            send_json(self, {"error": "gateway_error", "detail": str(exc)[:500]}, 500)


if __name__ == "__main__":
    if not TOKEN:
        raise SystemExit("GENNY_HABITAT_TOKEN is required")
    ThreadingHTTPServer((HOST, PORT), Handler).serve_forever()
