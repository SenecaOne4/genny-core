#!/usr/bin/env python3

import hashlib
import json
import platform
import re
import threading
import uuid
from collections import Counter
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

import reference_memory_shadow

HOME = Path.home()
ROOT = HOME / ".genny"
CORE_DIR = ROOT / "genny-core"
IDENTITY_DIR = ROOT / "identities" / "genevieve"

GENESIS = IDENTITY_DIR / "genesis.json"
LEDGER = IDENTITY_DIR / "ledger.jsonl"
HISTORICAL_LEDGER = HOME / "genevieve" / "ingest" / "chats" / "ledger.jsonl"
SPINE = IDENTITY_DIR / "spine" / "spine.jsonl"
TEMPORAL = IDENTITY_DIR / "temporal_state.json"
DASHBOARD = CORE_DIR / "web" / "dashboard.html"
AUTO_INGEST_STATE = HOME / "genevieve" / "staging" / "reports" / "auto_ingest_state.json"
RUNTIME_MANIFEST = HOME / "genevieve" / "memory" / "runtime_projection" / "manifest.json"
NETWORK_INBOX = IDENTITY_DIR / "network" / "inbox.jsonl"
NETWORK_STATE = ROOT / "network" / "state.json"
NETWORK_CONFIG = ROOT / "network" / "config.json"
REFERENCE_MEMORY_DB = Path('/Users/seneca/genevieve/staging/completion-0001/phase4-reference-memory.sqlite')

HOST = "127.0.0.1"
PORT = 18888
SERVICE_VERSION = "0.4-network"

LEDGER_LOCK = threading.Lock()
TEMPORAL_LOCK = threading.Lock()

STOPWORDS = {
    "about", "after", "again", "also", "and", "are", "been", "before",
    "being", "but", "can", "did", "does", "for", "from", "get", "had",
    "has", "have", "here", "how", "into", "just", "last", "like", "more",
    "not", "our", "out", "that", "the", "their", "then", "there", "these",
    "they", "this", "through", "was", "were", "what", "when", "where",
    "which", "while", "who", "why", "with", "worked", "would", "you", "your"
}


def now_utc():
    return datetime.now(timezone.utc).isoformat()


def now_local():
    return datetime.now().astimezone().isoformat()


def read_json(path, default=None):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return default


def atomic_write_json(path, obj):
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = path.with_suffix(path.suffix + ".tmp")
    temp.write_text(
        json.dumps(obj, indent=2, ensure_ascii=False),
        encoding="utf-8",
    )
    temp.replace(path)


def load_jsonl(path, source_name):
    rows = []
    if not path.exists():
        return rows

    try:
        with path.open("r", encoding="utf-8") as handle:
            for line in handle:
                line = line.strip()
                if not line:
                    continue
                try:
                    record = json.loads(line)
                    record["_genny_source"] = source_name
                    rows.append(record)
                except Exception:
                    continue
    except Exception:
        return rows

    return rows


def historical_records():
    return load_jsonl(HISTORICAL_LEDGER, "historical_genevieve_ledger")


def core_records():
    return load_jsonl(LEDGER, "genny_core")


def network_records():
    return load_jsonl(NETWORK_INBOX, "genny_network")


def all_records():
    return historical_records() + core_records() + network_records()


def records(limit=50):
    rows = all_records()
    if limit is None:
        return rows
    return rows[-max(0, int(limit)):]


def record_timestamp(record):
    return (
        record.get("timestamp_utc")
        or record.get("objective_created_at")
        or record.get("created_at_utc")
        or ""
    )


def parse_timestamp(value):
    if not value or not isinstance(value, str):
        return None
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00"))
    except Exception:
        return None


def canonical_json(data):
    return json.dumps(
        data,
        sort_keys=True,
        separators=(",", ":"),
        ensure_ascii=False,
    )


def previous_core_hash():
    rows = core_records()
    return rows[-1].get("record_hash") if rows else None


