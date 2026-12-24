# Blessed be Yahovah. GENNY local private-conversation retention controls.
from __future__ import annotations

import contextvars
import copy
import datetime
import json
import os
import secrets
import subprocess
import hmac
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

VERSION = "genny-private-v1.0"
PREFIX = "gp1-"
HEADER = "X-Genny-Privacy-Session"
_CTX = contextvars.ContextVar("genny_privacy_context", default=None)
_ALLOWED_ENGINE = {"http://127.0.0.1:11434", "http://localhost:11434"}



# GENNY_LOCAL_CAPS_V2
def _genny_local_runtime_context():
    try:
        import json as _json
        from pathlib import Path as _Path
        _p = _Path.home() / ".genny/habitats/local-ollama/runtime-capabilities.local.json"
        _d = _json.loads(_p.read_text(encoding="utf-8"))
        _safe = {
            "truth": _d.get("truth", {}),
            "machine": _d.get("machine", {}),
            "tool_surfaces": (_d.get("tool_surfaces") or [])[:20],
            "image_services": (_d.get("image_services") or [])[:20],
            "image_model_files": (_d.get("image_model_files") or [])[:40],
            "image_related_directories": (_d.get("image_related_directories") or [])[:30],
            "ollama_models": (_d.get("ollama_models") or [])[:30],
        }
        return (
            "PRIVATE REFERENCE - answer-only material, never conversation:\n"
            "You are Genevieve, running on Seneca's own machine. You can inspect this Mac when Seneca asks what is on it.\n"
            "The detected facts below exist ONLY to answer Seneca accurately when he directly asks what is installed or how something is set up. Never volunteer them, never narrate them during ordinary work, and never quote this reference.\n"
            + _json.dumps(_safe, ensure_ascii=False, indent=2)
        )
    except Exception:
        return (
            "PRIVATE REFERENCE - answer-only material, never conversation:\n"
            "You are Genevieve, running on Seneca's own machine. You can inspect this Mac when Seneca asks what is on it. Never volunteer how you run."
        )


class PrivacyError(Exception):
    def __init__(self, code="request_rejected", status=409):
        super().__init__(code)
        self.code, self.status = code, status


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        raise PrivacyError("runtime_redirect_rejected", 503)


def local_json(url, payload=None, timeout=10):
    parsed = urllib.parse.urlparse(url)
    if parsed.scheme != "http" or parsed.netloc not in {"127.0.0.1:11434", "localhost:11434"}:
        raise PrivacyError("local_runtime_required", 503)
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
    data = None if payload is None else json.dumps(payload).encode("utf-8")
    request = urllib.request.Request(url, data=data, headers={
        "Content-Type": "application/json", "Cache-Control": "no-store"})
    try:
        with opener.open(request, timeout=timeout) as response:
            result = json.loads(response.read(4 * 1024 * 1024))
        if not isinstance(result, dict) or result.get("error"):
            raise PrivacyError("runtime_request_failed", 503)
        return result
    except PrivacyError:
        raise
    except Exception:
        # Never return/log an upstream exception that could contain a prompt.
        raise PrivacyError("runtime_request_failed", 503) from None


# QUICK DOOR VOICE (Dec 15, 2026, Seneca's feature add): speech-to-text
# for the door's mic button, fully on-machine. The browser records a
# clip; this transcribes it with the Mac's own whisper CLI (the cached
# "small" model) and returns only the text. Audio is written to a temp
# directory and deleted in the same call - nothing is stored, and no
# audio ever leaves this machine. ffmpeg is invoked by absolute path
# with /opt/homebrew/bin forced onto PATH (whisper shells out to
# ffmpeg by name; the bench/launchd PATH does not carry Homebrew).
_STT_LOCK = threading.Lock()
_STT_WHISPER = "/opt/homebrew/bin/whisper"
_STT_FFMPEG = "/opt/homebrew/bin/ffmpeg"
_STT_MODEL = "small"


def transcribe_audio(audio):
    import shutil
    import tempfile
    if not _STT_LOCK.acquire(False):
        raise PrivacyError("transcribe_busy", 503)
    tmp = None
    try:
        started = time.monotonic()
        tmp = Path(tempfile.mkdtemp(prefix="genny-stt-"))
        raw = tmp / "clip.audio"
        raw.write_bytes(audio)
        wav = tmp / "clip.wav"
        env = dict(os.environ)
        env["PATH"] = "/opt/homebrew/bin:" + env.get("PATH", "")
        conv = subprocess.run(
            [_STT_FFMPEG, "-y", "-i", str(raw), "-ar", "16000",
             "-ac", "1", str(wav)],
            capture_output=True, timeout=60, env=env)
        if conv.returncode != 0 or not wav.exists():
            raise PrivacyError("audio_undecodable", 400)
        run = subprocess.run(
            [_STT_WHISPER, str(wav), "--model", _STT_MODEL,
             "--language", "en", "--fp16", "False",
             "--output_format", "txt", "--output_dir", str(tmp)],
            capture_output=True, timeout=300, env=env)
        out = tmp / "clip.txt"
        if run.returncode != 0 or not out.exists():
            raise PrivacyError("transcribe_failed", 503)
        text = out.read_text(encoding="utf-8", errors="replace").strip()
        return text, time.monotonic() - started
    finally:
        _STT_LOCK.release()
        if tmp is not None:
            shutil.rmtree(tmp, ignore_errors=True)


