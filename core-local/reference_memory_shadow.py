#!/usr/bin/env python3

import json
import re
import sqlite3
from pathlib import Path

IDENTITY_REF = "genevieve-0001"
DEFAULT_LIMIT = 6
DEFAULT_CONTEXT_BUDGET = 6000

STOPWORDS = {
    "about", "after", "again", "also", "and", "are", "been", "before",
    "being", "but", "can", "could", "did", "does", "for", "from", "had",
    "has", "have", "her", "here", "him", "his", "how", "into", "its",
    "just", "more", "not", "now", "our", "out", "she", "should", "that",
    "the", "their", "them", "then", "there", "these", "they", "this",
    "those", "through", "too", "was", "were", "what", "when", "where",
    "which", "who", "why", "will", "with", "would", "you", "your",
}

def query_terms(query):
    words = re.findall(r"[a-z0-9_'-]+", (query or "").lower())
    return [
        word
        for word in words
        if len(word) >= 3 and word not in STOPWORDS
    ]

def _fts_query(query):
    terms = query_terms(query)
    if not terms:
        return ""
    safe = []
    for term in terms[:16]:
        term = term.replace('"', '""')
        safe.append(f'"{term}"')
    return " OR ".join(safe)

def _compact_record(row):
    return {
        "record_id": row["record_id"],
        "identity_ref": row["identity_ref"],
        "provenance_class": row["provenance_class"],
        "epistemic_status": row["epistemic_status"] if "epistemic_status" in row.keys() else None,
        "promotion_status": row["promotion_status"] if "promotion_status" in row.keys() else None,
        "event_time": row["event_time"],
        "source_channel": row["source_channel"] if "source_channel" in row.keys() else None,
        "title": row["title"] if "title" in row.keys() else None,
        "content": row["content"],
        "_genny_retrieval": "reference_memory_shadow",
    }

def search_reference_memory(
    db_path,
    query,
    identity_ref=IDENTITY_REF,
    limit=DEFAULT_LIMIT,
    context_budget=DEFAULT_CONTEXT_BUDGET,
):
    db_path = Path(db_path)
    fts_query = _fts_query(query)
    if not fts_query:
        return []

    db = sqlite3.connect(
        f"file:{db_path}?mode=ro",
        uri=True,
    )
    db.row_factory = sqlite3.Row

    columns = {
        row["name"]
        for row in db.execute(
            "PRAGMA table_info(memory_records)"
        ).fetchall()
    }

    selected = [
        "m.record_id",
        "m.identity_ref",
        "m.provenance_class",
        "m.event_time",
        "m.content",
    ]

    for optional in (
        "epistemic_status",
        "promotion_status",
        "source_channel",
        "title",
    ):
        if optional in columns:
            selected.append(f"m.{optional}")

    sql = f"""
        SELECT
            {", ".join(selected)},
            bm25(memory_fts) AS fts_rank
        FROM memory_fts
        JOIN memory_records AS m
          ON m.rowid = memory_fts.rowid
        WHERE memory_fts MATCH ?
          AND m.identity_ref = ?
        ORDER BY
            bm25(memory_fts) ASC,
            coalesce(m.event_time, '') DESC
        LIMIT ?
    """

    rows = db.execute(
        sql,
        (fts_query, identity_ref, max(int(limit) * 5, 30)),
    ).fetchall()

    db.close()

    result = []
    used = 0

    provenance_priority = {
        "USER-ORIGINATED": 0,
        "historical_chat": 1,
        "IMPLEMENTED ARTIFACT": 2,
        "AI-GENERATED": 3,
    }

    ordered = sorted(
        rows,
        key=lambda row: (
            provenance_priority.get(row["provenance_class"], 9),
            float(row["fts_rank"]),
            str(row["event_time"] or ""),
        ),
    )

    seen_content = set()

    for row in ordered:
        text = " ".join((row["content"] or "").split())
        if not text:
            continue

        signature = text.lower()
        if signature in seen_content:
            continue
        seen_content.add(signature)

        remaining = max(0, int(context_budget) - used)
        if remaining <= 0:
            break

        # Reference Memory returns bounded evidence excerpts, not an
        # unbounded artifact payload. The record_id remains the stable
        # resolver for the complete source if deeper evidence is needed.
        per_record_cap = min(1200, remaining)
        excerpt = text[:per_record_cap]

        if not excerpt:
            continue

        compact = _compact_record(row)
        compact["content"] = excerpt
        compact["content_full_chars"] = len(text)
        compact["content_excerpt_chars"] = len(excerpt)
        compact["content_truncated"] = len(excerpt) < len(text)

        result.append(compact)
        used += len(excerpt)

        if len(result) >= int(limit):
            break

    return result

def shadow_context_fragment(
    db_path,
    user_input,
    turn_provenance=None,
    limit=DEFAULT_LIMIT,
    context_budget=DEFAULT_CONTEXT_BUDGET,
):
    provenance = (
        turn_provenance
        if isinstance(turn_provenance, dict)
        else {}
    )

    speaker = str(
        provenance.get("speaker_principal_id") or ""
    ).strip()

    retrieval_input = user_input
    if speaker:
        retrieval_input = (
            f"{user_input}\n"
            f"Authenticated speaker principal: {speaker}"
        )

    rows = search_reference_memory(
        db_path=db_path,
        query=retrieval_input,
        identity_ref=IDENTITY_REF,
        limit=limit,
        context_budget=context_budget,
    )

    return {
        "mode": "shadow",
        "identity_ref": IDENTITY_REF,
        "reference_memory": rows,
        "reference_memory_count": len(rows),
        "context_budget": int(context_budget),
        "turn_provenance": provenance,
    }