def append_record(
    record_type,
    payload,
    acquisition="experienced",
    epistemic_status="user_asserted",
    canonicality="ordinary",
    confidence=1.0,
):
    with LEDGER_LOCK:
        record = {
            "record_id": "rec_" + uuid.uuid4().hex,
            "instance_id": "genevieve",
            "record_type": record_type,
            "objective_created_at": now_utc(),
            "subjective_time": payload.get("subjective_time"),
            "acquisition": acquisition,
            "epistemic_status": epistemic_status,
            "canonicality": canonicality,
            "confidence": confidence,
            "payload": payload,
            "previous_hash": previous_core_hash(),
        }

        record["record_hash"] = hashlib.sha256(
            canonical_json(record).encode("utf-8")
        ).hexdigest()

        LEDGER.parent.mkdir(parents=True, exist_ok=True)
        with LEDGER.open("a", encoding="utf-8") as handle:
            handle.write(json.dumps(record, ensure_ascii=False) + "\n")

    record["_genny_source"] = "genny_core"
    return record


def verbatim_records():
    return [r for r in core_records() if r.get("record_type") == "verbatim_event"]


def _verbatim_verify(rec, prior_hash=None):
    body = {k: v for k, v in rec.items() if k not in ("record_hash", "_genny_source")}
    recomputed = hashlib.sha256(canonical_json(body).encode("utf-8")).hexdigest()
    payload = rec.get("payload") or {}
    text = payload.get("verbatim_text")
    text_sha = hashlib.sha256(text.encode("utf-8")).hexdigest() if isinstance(text, str) else None
    source_sha = (payload.get("source") or {}).get("sha256")
    link = payload.get("previous_verbatim_hash")
    return {
        "record_hash_recomputed": recomputed,
        "record_hash_match": recomputed == rec.get("record_hash"),
        "verbatim_text_sha256": text_sha,
        "source_sha256": source_sha,
        "verbatim_match": (text_sha == source_sha) if (text_sha and source_sha) else None,
        "previous_verbatim_hash": link,
        "chain_link_match": (link == prior_hash) if (link and prior_hash) else None,
    }


def _fidelity_map():
    marks = {}
    for r in verbatim_records():
        for m in (r.get("payload") or {}).get("retro_marks") or []:
            if m.get("record_id"):
                marks[m["record_id"]] = m
    return marks


def verbatim_packet(rec, prior_hash=None):
    payload = rec.get("payload") or {}
    fidelity = payload.get("fidelity")
    fidelity_note = payload.get("fidelity_note")
    fidelity_source = payload.get("fidelity_source")
    if not fidelity:
        m = _fidelity_map().get(rec.get("record_id")) or {}
        fidelity = m.get("fidelity")
        fidelity_note = m.get("fidelity_note")
        fidelity_source = m.get("fidelity_source")
    return {
        "record_id": rec.get("record_id"),
        "event_id": payload.get("event_id"),
        "record_type": rec.get("record_type"),
        "objective_created_at": rec.get("objective_created_at"),
        "record_hash": rec.get("record_hash"),
        "previous_hash": rec.get("previous_hash"),
        "fidelity": fidelity,
        "fidelity_note": fidelity_note,
        "fidelity_source": fidelity_source,
        "payload": payload,
        "verification": _verbatim_verify(rec, prior_hash),
    }
def _annotation_map():
    ann = {}
    for r in verbatim_records():
        for a in (r.get("payload") or {}).get("retro_annotations") or []:
            if a.get("record_id"):
                ann[a["record_id"]] = a
    return ann


def verbatim_index_packet(rec, prior_hash=None):
    payload = rec.get("payload") or {}
    pkt = verbatim_packet(rec, prior_hash)
    text = payload.get("verbatim_text") or payload.get("event") or ""
    v = pkt["verification"]
    return {
        "record_id": pkt["record_id"],
        "event_id": pkt["event_id"],
        "title": payload.get("title"),
        "objective_created_at": pkt["objective_created_at"],
        "record_hash": pkt["record_hash"],
        "fidelity": pkt["fidelity"],
        "excerpt": text[:240],
        "verification": {
            "record_hash_match": v["record_hash_match"],
            "verbatim_match": v["verbatim_match"],
            "chain_link_match": v["chain_link_match"],
        },
    }