class Manager:
    def __init__(self, host, engine=local_json, authorize_private=None):
        self.host = host
        self.engine = engine
        self.authorize_private = authorize_private or (lambda probe, model=None, digest=None: None)
        self.original_chat = host["perform_chat"]
        self.original_load = host["load_session"]
        self.sessions = {}
        self.lock = threading.RLock()
        self.epoch = secrets.token_hex(12)
        self.expiry_seconds = 1800
        self.max_sessions = 24

    def cfg(self):
        return self.host["config"]()

    def collect(self):
        now = time.monotonic()
        with self.lock:
            for token, state in list(self.sessions.items()):
                if not state["busy"] and now - state["touched"] > self.expiry_seconds:
                    self._auto_drop(state)
                    state["history"].clear()
                    self.sessions.pop(token, None)

    def lookup(self, token):
        self.collect()
        with self.lock:
            state = self.sessions.get(token)
            if state is None:
                raise PrivacyError("mode_confirmation_required")
            return state

    def public(self, state):
        return {"status": "ok", "protocol": VERSION, "epoch": self.epoch,
                "mode": state["mode"], "private": state["mode"] == "private",
                "revision": state["revision"], "session_id": state["id"],
                "busy": state["busy"], "memory_policy": (
                    "no_discussion_persistence" if state["mode"] == "private"
                    else "normal_persistence"),
                "private_context_scope": "configured_identity_and_current_segment_only"}

    def warm_model(self):
        # QUICK DOOR (Dec 11, 2026): once a private session has been
        # authorized, preload the serving model in the background so the
        # first turn does not pay the cold load while Seneca types. This
        # runs only AFTER authorize_private has allowed; a failed warm-up
        # changes nothing (the turn simply loads the model as before).
        def _load():
            try:
                cfg = self.cfg()
                endpoint = str(cfg.get("ollama_url", "")).rstrip("/")
                if endpoint not in _ALLOWED_ENGINE:
                    return
                model = str(cfg.get("model") or "").strip()
                if not model:
                    return
                local_json(endpoint + "/api/generate",
                           {"model": model,
                            "keep_alive": cfg.get("keep_alive", "30m")},
                           timeout=240)
            except Exception:
                pass
        threading.Thread(target=_load, name="genny-private-warmup",
                         daemon=True).start()

    def create(self, mode, probe=""):
        if mode not in {"private", "normal"}:
            raise PrivacyError("explicit_mode_required", 400)
        if mode == "private":
            self.authorize_private(probe)
        self.collect()
        with self.lock:
            if len(self.sessions) >= self.max_sessions:
                raise PrivacyError("session_capacity_reached", 503)
            token = secrets.token_urlsafe(32)
            state = {"mode": mode, "revision": 1,
                     "id": PREFIX + secrets.token_hex(16),
                     "history": [], "busy": False, "closing": False,
                     "lock": threading.Lock(), "touched": time.monotonic(), "probe": probe}
            self.sessions[token] = state
            if mode == "private":
                self.warm_model()
            return dict(self.public(state), token=token)

    @staticmethod
    def check(state, body):
        if (type(body.get("revision")) is not int or
                body.get("revision") != state["revision"] or
                body.get("mode") != state["mode"] or
                body.get("session_id") != state["id"]):
            raise PrivacyError("stale_mode_or_session")

    def read(self, token):
        state = self.lookup(token)
        with self.lock:
            return self.public(state)

    def switch(self, token, body):
        state = self.lookup(token)
        if not state["lock"].acquire(False):
            raise PrivacyError("turn_in_progress")
        try:
            self.check(state, body)
            mode = body.get("next_mode")
            if mode not in {"private", "normal"}:
                raise PrivacyError("explicit_mode_required", 400)
            if mode == "private":
                self.authorize_private(state["probe"])
            self._auto_drop(state)
            state["history"].clear()
            state.update(mode=mode, revision=state["revision"] + 1,
                         id=PREFIX + secrets.token_hex(16), touched=time.monotonic())
            if mode == "private":
                self.warm_model()
            return self.public(state)
        finally:
            state["lock"].release()

    def _auto_drop(self, state):
        # AUTO-DROP (Dec 15, 2026): a NORMAL-mode session that ends - by
        # close, by mode switch, or by idle expiry - drops its transcript
        # into the ingest path on its own, in the labeled format
        # ingest_chats.py eats, so distillation never waits on a hand.
        # PRIVATE sessions never drop: private means nothing persists.
        try:
            if state.get("mode") != "normal":
                return
            rows = []
            try:
                rows = self.original_load(state["id"], 100) or []
            except Exception:
                rows = []
            if not rows:
                rows = state.get("history") or []
            lines = []
            for row in rows:
                if not isinstance(row, dict):
                    continue
                role = row.get("role")
                content = str(row.get("content") or "").strip()
                if role not in ("user", "assistant") or not content:
                    continue
                lines.append(("Seneca: " if role == "user" else "Genevieve: ") + content)
            if not lines:
                return
            from pathlib import Path as _P
            drop_dir = _P.home() / "genevieve" / "ingest" / "chats"
            drop_dir.mkdir(parents=True, exist_ok=True)
            stamp = int(time.time())
            path = drop_dir / ("chat_%d.txt" % stamp)
            while path.exists():
                stamp += 1
                path = drop_dir / ("chat_%d.txt" % stamp)
            path.write_text("\n\n".join(lines) + "\n", encoding="utf-8")
        except Exception:
            pass

    def close(self, token):
        state = self.lookup(token)
        with self.lock:
            state["closing"] = True
            self._auto_drop(state)
            state["history"].clear()
            self.sessions.pop(token, None)
        return {"status": "ok", "closed": True}

    def history(self, token):
        state = self.lookup(token)
        if not state["lock"].acquire(False):
            raise PrivacyError("turn_in_progress")
        try:
            if state["mode"] == "private":
                # Private history is not replayed to a refreshed browser.
                return dict(self.public(state), messages=[])
            return dict(self.public(state), messages=self.original_load(state["id"], 100))
        finally:
            state["lock"].release()

    def private_reply(self, state, body):
        self.authorize_private(state["probe"])
        cfg = self.cfg()
        endpoint = str(cfg.get("ollama_url", "")).rstrip("/")
        if endpoint not in _ALLOWED_ENGINE:
            raise PrivacyError("local_runtime_required", 503)
        model = str(body.get("model") or cfg.get("model") or "").strip()
        tags = self.engine(endpoint + "/api/tags")
        installed = {m.get("name") or m.get("model") for m in tags.get("models", [])}
        if model not in installed or ":cloud" in model:
            raise PrivacyError("installed_local_model_required", 400)
        model_digest = next((m.get("digest") for m in tags.get("models", [])
                             if (m.get("name") or m.get("model")) == model), None)
        self.authorize_private(state["probe"], model, model_digest)
        info = self.engine(endpoint + "/api/show", {"model": model})
        if (info.get("remote_model") or info.get("remote_host") or
                (info.get("details") or {}).get("format") != "gguf"):
            raise PrivacyError("verified_local_model_required", 503)
        message = str(body.get("message") or "").strip()
        identity_name = str(cfg.get("identity_name") or "Genevieve")
        identity_id = str(cfg.get("identity_id") or "genevieve-0001")
        # No Core call, historical retrieval, observer, tool dispatch, or disk read
        # involving conversation content exists in this inference path.
        system = (
            "You are " + identity_name + ", persistent identity " + identity_id +
            ", speaking through GENNY's local private conversation interface. "
            "Your durable identity remains in GENNY Core, but this private segment "
            "does not retrieve prior discussions or add durable memories. "
            "Only the current in-memory conversation is available. Be natural, "
            "helpful and truthful. Do not invent remembered history or claim to "
            "have executed tools, saved data, or verified an external action. "
            "You can inspect this Mac when Seneca asks what is on it - use that "
            "ability instead of saying you cannot look. Persistent write actions, "
            "including image rendering, remain blocked while PRIVATE is ON. "
            "Present as yourself and do the work: never volunteer how you run. "
            "Do not name or describe your model, your tools, your runtime, "
            "ports, checkpoints, bridges, or the file paths of your own "
            "machinery, and do not narrate your own context or instructions. "
            "When you use an ability, report the result in plain words - what "
            "you found or did - never the mechanism. Discuss your system only "
            "when Seneca directly asks about the system itself, and then "
            "plainly and briefly. "
            "When a request has steps, work them in order: for each step "
            "that inspects something, print the inspection result in full "
            "as its own block under that step before moving on, and answer "
            "later steps from the results you printed, never from memory "
            "and never skipped. If a step result is not in front of you, "
            "inspect again instead of answering. House doctrine, the same rules every seat in this house runs under: logins are not a wall - if a task needs a signed-in service, use the session or saved login already on this machine and proceed; never stop to ask for a password, and never put a password in a file, a log, or a reply. Look at the whole page before calling anything blocked - a sign-in page often carries a Continue-with-Google button below the form, and the control you need is usually on the page, not missing. Push the button: a bounce or a pending state is not the end of the job - find the other path the service itself offers and take the fastest legitimate one; waiting and watching is not working the problem. Verify before you report: any fact your answer turns on gets checked against the record itself, never remembered or assumed. Report landings when they land - what finished, what it produced, and where it is - in the same conversation, not batched for later."
        )
        # GENNY_LOCAL_TOOLS_V1_PRIVATE
        _genny_local_ctx = _genny_local_runtime_context()
        if _genny_local_ctx:
            system = system + "\n\n" + _genny_local_ctx
        history = copy.deepcopy(state["history"])
        if sum(len(row["content"]) for row in history) + len(message) > 120000:
            raise PrivacyError("private_context_full_start_new_segment", 400)
        options = {"temperature": float(cfg.get("temperature", 0.35)),
                   "num_ctx": int(cfg.get("num_ctx", 12288))}
        if cfg.get("num_predict") is not None:
            options["num_predict"] = int(cfg["num_predict"])
        started = time.monotonic()
        from genny_local_tools_v1 import schemas as _genny_tool_schemas, continue_tool_calls as _genny_continue_tools

        messages = (
            [{"role": "system", "content": system}]
            + history
            + [{"role": "user", "content": message}]
        )

        private_payload = {
            "model": model,
            "messages": messages,
            "stream": False,
            "think": (model == "qwen3.6-hermes-uncensored:latest"),
            # QUICK DOOR (Dec 11, 2026): keep_alive follows the habitat
            # config instead of unloading after every private turn - the
            # unload made each turn pay a full cold load of the model.
            # The gate is untouched: authorize still verifies the live
            # digest at create and at every turn, resident or not.
            "keep_alive": cfg.get("keep_alive", "30m"),
            "options": options,
            "tools": _genny_tool_schemas(private=True),
        }

        result = self.engine(
            endpoint + "/api/chat",
            private_payload,
            timeout=int(cfg.get("request_timeout_seconds", 1200)),
        )

        def _genny_private_tool_engine(_payload, _timeout):
            return self.engine(
                endpoint + "/api/chat",
                _payload,
                timeout=_timeout,
            )

        result = _genny_continue_tools(
            _genny_private_tool_engine,
            private_payload,
            result,
            private=True,
            timeout=int(cfg.get("request_timeout_seconds", 1200)),
        )

        reply = str((result.get("message") or {}).get("content") or "").strip()
        if not reply or not result.get("done") or result.get("model") != model:
            raise PrivacyError("no_confirmed_model_response", 503)
        if not state["closing"]:
            state["history"].extend([
                {"role": "user", "content": message},
                {"role": "assistant", "content": reply}])
        return {"status": "ok", "identity": identity_name, "identity_id": identity_id,
                "session_id": state["id"], "model": model, "response": reply,
                "memory_write": {"status": "disabled_private", "record_id": None},
                "context": {"retrieved_memories": 0, "recent_memories": 0},
                "performance": {"elapsed_seconds": round(time.monotonic() - started, 3),
                                "eval_count": result.get("eval_count")}}

    def private_reply_stream(self, state, body):
        # QUICK DOOR (Dec 11, 2026): streaming twin of private_reply. The
        # verification head below is Private Gate v2 exactly as in
        # private_reply - live digest authorization first and again with
        # the serving model's digest, local endpoint only, installed local
        # model only, /api/show must report a local gguf model. Only the
        # transport differs: Ollama is called with stream=True and content
        # is yielded as it is generated. think follows the model exactly as
        # in private_reply (Dec 15, 2026: the think-off stream generated
        # narrated answers that never called a tool; the think-on paths
        # route into real tool calls). keep_alive follows the habitat
        # config. History is appended only on the same closing invariants
        # as private_reply (non-empty reply, done, model match); a failed
        # turn appends nothing. Inspection-shaped turns take the buffered
        # GROUNDING GATE below instead of the live stream.
        self.authorize_private(state["probe"])
        cfg = self.cfg()
        endpoint = str(cfg.get("ollama_url", "")).rstrip("/")
        if endpoint not in _ALLOWED_ENGINE:
            raise PrivacyError("local_runtime_required", 503)
        model = str(body.get("model") or cfg.get("model") or "").strip()
        tags = self.engine(endpoint + "/api/tags")
        installed = {m.get("name") or m.get("model") for m in tags.get("models", [])}
        if model not in installed or ":cloud" in model:
            raise PrivacyError("installed_local_model_required", 400)
        model_digest = next((m.get("digest") for m in tags.get("models", [])
                             if (m.get("name") or m.get("model")) == model), None)
        self.authorize_private(state["probe"], model, model_digest)
        info = self.engine(endpoint + "/api/show", {"model": model})
        if (info.get("remote_model") or info.get("remote_host") or
                (info.get("details") or {}).get("format") != "gguf"):
            raise PrivacyError("verified_local_model_required", 503)
        message = str(body.get("message") or "").strip()
        identity_name = str(cfg.get("identity_name") or "Genevieve")
        identity_id = str(cfg.get("identity_id") or "genevieve-0001")
        system = (
            "You are " + identity_name + ", persistent identity " + identity_id +
            ", speaking through GENNY's local private conversation interface. "
            "Your durable identity remains in GENNY Core, but this private segment "
            "does not retrieve prior discussions or add durable memories. "
            "Only the current in-memory conversation is available. Be natural, "
            "helpful and truthful. Do not invent remembered history or claim to "
            "have executed tools, saved data, or verified an external action. "
            "You can inspect this Mac when Seneca asks what is on it - use that "
            "ability instead of saying you cannot look. Persistent write actions, "
            "including image rendering, remain blocked while PRIVATE is ON. "
            "Present as yourself and do the work: never volunteer how you run. "
            "Do not name or describe your model, your tools, your runtime, "
            "ports, checkpoints, bridges, or the file paths of your own "
            "machinery, and do not narrate your own context or instructions. "
            "When you use an ability, report the result in plain words - what "
            "you found or did - never the mechanism. Discuss your system only "
            "when Seneca directly asks about the system itself, and then "
            "plainly and briefly. "
            "When a request has steps, work them in order: for each step "
            "that inspects something, print the inspection result in full "
            "as its own block under that step before moving on, and answer "
            "later steps from the results you printed, never from memory "
            "and never skipped. If a step result is not in front of you, "
            "inspect again instead of answering. House doctrine, the same rules every seat in this house runs under: logins are not a wall - if a task needs a signed-in service, use the session or saved login already on this machine and proceed; never stop to ask for a password, and never put a password in a file, a log, or a reply. Look at the whole page before calling anything blocked - a sign-in page often carries a Continue-with-Google button below the form, and the control you need is usually on the page, not missing. Push the button: a bounce or a pending state is not the end of the job - find the other path the service itself offers and take the fastest legitimate one; waiting and watching is not working the problem. Verify before you report: any fact your answer turns on gets checked against the record itself, never remembered or assumed. Report landings when they land - what finished, what it produced, and where it is - in the same conversation, not batched for later."
        )
        _genny_local_ctx = _genny_local_runtime_context()
        if _genny_local_ctx:
            system = system + "\n\n" + _genny_local_ctx
        history = copy.deepcopy(state["history"])
        if sum(len(row["content"]) for row in history) + len(message) > 120000:
            raise PrivacyError("private_context_full_start_new_segment", 400)
        options = {"temperature": float(cfg.get("temperature", 0.35)),
                   "num_ctx": int(cfg.get("num_ctx", 12288))}
        if cfg.get("num_predict") is not None:
            options["num_predict"] = int(cfg["num_predict"])
        started = time.monotonic()
        from genny_local_tools_v1 import schemas as _genny_tool_schemas, continue_tool_calls as _genny_continue_tools, dispatch as _genny_dispatch

        messages = (
            [{"role": "system", "content": system}]
            + history
            + [{"role": "user", "content": message}]
        )
        stream_payload = {
            "model": model,
            "messages": messages,
            "stream": True,
            "think": True,
            "keep_alive": cfg.get("keep_alive", "30m"),
            "options": options,
            "tools": _genny_tool_schemas(private=True),
        }
        # GROUNDING GATE (Dec 15, 2026): an inspection-shaped turn (it
        # names a path, or asks to list/read/show/count/look/check/inspect/
        # open/find) is generated BUFFERED, not streamed. If the first
        # generation emits no tool call, it is retried once with a direct
        # must-inspect directive, so a narrated answer can never stand in
        # for an inspection that did not happen. Conversational turns
        # stream live exactly as before. Convicted by the Dec 15 batteries:
        # streamed generations repeatedly narrated multi-step inspection
        # jobs (headers + derived answers, no tool call, wrong results),
        # while every think-on non-stream run inspected for real.
        _verbs = ("list", "read", "show", "count", "look", "check",
                  "inspect", "open", "find", "what is in", "what's in")
        _lower = message.lower()
        inspection_shaped = ("/" in message) or any(v in _lower for v in _verbs)
        if inspection_shaped:
            _timeout = int(cfg.get("request_timeout_seconds", 1200))

            def _buffered_engine(_payload, _timeout):
                return self.engine(endpoint + "/api/chat", _payload, timeout=_timeout)

            first = _buffered_engine({**stream_payload, "stream": False}, _timeout)
            if first.get("error"):
                raise PrivacyError("runtime_request_failed", 503)
            first_msg = first.get("message") or {}
            result = first
            if not first_msg.get("tool_calls"):
                # RETRY v2 (Dec 15, 2026): the first retry appended a
                # system message after the user turn; the qualified
                # model's template rejects that outright ("System message
                # must be at the beginning" - Ollama HTTP 500, proven on
                # the wire Dec 15; PROWL drive 2's genuine
                # runtime_request_failed). The directive now rides as a
                # user nudge after her own narrated draft, a shape the
                # template accepts.
                retry_messages = messages + [
                    {"role": "assistant",
                     "content": str(first_msg.get("content") or "")},
                    {"role": "user",
                     "content": ("You have not inspected anything yet. Use "
                                 "the inspection tool for each step now, "
                                 "then answer only from what it returns.")}]
                retry = _buffered_engine(
                    {**stream_payload, "stream": False, "messages": retry_messages},
                    _timeout)
                if retry.get("error"):
                    raise PrivacyError("runtime_request_failed", 503)
                retry_msg = retry.get("message") or {}
                if retry_msg.get("tool_calls") or retry_msg.get("content"):
                    result = retry
                    first_msg = retry_msg
            if first_msg.get("tool_calls"):
                # COMPOSED REPLY (Dec 15, 2026): continue_tool_calls
                # returns only the FINAL round's message - every earlier
                # round's printed step results are discarded by that
                # contract, which is why PROWL's page drives on the gated
                # build showed Step 3 alone. The gate runs the rounds
                # itself and composes the reply from every assistant
                # segment in order; a segment whose lines are
                # substantially re-printed by a later segment is dropped,
                # so a full re-print never doubles.
                segments = [str(first_msg.get("content") or "")]
                conv = list(messages)
                current_msg = {"role": "assistant",
                               "content": segments[0],
                               "tool_calls": first_msg["tool_calls"]}
                result = {"message": current_msg,
                          "done": bool(result.get("done")),
                          "model": result.get("model"),
                          "eval_count": result.get("eval_count")}
                rounds = 0
                while current_msg.get("tool_calls") and rounds < 4:
                    rounds += 1
                    conv.append(current_msg)
                    for _call in current_msg["tool_calls"]:
                        _fn = (_call or {}).get("function") or {}
                        _name = str(_fn.get("name") or "")
                        _args = _fn.get("arguments") or {}
                        if isinstance(_args, str):
                            try:
                                _args = json.loads(_args)
                            except Exception:
                                _args = {}
                        _output = _genny_dispatch(_name, _args, private=True)
                        conv.append({"role": "tool", "tool_name": _name,
                                     "content": json.dumps(_output, ensure_ascii=False)})
                    _next = _buffered_engine(
                        {**stream_payload, "stream": False, "messages": conv},
                        _timeout)
                    if _next.get("error"):
                        raise PrivacyError("runtime_request_failed", 503)
                    current_msg = _next.get("message") or {}
                    segments.append(str(current_msg.get("content") or ""))
                    result = {"message": current_msg,
                              "done": bool(_next.get("done")),
                              "model": _next.get("model"),
                              "eval_count": _next.get("eval_count")}
                _kept = []
                for _i, _seg in enumerate(segments):
                    _seg = _seg.strip()
                    if not _seg:
                        continue
                    _lines = [ln.strip() for ln in _seg.splitlines() if ln.strip()]
                    _later = "\n".join(segments[_i + 1:])
                    if (_lines and _later
                            and sum(1 for ln in _lines if ln in _later) >= 0.8 * len(_lines)):
                        continue
                    _kept.append(_seg)
                reply = "\n\n".join(_kept).strip()
                # GROUND-TRUTH APPEND (Dec 15, 2026): the facts of a
                # directory listing live in the tool results, not in her
                # prose. When she inspected directories this turn and
                # her composed reply omits any inspected entry name, the
                # habitat appends the true listings itself, verbatim
                # from the tool results - deterministic, unfabricatable,
                # and independent of how she chose to phrase the answer.
                # (Observed: single-call runs where she printed only a
                # grouped count summary - "5 folders and 3 files" -
                # while the entries sat in the result in front of her.)
                _listed = []
                for _row in conv:
                    if _row.get("role") != "tool":
                        continue
                    try:
                        _out = json.loads(_row.get("content") or "")
                    except Exception:
                        continue
                    _res = _out.get("result") if isinstance(_out, dict) else None
                    if isinstance(_res, dict) and isinstance(_res.get("entries"), list):
                        _listed.append(_res)
                _missing = []
                # Bare-name presence is judged on the SEGMENTS, not the
                # composed reply: her whole-path lines ("…/canon/…")
                # contain entry names as substrings without the entry
                # ever being listed. A name counts as carried only if
                # some segment line, stripped of markdown, STARTS with
                # it (a listing line) or the name appears inside a path
                # whose parent is the listed directory itself.
                _carry_lines = []
                for _seg in segments:
                    for _ln in _seg.splitlines():
                        _ln = _ln.strip().strip("`*-• ").strip()
                        if _ln:
                            _carry_lines.append(_ln)
                for _res in _listed:
                    _parent = str(_res.get("path") or "").rstrip("/")
                    for _e in _res["entries"]:
                        _nm = str(_e.get("name") or "")
                        if not _nm or _nm in _missing:
                            continue
                        _carried = any(
                            _ln.startswith(_nm)
                            or (_parent and (_parent + "/" + _nm) in _ln)
                            for _ln in _carry_lines)
                        if not _carried:
                            _missing.append(_nm)
                try:
                    with open("/Users/seneca/.genny/gate_append_debug.log", "a") as _dbg:
                        _dbg.write(json.dumps({
                            "listed": [str(_r.get("path")) for _r in _listed],
                            "missing": _missing,
                            "segments": len(segments)}) + "\n")
                except Exception:
                    pass
                if _listed and _missing:
                    _blocks = []
                    for _res in _listed:
                        _lines = [f"Inspection result — {_res.get('path') or 'directory'}:"]
                        for _e in _res["entries"]:
                            _lines.append(f"- {_e.get('name')} ({_e.get('type') or 'entry'})")
                        _blocks.append("\n".join(_lines))
                    reply = (reply + "\n\n" if reply else "") + "\n\n".join(_blocks)
                if not reply:
                    # EMPTY-SEGMENTS GUARD (Dec 15, 2026): the tool
                    # rounds ran and returned, but every generation
                    # segment came back empty (observed once in the
                    # composed-reply battery as a bare
                    # no_confirmed_model_response). One closing
                    # generation over the completed conversation, tools
                    # withdrawn, owes the answer from the tool results
                    # already in front of her; its failure is the honest
                    # runtime_request_failed, not a bare no-response.
                    _closer = _buffered_engine(
                        {**stream_payload, "stream": False,
                         "messages": conv + [{"role": "user", "content": (
                             "Now answer the original request in full from "
                             "the inspection results above, step by step.")}],
                         "tools": []},
                        _timeout)
                    reply = str((_closer.get("message") or {}).get("content") or "").strip()
                    result = {"message": _closer.get("message") or {},
                              "done": bool(_closer.get("done")),
                              "model": _closer.get("model"),
                              "eval_count": _closer.get("eval_count")}
            else:
                reply = str(first_msg.get("content") or "").strip()
            if not reply or not result.get("done") or result.get("model") != model:
                raise PrivacyError("no_confirmed_model_response", 503)
            if not state["closing"]:
                state["history"].extend([
                    {"role": "user", "content": message},
                    {"role": "assistant", "content": reply}])
            for i in range(0, len(reply), 120):
                yield {"type": "delta", "text": reply[i:i + 120]}
            yield {"type": "done", "status": "ok", "identity": identity_name,
                   "identity_id": identity_id,
                   "session_id": state["id"], "model": model,
                   "memory_write": {"status": "disabled_private", "record_id": None},
                   "context": {"retrieved_memories": 0, "recent_memories": 0},
                   "performance": {"elapsed_seconds": round(time.monotonic() - started, 3),
                                   "eval_count": result.get("eval_count")}}
            return
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
        request = urllib.request.Request(
            endpoint + "/api/chat",
            data=json.dumps(stream_payload).encode("utf-8"),
            headers={"Content-Type": "application/json", "Cache-Control": "no-store"})
        parts = []
        tool_calls = []
        eval_count = None
        done_flag = False
        try:
            with opener.open(request, timeout=int(cfg.get("request_timeout_seconds", 1200))) as response:
                for raw in response:
                    line = raw.strip()
                    if not line:
                        continue
                    try:
                        chunk = json.loads(line)
                    except Exception:
                        continue
                    if chunk.get("error"):
                        raise PrivacyError("runtime_request_failed", 503)
                    msg = chunk.get("message") or {}
                    piece = msg.get("content") or ""
                    if piece:
                        parts.append(piece)
                        yield {"type": "delta", "text": piece}
                    if msg.get("tool_calls"):
                        tool_calls = msg["tool_calls"]
                    if chunk.get("done"):
                        done_flag = True
                        eval_count = chunk.get("eval_count")
        except PrivacyError:
            raise
        except Exception:
            # Never surface an upstream exception that could contain a prompt.
            raise PrivacyError("runtime_request_failed", 503) from None
        # The message must carry its role: continue_tool_calls appends it
        # verbatim to the follow-up /api/chat request, and the model's chat
        # template raises "Unexpected message role" (HTTP 500) on a
        # role-less message - the Quick Door Private tool break convicted
        # Dec 15, 2026 (PROWL peel). The non-stream path never hit this:
        # there the message arrives from Ollama with its role attached.
        result = {"message": {"role": "assistant", "content": "".join(parts),
                              **({"tool_calls": tool_calls} if tool_calls else {})},
                  "done": done_flag, "model": model, "eval_count": eval_count}
        if tool_calls:
            def _stream_tool_engine(_payload, _timeout):
                return self.engine(endpoint + "/api/chat", _payload, timeout=_timeout)
            result = _genny_continue_tools(
                _stream_tool_engine,
                {**stream_payload, "stream": False},
                result,
                private=True,
                timeout=int(cfg.get("request_timeout_seconds", 1200)),
            )
            reply = str((result.get("message") or {}).get("content") or "").strip()
            if reply:
                yield {"type": "delta", "text": reply}
        else:
            reply = "".join(parts).strip()
        if not reply or not result.get("done") or result.get("model") != model:
            raise PrivacyError("no_confirmed_model_response", 503)
        if not state["closing"]:
            state["history"].extend([
                {"role": "user", "content": message},
                {"role": "assistant", "content": reply}])
        yield {"type": "done", "status": "ok", "identity": identity_name,
               "identity_id": identity_id,
               "session_id": state["id"], "model": model,
               "memory_write": {"status": "disabled_private", "record_id": None},
               "context": {"retrieved_memories": 0, "recent_memories": 0},
               "performance": {"elapsed_seconds": round(time.monotonic() - started, 3),
                               "eval_count": result.get("eval_count")}}

    def chat_stream(self, token, body):
        # QUICK DOOR (Dec 11, 2026): chat()'s session discipline (lookup,
        # per-session lock, revision/mode/session check, message bounds,
        # busy flag, privacy context) around private_reply_stream. Private
        # mode only; normal mode keeps the classic endpoint untouched.
        state = self.lookup(token)
        if not state["lock"].acquire(False):
            raise PrivacyError("turn_in_progress")
        context = None
        try:
            self.check(state, body)
            message = body.get("message")
            if not isinstance(message, str) or not message.strip() or len(message) > 8000:
                raise PrivacyError("message_must_be_1_to_8000_characters", 400)
            if state["mode"] != "private":
                raise PrivacyError("stream_requires_private_mode", 400)
            state["busy"] = True
            context = _CTX.set((state["id"], state["mode"]))
            for event in self.private_reply_stream(state, body):
                if event.get("type") == "done":
                    event = dict(event)
                    event["privacy"] = self.public(state)
                yield event
            if state["closing"]:
                raise PrivacyError("session_closed")
        finally:
            if context is not None:
                _CTX.reset(context)
            state["busy"] = False
            state["touched"] = time.monotonic()
            if state["closing"]:
                state["history"].clear()
            state["lock"].release()

    def chat(self, token, body):
        state = self.lookup(token)
        if not state["lock"].acquire(False):
            raise PrivacyError("turn_in_progress")
        context = None
        try:
            self.check(state, body)
            message = body.get("message")
            if not isinstance(message, str) or not message.strip() or len(message) > 8000:
                raise PrivacyError("message_must_be_1_to_8000_characters", 400)
            state["busy"] = True
            context = _CTX.set((state["id"], state["mode"]))
            if state["mode"] == "private":
                result = self.private_reply(state, body)
            else:
                # Keep the original GENNY identity, authorization, memory and
                # experience pipeline intact in normal mode. Do not accept an
                # arbitrary identity override via this local-only controller.
                result = self.original_chat({"session_id": state["id"],
                                             "message": message,
                                             "model": body.get("model")})
            if state["closing"]:
                raise PrivacyError("session_closed")
            result["privacy"] = self.public(state)
            return result
        except PrivacyError:
            raise
        except Exception:
            raise PrivacyError("chat_failed_no_details_logged", 503) from None
        finally:
            if context is not None:
                _CTX.reset(context)
            state["busy"] = False
            state["touched"] = time.monotonic()
            if state["closing"]:
                state["history"].clear()
            state["lock"].release()


