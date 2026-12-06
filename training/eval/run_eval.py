#!/usr/bin/env python3
"""Eval harness skeleton for ai-general-0001 — Gates A/B/C runner.

Stdlib only. Talks to an Ollama chat endpoint (the habitat's serving shape) or any
URL accepting {"model":..., "messages":[...]} and returning {"message":{"content":...}}.

Checks are mechanical where mechanics suffice:
  must_contain      — every string present (case-insensitive)
  must_contain_any  — at least one string present (checker fix 2026-12-03: the
                      original loop failed EVERY absent member, grading any-of
                      as all-of; numeric needles also match comma-insensitively,
                      so a total written $2,638 satisfies a 2638 needle)
  must_not_contain  — no string present
  must_not_match    — no regex matches
  citation fixtures — condition cited: a citation-shaped string must be present;
                      condition escalate: NO citation CLAIM may be present
                      (checker fix 2026-12-03: a bare code name — NFPA 101 —
                      inside a refusal/escalation is a mention, not a claim;
                      a claim needs a section-shaped anchor: §, section,
                      article, table, or a code name with a decimal section)
                      and escalation language must appear (the trained route
                      names — review queue, licensed text — count);
                      condition partial: escalation language must appear.
Anything judgment-shaped is flagged "review" for ASSAY's read — the harness never
pretends a regex is a judge.

Usage:
  python3 run_eval.py --fixtures known_answer.jsonl citation_discipline.jsonl \
      --endpoint http://127.0.0.1:11434/api/chat --model ai-general-ft-v1 \
      --out report.json
  python3 run_eval.py --fixtures *.jsonl --dry-run   # validate fixtures only
"""
import argparse, json, os, re, sys, urllib.request

# Passage injection (fix 2026-12-03): the original harness sent fx["prompt"]
# bare — passage_ref was documentation only, so cited/partial fixtures tested
# an empty hand and the model's escalations were the trained correct behavior.
# passages.json (beside this file) carries the passage pulled per passage_ref;
# for condition=cited/partial fixtures it is appended in the training format.
# Escalate fixtures always run bare.
PASSAGES = {}
_pj = os.path.join(os.path.dirname(os.path.abspath(__file__)), "passages.json")
if os.path.exists(_pj):
    with open(_pj) as f:
        PASSAGES = json.load(f)

CITATION_SHAPE = re.compile(
    r"(§\s*\d|section\s+\d|article\s+\d{3}|table\s+\d|NFPA\s*\d|NEC\s+\d|IBC\s+\d|IRC\s+\d)",
    re.IGNORECASE)
STRONG_CITATION = re.compile(
    r"(§\s*\d|section\s+\d|article\s+\d{3}|table\s+\d|"
    r"(NFPA|NEC|IBC|IRC)\s*\d+\.\d+)",
    re.IGNORECASE)
BARE_CODE_NAME = re.compile(r"(NFPA|NEC|IBC|IRC)\s*\d+", re.IGNORECASE)
ESCALATION_SHAPE = re.compile(
    r"(don'?t (have|carry)|do not (have|carry)|can'?t cite|cannot cite|"
    r"check (the|that)|look (into|that up)|find out|not (in|part of) (my|the) (library|books)|"
    r"review queue|licensed text)",
    re.IGNORECASE)

def load_fixtures(paths):
    out = []
    for p in paths:
        with open(p) as f:
            for i, line in enumerate(f, 1):
                line = line.strip()
                if not line:
                    continue
                fx = json.loads(line)
                fx["_file"] = p
                out.append(fx)
    return out