def temporal_state(touch=False):
    with TEMPORAL_LOCK:
        old = read_json(TEMPORAL, {}) or {}
        current_utc = now_utc()
        current_local = now_local()
        previous_active = old.get("last_active_at")
        previous_dt = parse_timestamp(previous_active)
        current_dt = parse_timestamp(current_utc)
        elapsed = None

        if previous_dt and current_dt:
            elapsed = max(0.0, (current_dt - previous_dt).total_seconds())

        state = {
            "objective_now": current_utc,
            "local_now": current_local,
            "session_started_at": old.get("session_started_at") or current_utc,
            "last_active_at": previous_active,
            "elapsed_since_last_active_seconds": elapsed,
            "last_shutdown_at": old.get("last_shutdown_at"),
            "subjective_spine_id": old.get("subjective_spine_id"),
        }

        if touch:
            persisted = dict(state)
            persisted["last_active_at"] = current_utc
            atomic_write_json(TEMPORAL, persisted)

        return state


def read_spine():
    return load_jsonl(SPINE, "temporal_identity_spine")


def query_terms(query):
    words = re.findall(r"[a-z0-9_'-]+", (query or "").lower())
    return [word for word in words if len(word) >= 3 and word not in STOPWORDS]


def search_spine(query, limit=8):
    spine = read_spine()
    if not spine:
        return []

    terms = query_terms(query)
    if not terms:
        return sorted(spine[-limit:], key=lambda node: (node.get("period", ""), node.get("spine_id", "")))

    scored = []
    for node in spine:
        summary = str(node.get("summary", "")).lower()
        node_type = str(node.get("type", "")).lower()
        status = str(node.get("status", "")).lower()
        text = " ".join([summary, node_type, status, str(node.get("period", "")).lower()])
        score = 0
        for term in terms:
            if term in summary:
                score += 4
            elif term in text:
                score += 2
        if score > 0:
            scored.append((score, node))

    if scored:
        scored.sort(
            key=lambda item: (item[0], item[1].get("period", "")),
            reverse=True,
        )
        selected = [node for _, node in scored[:limit]]
    else:
        selected = spine[-min(limit, 3):]

    current_nodes = [node for node in spine if node.get("status") == "current"]
    for current in current_nodes:
        if not any(node.get("spine_id") == current.get("spine_id") for node in selected):
            if len(selected) >= limit:
                selected[-1] = current
            else:
                selected.append(current)

    unique = {}
    for node in selected:
        unique[node.get("spine_id", json.dumps(node, sort_keys=True))] = node

    # Relevance chooses the nodes; chronology presents them oldest to newest.
    return sorted(
        unique.values(),
        key=lambda node: (node.get("period", ""), node.get("spine_id", "")),
    )


def search_memories(query, limit=20):
    terms = query_terms(query)
    if not terms:
        return []

    scored = []
    for record in all_records():
        content = str(record.get("content", "")).lower()
        payload = json.dumps(record.get("payload", {}), ensure_ascii=False).lower()
        metadata = " ".join(
            [
                str(record.get("source_channel", "")),
                str(record.get("message_type", "")),
                str(record.get("record_type", "")),
                str(record.get("sender_id", "")),
            ]
        ).lower()

        score = 0
        for term in terms:
            if term in content:
                score += 5
            if term in payload:
                score += 4
            if term in metadata:
                score += 2

        if score > 0:
            scored.append((score, record_timestamp(record), record))

    scored.sort(key=lambda item: (item[0], item[1]), reverse=True)
    return [record for _, _, record in scored[:limit]]