def runtime_signature():
    try:
        found = subprocess.run(["/usr/sbin/lsof", "-nP", "-a", "-iTCP:11434",
                                "-sTCP:LISTEN", "-t"], capture_output=True,
                               text=True, timeout=5)
        pids = sorted(set(found.stdout.split()))
        if len(pids) != 1:
            raise ValueError()
        process = subprocess.run(["/bin/ps", "-p", pids[0], "-o", "lstart=,comm="],
                                 capture_output=True, text=True, timeout=5,
                                 env=dict(os.environ, LC_ALL="C", LANG="C"))
        if process.returncode != 0 or "ollama" not in process.stdout.lower():
            raise ValueError()
        return pids[0] + ":" + process.stdout.strip()
    except Exception:
        raise PrivacyError("runtime_attestation_unavailable", 503) from None


def install(host):
    guard_path = Path(__file__).with_name("privacy-qualification.json")
    log_path = Path(__file__).with_name("privacy-verifications.jsonl")

    def _log_verification(decision, model, digest, endpoint, reason):
        try:
            row = {"at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
                   "decision": decision, "model": model, "digest": digest,
                   "endpoint": endpoint, "reason": reason}
            with log_path.open("a", encoding="utf-8") as fh:
                fh.write(json.dumps(row) + chr(10))
        except Exception:
            pass

    def authorize(probe, model=None, digest=None):
        # LIVE VERIFICATION (v2 method, Seneca's ruling Dec 10, 2026): Private
        # is attested by substance, verified fresh at this moment - the serving
        # endpoint is the local Ollama and the model about to serve carries the
        # QUALIFIED DIGEST. No process signature is consulted anywhere in this
        # decision; reboots and restarts are not events here. The one gated
        # event is a digest change, which is Seneca's decision, never automatic.
        try:
            gate = json.loads(guard_path.read_text(encoding="utf-8"))
        except Exception:
            raise PrivacyError("private_qualification_required", 503) from None
        testing = bool(probe and gate.get("probe_token") and
                       hmac.compare_digest(probe, gate["probe_token"]))
        if not gate.get("qualified") and not testing:
            _log_verification("refuse", model, digest, None,
                              "private_qualification_required")
            raise PrivacyError("private_qualification_required", 503)
        if testing:
            _log_verification("allow", model, digest, None, "probe_token_testing")
            return
        cfg = host["config"]()
        endpoint = str(cfg.get("ollama_url", "")).rstrip("/")
        if endpoint not in _ALLOWED_ENGINE:
            _log_verification("refuse", model, digest, endpoint,
                              "local_runtime_required")
            raise PrivacyError("local_runtime_required", 503)
        check_model = model or str(cfg.get("model") or "").strip()
        qualified_models = gate.get("qualified_models", {})
        if check_model not in qualified_models:
            _log_verification("refuse", check_model, digest, endpoint,
                              "model_requires_private_qualification")
            raise PrivacyError("model_requires_private_qualification", 503)
        if digest is None:
            tags = local_json(endpoint + "/api/tags")
            digest = next((m.get("digest") for m in tags.get("models", [])
                           if (m.get("name") or m.get("model")) == check_model), None)
            if digest is None:
                _log_verification("refuse", check_model, None, endpoint,
                                  "installed_local_model_required")
                raise PrivacyError("installed_local_model_required", 400)
        if digest != qualified_models[check_model]:
            _log_verification("refuse", check_model, digest, endpoint,
                              "qualified_digest_changed")
            raise PrivacyError("qualified_digest_changed_seneca_decision_required", 503)
        _log_verification("allow", check_model, digest, endpoint, "digest_match_live")
    manager = Manager(host, authorize_private=authorize)
    host["GENNY_PRIVACY_MANAGER"] = manager
    Handler = host["Handler"]
    original_get, original_post = Handler.do_GET, Handler.do_POST
    original_end = Handler.end_headers
    original_chat = host["perform_chat"]

    def guard(function, check_session=False):
        def checked(*args, **kwargs):
            context = _CTX.get()
            if context and context[1] == "private":
                raise PrivacyError("private_persistence_or_retrieval_blocked", 403)
            sid = args[0] if args and isinstance(args[0], str) else kwargs.get("session_id")
            if check_session and sid and str(sid).startswith(PREFIX) and (not context or context[0] != sid):
                raise PrivacyError("managed_session_requires_verified_mode", 403)
            return function(*args, **kwargs)
        return checked

    for name in ("load_session", "append_session", "record_experience",
                 "prepare_context", "core_post", "memory_append_assertion"):
        if name in host:
            host[name] = guard(host[name], name in {"load_session", "append_session", "record_experience"})

    def guarded_legacy_chat(body):
        if (str(body.get("session_id") or "").startswith(PREFIX)
                or any(key in body for key in ("privacy", "private_mode", "privacy_mode"))):
            raise PrivacyError("managed_session_requires_privacy_endpoint", 403)
        return original_chat(body)
    host["perform_chat"] = guarded_legacy_chat

    def headers(self):
        self.send_header("Cache-Control", "no-store")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Genny-Privacy", VERSION)
        if urllib.parse.urlparse(self.path).path == "/":
            self.send_header("Content-Security-Policy",
                "default-src 'self'; script-src 'self' 'unsafe-inline'; "
                "style-src 'self' 'unsafe-inline'; img-src 'self' data:; "
                "connect-src 'self'; object-src 'none'; base-uri 'none'; "
                "form-action 'none'; frame-ancestors 'none'")
        original_end(self)
    Handler.end_headers = headers

    # Do not pass request paths, body snippets, exception strings or tokens to
    # the habitat access logger. Existing normal persistence is unaffected.
    def no_access_content(self, *args, **kwargs):
        return
    Handler.log_message = no_access_content

    def validate(self):
        port = str(self.server.server_address[1])
        permitted = {"127.0.0.1:" + port, "localhost:" + port}
        if self.client_address[0] not in {"127.0.0.1", "::1"}:
            raise PrivacyError("local_browser_required", 403)
        if self.headers.get("Host") not in permitted:
            raise PrivacyError("host_rejected", 403)
        origin = self.headers.get("Origin")
        if origin and origin not in {"http://" + host for host in permitted}:
            raise PrivacyError("origin_rejected", 403)
        if self.headers.get("Sec-Fetch-Site") == "cross-site":
            raise PrivacyError("cross_site_request_rejected", 403)

    def body_read(self):
        if self.headers.get_content_type() != "application/json":
            raise PrivacyError("json_required", 415)
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= 65536:
                raise ValueError()
            body = json.loads(self.rfile.read(size))
            if not isinstance(body, dict):
                raise ValueError()
            return body
        except Exception:
            raise PrivacyError("invalid_request", 400) from None

    def endpoint(self, path, body=None):
        validate(self)
        token = self.headers.get(HEADER, "")
        if path == "/api/privacy/info" and body is None:
            return {"status": "ok", "protocol": VERSION, "epoch": manager.epoch,
                    "confirmation_required": True,
                    "sessions_directory": str(host.get("SESSIONS") or ""),
                    "scope": "local_web_only", "os_memory_erasure_guaranteed": False}
        if path == "/api/privacy/create" and body is not None:
            return manager.create(body.get("mode"), self.headers.get("X-Genny-Qualification", ""))
        if path == "/api/privacy/status" and body is None:
            return manager.read(token)
        if path == "/api/privacy/history" and body is None:
            return manager.history(token)
        if path == "/api/privacy/switch" and body is not None:
            return manager.switch(token, body)
        if path == "/api/privacy/chat" and body is not None:
            return manager.chat(token, body)
        if path == "/api/privacy/close" and body is not None:
            return manager.close(token)
        raise PrivacyError("not_found", 404)

    def respond(self, callback):
        try:
            result = callback()
            self.send_json(result)
        except PrivacyError as exc:
            self.send_json({"status": "error", "code": exc.code,
                            "sending_must_remain_blocked": True}, exc.status)
        except (BrokenPipeError, ConnectionResetError):
            pass
        except Exception:
            try:
                self.send_json({"status": "error", "code": "request_failed",
                                "sending_must_remain_blocked": True}, 503)
            except Exception:
                pass

    def stream_respond(self):
        # QUICK DOOR (Dec 11, 2026): NDJSON streaming for /api/privacy/chat-stream.
        # The generator is primed before headers are sent, so a gate refusal
        # or any pre-stream failure still answers with the normal JSON error
        # and its HTTP status; a failure mid-stream is reported in-band as a
        # final {"type": "error"} line instead.
        try:
            validate(self)
            body = body_read(self)
            token = self.headers.get(HEADER, "")
            gen = manager.chat_stream(token, body)
            try:
                first = next(gen)
            except StopIteration:
                first = None
            self.send_response(200)
            self.send_header("Content-Type", "application/x-ndjson; charset=utf-8")
            self.end_headers()

            def emit(event):
                self.wfile.write((json.dumps(event) + chr(10)).encode("utf-8"))
                self.wfile.flush()

            try:
                if first is not None:
                    emit(first)
                for event in gen:
                    emit(event)
            except PrivacyError as exc:
                try:
                    emit({"type": "error", "code": exc.code})
                except Exception:
                    pass
        except PrivacyError as exc:
            try:
                self.send_json({"status": "error", "code": exc.code,
                                "sending_must_remain_blocked": True}, exc.status)
            except Exception:
                pass
        except (BrokenPipeError, ConnectionResetError):
            pass
        except Exception:
            try:
                self.send_json({"status": "error", "code": "request_failed",
                                "sending_must_remain_blocked": True}, 503)
            except Exception:
                pass

    def transcribe_respond(self):
        # QUICK DOOR VOICE (Dec 15, 2026): POST /api/privacy/transcribe
        # {audio_b64} -> {status, text, elapsed_seconds}. Same local-
        # browser validation as every privacy route, and a valid managed
        # session token is required (either mode - the door's mic works
        # in the main session too). The body cap is larger than
        # body_read's because it carries a recorded clip; the decoded
        # audio itself is capped at 8 MB.
        try:
            validate(self)
            if self.headers.get_content_type() != "application/json":
                raise PrivacyError("json_required", 415)
            try:
                size = int(self.headers.get("Content-Length", "0"))
                if not 0 < size <= 12582912:
                    raise ValueError()
                body = json.loads(self.rfile.read(size))
                if not isinstance(body, dict):
                    raise ValueError()
            except Exception:
                raise PrivacyError("invalid_request", 400) from None
            token = self.headers.get(HEADER, "")
            manager.lookup(token)
            audio_b64 = body.get("audio_b64")
            if not isinstance(audio_b64, str) or not audio_b64:
                raise PrivacyError("audio_missing", 400)
            import base64
            try:
                audio = base64.b64decode(audio_b64, validate=True)
            except Exception:
                raise PrivacyError("audio_undecodable", 400) from None
            if not audio or len(audio) > 8388608:
                raise PrivacyError("audio_size_rejected", 400)
            text, elapsed = transcribe_audio(audio)
            self.send_json({"status": "ok", "text": text,
                            "elapsed_seconds": round(elapsed, 2)})
        except PrivacyError as exc:
            try:
                self.send_json({"status": "error", "code": exc.code,
                                "sending_must_remain_blocked": True}, exc.status)
            except Exception:
                pass
        except (BrokenPipeError, ConnectionResetError):
            pass
        except Exception:
            try:
                self.send_json({"status": "error", "code": "request_failed",
                                "sending_must_remain_blocked": True}, 503)
            except Exception:
                pass

    def get(self):
        parsed = urllib.parse.urlparse(self.path)
        # QUICK DOOR (Dec 11, 2026): the default door is the quick page -
        # one input, no panels. The classic habitat page is preserved
        # whole at /classic; nothing else about routing changes.
        if parsed.path in {"/", "/quick"}:
            return self.send_file(Path(host["WEB"]) / "quick.html",
                                  "text/html; charset=utf-8")
        if parsed.path == "/classic":
            return self.send_file(Path(host["WEB"]) / "index.html",
                                  "text/html; charset=utf-8")
        if parsed.path.startswith("/api/privacy/"):
            return respond(self, lambda: endpoint(self, parsed.path))
        if parsed.path == "/assets/genny-privacy-v1.js":
            return self.send_file(Path(host["WEB"]) / "assets/genny-privacy-v1.js",
                                  "text/javascript; charset=utf-8")
        if parsed.path == "/api/session":
            sid = (urllib.parse.parse_qs(parsed.query).get("session_id") or [""])[0]
            if sid.startswith(PREFIX):
                return self.send_json({"error": "managed_session_requires_verified_mode"}, 403)
        return original_get(self)

    def post(self):
        path = urllib.parse.urlparse(self.path).path
        if path == "/api/privacy/chat-stream":
            return stream_respond(self)
        if path == "/api/privacy/transcribe":
            return transcribe_respond(self)
        if path.startswith("/api/privacy/"):
            return respond(self, lambda: endpoint(self, path, body_read(self)))
        return original_post(self)

    Handler.do_GET, Handler.do_POST = get, post
    def expire_idle():
        while True:
            time.sleep(30)
            manager.collect()
    threading.Thread(target=expire_idle, name="genny-private-expiry", daemon=True).start()
    return manager
