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
CACHE = Path(
    os.environ.get(
        "OPENPAIR_GATEWAY_CACHE",
        str(Path.home() / ".genny" / "state" / "openpair-gateway"),
    )
)
CACHE.mkdir(parents=True, exist_ok=True)
LOCK = threading.Lock()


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