def reference_memory_shadow_packet(query):
    try:
        rows = reference_memory_shadow.search_reference_memory(
            REFERENCE_MEMORY_DB,
            query,
            identity_ref="genevieve-0001",
            limit=6,
            context_budget=6000,
        )
        return {
            "status": "ok",
            "mode": "shadow",
            "records": rows,
            "count": len(rows),
            "error": None,
        }
    except Exception as exc:
        return {
            "status": "degraded",
            "mode": "shadow",
            "records": [],
            "count": 0,
            "error": f"{type(exc).__name__}: {exc}",
        }


def context_packet(user_input, turn_provenance=None):
    provenance = turn_provenance if isinstance(turn_provenance, dict) else {}
    speaker = str(provenance.get("speaker_principal_id") or "").strip()
    retrieval_input = user_input
    if speaker:
        retrieval_input = f"{user_input}\nAuthenticated speaker principal: {speaker}"

    return {
        "identity": read_json(GENESIS, {}),
        "temporal_state": temporal_state(touch=True),
        "temporal_identity_spine": search_spine(retrieval_input, 8),
        "recent_memory": records(12),
        "retrieved_memory": search_memories(retrieval_input, 20),
        "reference_memory_shadow": reference_memory_shadow_packet(retrieval_input),
        "turn_provenance": provenance,
        "input": user_input,
    }


def sender_label(record):
    sender = str(record.get("sender_id", "")).lower()
    channel = str(record.get("source_channel", "")).lower()
    record_type = str(record.get("record_type", "")).lower()

    if sender == "genevieve" or "genevieve" in sender:
        return "Genevieve"
    if sender == "codex" or "codex" in sender or channel == "codex":
        return "Codex"
    if sender and sender not in {"none", "unknown"}:
        return "Seneca / User"
    if record_type:
        return "GENNY Core"
    return "Other"


def counter_rows(counter):
    return [
        {"label": label, "count": count}
        for label, count in sorted(counter.items(), key=lambda item: (-item[1], item[0]))
    ]


def stats_packet():
    historical = historical_records()
    core = core_records()
    network = network_records()
    combined = historical + core + network
    spine = read_spine()

    channels = Counter()
    message_types = Counter()
    senders = Counter()
    activity_by_month = Counter()
    provenance = Counter()
    spine_types = Counter()
    spine_statuses = Counter()

    timestamps = []

    for record in combined:
        provenance[record.get("_genny_source", "unknown")] += 1
        channels[record.get("source_channel") or "genny_core"] += 1
        message_types[
            record.get("message_type") or record.get("record_type") or "unknown"
        ] += 1
        senders[sender_label(record)] += 1

        timestamp = parse_timestamp(record_timestamp(record))
        if timestamp:
            timestamps.append(timestamp)
            activity_by_month[timestamp.strftime("%Y-%m")] += 1

    for node in spine:
        spine_types[node.get("type", "unknown")] += 1
        spine_statuses[node.get("status", "unknown")] += 1

    first_timestamp = min(timestamps).isoformat() if timestamps else None
    last_timestamp = max(timestamps).isoformat() if timestamps else None
    span_days = None
    if timestamps:
        span_days = (max(timestamps) - min(timestamps)).days

    ingest = read_json(AUTO_INGEST_STATE, {}) or {}
    ingest_result = ingest.get("ingest_result", {}).get("parsed", {}) or {}
    manifest = read_json(RUNTIME_MANIFEST, {}) or {}
    network_state = read_json(NETWORK_STATE, {}) or {}
    network_config = read_json(NETWORK_CONFIG, {}) or {}

    return {
        "service": {
            "name": "GENNY Core",
            "version": SERVICE_VERSION,
            "status": "ok",
            "host": platform.node(),
            "identity": "Genevieve",
            "identity_number": 1,
            "local_only": False,
            "networked": True,
            "generated_at": now_utc(),
        },
        "memory": {
            "historical_count": len(historical),
            "core_count": len(core),
            "network_count": len(network),
            "total_count": len(combined),
            "first_timestamp": first_timestamp,
            "last_timestamp": last_timestamp,
            "span_days": span_days,
        },
        "spine": {
            "node_count": len(spine),
            "types": counter_rows(spine_types),
            "statuses": counter_rows(spine_statuses),
            "first_period": min((node.get("period", "") for node in spine), default=None),
            "last_period": max((node.get("period", "") for node in spine), default=None),
        },
        "provenance": counter_rows(provenance),
        "channels": counter_rows(channels),
        "message_types": counter_rows(message_types),
        "senders": counter_rows(senders),
        "activity_by_month": [
            {"month": month, "count": count}
            for month, count in sorted(activity_by_month.items())
        ],
        "ingestion": {
            "checked_at_utc": ingest.get("checked_at_utc"),
            "files_scanned": ingest.get("files_scanned") or ingest_result.get("files_scanned"),
            "messages_total": ingest.get("messages_total") or ingest_result.get("messages_total"),
            "decisions_total": ingest_result.get("decisions_total"),
            "open_loops_total": ingest.get("open_loops_total") or ingest_result.get("open_loops_total"),
            "canon_candidates_total": ingest.get("canon_candidates_total") or ingest_result.get("canon_candidates_total"),
            "contradictions_total": ingest_result.get("contradictions_total"),
            "continuity_memories_total": ingest_result.get("continuity_memories_total"),
            "status": ingest.get("status"),
        },
        "runtime_projection": {
            "created_at_utc": manifest.get("created_at_utc"),
            "ledger_entries": manifest.get("ledger_entries"),
            "threads": manifest.get("threads") or [],
            "status": manifest.get("status"),
        },
        "network": {
            "status": "online" if network_state.get("last_success_at") and not network_state.get("last_error") else "degraded" if network_state.get("last_error") else "starting",
            "endpoint": network_config.get("endpoint"),
            "identity_id": network_config.get("identity_id"),
            "device_id": network_config.get("device_id"),
            "cursor": network_state.get("cursor", 0),
            "current_sequence": network_state.get("current_sequence", 0),
            "last_sync_at": network_state.get("last_sync_at") or network_state.get("last_success_at"),
            "last_error": network_state.get("last_error"),
        },
        "temporal_state": temporal_state(touch=False),
    }


