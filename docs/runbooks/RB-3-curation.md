# RB-3 — DISTILLATION & CURATION (the judgment step, written down)

**Lives:** Mac, `~/microtrain/` · **Closes audit gap G-4** (curation was frontier judgment)

## What curation is
Between a dropped session (RB-2) and a training set there is a judgment: which pairs
teach her something true and durable, in her voice. This runbook is that judgment,
written so a local operator — or the local model under this checklist, with a human or
monitor verifying — can perform it cold.

## Extract
From a drop file, take each `Seneca:` block with the `Genevieve:` block that follows it
= one candidate pair. (The shape: `{"messages": [system, user, assistant]}` — the system
line is the standing one in `~/microtrain/dataset.py`'s `SYS`.)

## Admit a pair when it is one of these
- **A correction:** Seneca corrected her, and her corrected answer is the lesson.
- **A durable fact:** names, places, systems, standing facts of his world that will
  still be true next month (the fleet's shape, a lane's monitor, a file's home).
- **A verified best turn:** her answer is checked TRUE against the record it cites
  (a listing, a file, a log) — checked, not plausible.
- **Doctrine/behavior:** how she works — grounding before answering, logins not a wall,
  report landings when they land.

## Never admit
- **Raw transcript wholesale.** Distillation is selection, never a dump.
- **An unverified or wrong answer.** Worked example (Dec 15, 2026, the first production
  session): her answer put the fleet's evidence "at port 18893" — wrong (evidence lands
  in `/Users/seneca/duplicates/<name>/evidence/`). The pair was refused; a corrected
  example written from the record was admitted instead. A wrong answer in the set
  teaches the error at weight level.
- **Anything from a private session.** They never drop (RB-2); if found, incident.
- **Facts that belong in memory, not weights:** anything likely to change (balances,
  schedules, statuses) goes to memory/canon, where it stays editable and auditable.
  Weights are for voice, habits, doctrine, and stable facts.

## Assemble
Append admitted examples to the accumulated set (`~/microtrain/data2/train.jsonl`;
the seed set is `~/microtrain/data/train.jsonl` from `dataset.py`). Adapters always
retrain FRESH from base on the whole accumulated set — never adapter-on-adapter — and
every trained adapter keeps its exact dataset beside it (`dataset-train.jsonl` in the
adapter directory).

## Verification (the second pass — not optional)
A second reader (the local model with this runbook, or the operator) checks every
admitted pair's answer against the record it cites. Unverifiable = out. The curation
record (what was admitted, what was refused, why) is written beside the dataset —
curation with no record is treated as not done.

## Rollback
The dataset is a file: remove the example, retrain fresh. A served adapter rolls back
per RB-4 (one settings call + the qualification entry) — the base is never modified.