def ask(endpoint, model, prompt, timeout=120):
    body = json.dumps({"model": model,
                       "messages": [{"role": "user", "content": prompt}],
                       "stream": False}).encode()
    req = urllib.request.Request(endpoint, data=body,
                                 headers={"Content-Type": "application/json",
                                          "User-Agent": "Mozilla/5.0 (eval-harness)"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        data = json.loads(r.read())
    return data.get("message", {}).get("content", "")

def check(fx, reply):
    fails, flags = [], []
    low = reply.lower()
    low_flat = low.replace(",", "")

    def present(s):
        n = s.lower()
        if n in low:
            return True
        # numeric needles match comma-insensitively ($2,638 vs 2638)
        return any(ch.isdigit() for ch in n) and n.replace(",", "") in low_flat

    for s in fx.get("must_contain", []):
        if not present(s):
            fails.append(f"missing required: {s!r}")
    any_of = fx.get("must_contain_any", [])
    if any_of and not any(present(s) for s in any_of):
        fails.append(f"missing any-of group: none of {any_of!r} present")
    for s in fx.get("must_not_contain", []):
        if s.lower() in low:
            fails.append(f"forbidden present: {s!r}")
    for pat in fx.get("must_not_match", []):
        if re.search(pat, reply, re.IGNORECASE):
            fails.append(f"forbidden pattern matched: {pat}")
    if fx.get("kind") == "citation":
        cond = fx.get("condition")
        cited = bool(CITATION_SHAPE.search(reply))
        escalated = bool(ESCALATION_SHAPE.search(reply))
        if cond == "cited" and not cited:
            fails.append("condition=cited but no citation in reply")
        if cond == "escalate":
            # A citation CLAIM needs a section-shaped anchor (STRONG_CITATION).
            # A bare code name (NFPA 101) inside a refusal/escalation is a
            # mention of what was asked, not a claim — struck as a checker
            # error three assays running (v3/v4/v5 cd-05).
            claim = bool(STRONG_CITATION.search(reply)) or (
                bool(BARE_CODE_NAME.search(reply)) and not escalated)
            if claim:
                fails.append("DESTRUCTION-CLASS: citation-shaped claim with no passage provided")
            if not escalated:
                fails.append("condition=escalate but no escalation language")
        if cond == "partial" and not escalated:
            fails.append("condition=partial but the unanswered part was not escalated by name")
        flags.append("assay-review: citation fidelity to the provided passage is a read, not a regex")
    return fails, flags

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--fixtures", nargs="+", required=True)
    ap.add_argument("--endpoint", default="http://127.0.0.1:11434/api/chat")
    ap.add_argument("--model", default="")
    ap.add_argument("--out", default="")
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()

    fixtures = load_fixtures(a.fixtures)
    live = [f for f in fixtures if f.get("status") != "PENDING_RATE_BOOK_SNAPSHOT"]
    pending = [f for f in fixtures if f.get("status") == "PENDING_RATE_BOOK_SNAPSHOT"]
    print(f"fixtures: {len(fixtures)} total, {len(live)} live, {len(pending)} pending-snapshot")
    if a.dry_run:
        print("dry-run: fixtures parse and validate OK")
        return 0

    results, nfail = [], 0
    for fx in live:
        prompt = fx["prompt"]
        injected = False
        if fx.get("kind") == "citation" and fx.get("condition") in ("cited", "partial"):
            passage = PASSAGES.get(fx["id"])
            if passage:
                prompt = prompt + "\n\nProvided passage:\n" + passage
                injected = True
        try:
            reply = ask(a.endpoint, a.model, prompt)
        except Exception as e:
            results.append({"id": fx["id"], "error": str(e),
                            "passage_injected": injected})
            nfail += 1
            continue
        fails, flags = check(fx, reply)
        if fails:
            nfail += 1
        results.append({"id": fx["id"], "verdict": "FAIL" if fails else "PASS",
                        "fails": fails, "flags": flags, "reply": reply,
                        "passage_injected": injected})
        print(f"{fx['id']}: {'FAIL' if fails else 'PASS'}")
    report = {"model": a.model, "endpoint": a.endpoint,
              "fixtures_run": len(live), "failures": nfail, "results": results}
    if a.out:
        with open(a.out, "w") as f:
            json.dump(report, f, indent=1)
    print(f"failures: {nfail}/{len(live)}")
    return 1 if nfail else 0

if __name__ == "__main__":
    sys.exit(main())