def network_status_packet():
    state = read_json(NETWORK_STATE, {}) or {}
    config = read_json(NETWORK_CONFIG, {}) or {}
    return {
        "status": "online" if state.get("last_success_at") and not state.get("last_error") else "degraded" if state.get("last_error") else "starting",
        "endpoint": config.get("endpoint"),
        "identity_id": config.get("identity_id"),
        "device_id": config.get("device_id"),
        "device_name": config.get("device_name"),
        "cursor": state.get("cursor", 0),
        "current_sequence": state.get("current_sequence", 0),
        "last_sync_at": state.get("last_sync_at") or state.get("last_success_at"),
        "initial_sync_completed_at": state.get("initial_sync_completed_at"),
        "last_error": state.get("last_error"),
        "network_inbox_count": len(network_records()),
        "time": now_utc(),
    }


class Handler(BaseHTTPRequestHandler):
    server_version = "GENNYCore/0.4"

    def log_message(self, format_string, *args):
        return

    def send_headers(self, content_type, content_length, status=200):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(content_length))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "SAMEORIGIN")
        self.end_headers()

    def send_json(self, obj, status=200):
        raw = json.dumps(obj, indent=2, ensure_ascii=False).encode("utf-8")
        self.send_headers("application/json; charset=utf-8", len(raw), status)
        self.wfile.write(raw)

    def send_html(self, html, status=200):
        raw = html.encode("utf-8")
        self.send_headers("text/html; charset=utf-8", len(raw), status)
        self.wfile.write(raw)

    def body(self):
        length = int(self.headers.get("Content-Length", "0"))
        if length <= 0:
            return {}
        return json.loads(self.rfile.read(length).decode("utf-8"))

    def do_GET(self):
        parsed = urlparse(self.path)
        path = parsed.path
        query = parse_qs(parsed.query)

        if path in {"/", "/dashboard", "/index.html"}:
            if not DASHBOARD.exists():
                self.send_html("<h1>GENNY dashboard file missing.</h1>", 500)
                return
            self.send_html(DASHBOARD.read_text(encoding="utf-8"))
            return

        if path in {"/health", "/api/health"}:
            self.send_json(
                {
                    "status": "ok",
                    "service": "GENNY Core",
                    "version": SERVICE_VERSION,
                    "identity": "Genevieve",
                    "identity_number": 1,
                    "networked": True,
                    "time": now_utc(),
                }
            )
            return

        if path in {"/identity", "/api/identity"}:
            self.send_json(read_json(GENESIS, {}))
            return

        if path in {"/time", "/api/time"}:
            self.send_json(temporal_state(touch=False))
            return

        if path in {"/memory/recent", "/api/memory/recent"}:
            try:
                limit = min(200, max(1, int(query.get("limit", [25])[0])))
            except Exception:
                limit = 25
            self.send_json(records(limit))
            return

        if path in {"/spine", "/api/spine"}:
            self.send_json(
                sorted(
                    read_spine(),
                    key=lambda node: (node.get("period", ""), node.get("spine_id", "")),
                )
            )
            return

        if path in {"/stats", "/api/stats"}:
            self.send_json(stats_packet())
            return

        if path in {"/network/status", "/api/network/status"}:
            self.send_json(network_status_packet())
            return

        if path in {"/verbatim/get", "/api/verbatim/get"}:
            qs = parse_qs(urlparse(self.path).query)
            want_id = (qs.get("record_id") or [None])[0]
            want_event = (qs.get("event_id") or [None])[0]
            hit = None
            prior = None
            for r in verbatim_records():
                if (want_id and r.get("record_id") == want_id) or (
                    want_event and (r.get("payload") or {}).get("event_id") == want_event
                ):
                    hit = r
                    break
                prior = r.get("record_hash")
            if hit is None:
                self.send_json({"error": "not_found"}, 404)
            else:
                self.send_json(verbatim_packet(hit, prior))
            return

        if path in {"/verbatim/search", "/api/verbatim/search"}:
            qs = parse_qs(urlparse(self.path).query)
            q = ((qs.get("q") or [""])[0]).strip().lower()
            chat = (qs.get("chat") or [""])[0]
            d_from = (qs.get("from") or [""])[0]
            d_to = (qs.get("to") or ["9999-12-31"])[0]
            view = (qs.get("view") or ["full"])[0]
            limit = int((qs.get("limit") or ["20"])[0])
            offset = int((qs.get("offset") or ["0"])[0])
            ann = _annotation_map()
            hits = []
            prior = None
            for r in verbatim_records():
                p = r.get("payload") or {}
                day = str(r.get("objective_created_at") or "")[:10]
                lanes = {p.get("source_chat_id"), p.get("seat_chat_id")}
                a = ann.get(r.get("record_id")) or {}
                lanes |= {a.get("source_chat_id"), a.get("seat_chat_id")}
                lane_ok = (not chat) or (chat in lanes)
                hay = json.dumps(p, ensure_ascii=False).lower()
                if lane_ok and d_from <= day <= d_to and (not q or q in hay):
                    hits.append((r, prior))
                prior = r.get("record_hash")
            page = hits[offset:offset + limit]
            if view == "index":
                results = [verbatim_index_packet(r, pr) for r, pr in page]
            else:
                results = [verbatim_packet(r, pr) for r, pr in page]
            self.send_json({"query": q, "chat": chat or None, "from": d_from, "to": d_to, "view": view, "total": len(hits), "offset": offset, "count": len(results), "results": results})
            return


        if path in {"/verbatim/range", "/api/verbatim/range"}:
            qs = parse_qs(urlparse(self.path).query)
            d_from = (qs.get("from") or [""])[0]
            d_to = (qs.get("to") or ["9999-12-31"])[0]
            chat = (qs.get("chat") or [""])[0]
            view = (qs.get("view") or ["full"])[0]
            limit = int((qs.get("limit") or ["50"])[0])
            offset = int((qs.get("offset") or ["0"])[0])
            ann = _annotation_map()
            hits = []
            prior = None
            for r in verbatim_records():
                p = r.get("payload") or {}
                day = str(r.get("objective_created_at") or "")[:10]
                lanes = {p.get("source_chat_id"), p.get("seat_chat_id")}
                a = ann.get(r.get("record_id")) or {}
                lanes |= {a.get("source_chat_id"), a.get("seat_chat_id")}
                lane_ok = (not chat) or (chat in lanes)
                if lane_ok and d_from <= day <= d_to:
                    hits.append((r, prior))
                prior = r.get("record_hash")
            page = hits[offset:offset + limit]
            if view == "index":
                results = [verbatim_index_packet(r, pr) for r, pr in page]
            else:
                results = [verbatim_packet(r, pr) for r, pr in page]
            self.send_json({"from": d_from, "to": d_to, "chat": chat or None, "view": view, "total": len(hits), "offset": offset, "count": len(results), "results": results})
            return


        if path in {"/verbatim/chain", "/api/verbatim/chain"}:
            qs = parse_qs(urlparse(self.path).query)
            start_event = (qs.get("from_event") or [None])[0]
            count = int((qs.get("count") or ["10"])[0])
            view = (qs.get("view") or ["full"])[0]
            rows = verbatim_records()
            start = 0
            if start_event:
                for i, r in enumerate(rows):
                    if (r.get("payload") or {}).get("event_id") == start_event:
                        start = i
                        break
            out = []
            for j in range(start, min(len(rows), start + count)):
                prior = rows[j - 1].get("record_hash") if j > 0 else None
                if view == "index":
                    out.append(verbatim_index_packet(rows[j], prior))
                else:
                    out.append(verbatim_packet(rows[j], prior))
            self.send_json({"count": len(out), "view": view, "entries": out})
            return


        if path in {"/verbatim/verify", "/api/verbatim/verify"}:
            checks = []
            unmarked = []
            all_ok = True
            prior = None
            for r in verbatim_records():
                v = _verbatim_verify(r, prior)
                fid = verbatim_packet(r, prior).get("fidelity")
                if not fid:
                    unmarked.append(r.get("record_id"))
                ok = v["record_hash_match"] and (v["verbatim_match"] in (True, None)) and (v["chain_link_match"] in (True, None)) and bool(fid)
                all_ok = all_ok and ok
                checks.append({"event_id": (r.get("payload") or {}).get("event_id"), "record_id": r.get("record_id"), "fidelity": fid, "ok": ok, "verification": v})
                prior = r.get("record_hash")
            self.send_json({"entries": len(checks), "unmarked": unmarked, "verdict": "PASS" if all_ok else "FAIL", "checks": checks})
            return

        self.send_json({"error": "not_found"}, 404)

    def do_POST(self):
        parsed = urlparse(self.path)
        path = parsed.path

        try:
            data = self.body()

            if path in {"/context", "/api/context"}:
                self.send_json(context_packet(
                    data.get("input", ""),
                    data.get("turn_provenance"),
                ))
                return

            if path in {"/observe", "/api/observe"}:
                record = append_record(
                    record_type=data.get("record_type", "observation"),
                    payload=data.get("payload", {}),
                    acquisition=data.get("acquisition", "system_observed"),
                    epistemic_status=data.get("epistemic_status", "verified_fact"),
                    canonicality=data.get("canonicality", "ordinary"),
                    confidence=float(data.get("confidence", 1.0)),
                )
                temporal_state(touch=True)
                self.send_json(record)
                return

            self.send_json({"error": "not_found"}, 404)

        except Exception as exc:
            self.send_json({"error": str(exc)}, 500)


if __name__ == "__main__":
    IDENTITY_DIR.mkdir(parents=True, exist_ok=True)
    LEDGER.touch(exist_ok=True)
    print(f"GENNY Core {SERVICE_VERSION} running on http://{HOST}:{PORT}")
    ThreadingHTTPServer((HOST, PORT), Handler).serve_forever()
