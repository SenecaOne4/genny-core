# REPLICABILITY AUDIT — Genevieve, whole

**Date:** Dec 15, 2026 · **Seat:** Sentinel (Genny-Core Platform CEO)
**The law (Seneca, Dec 15, 2026, 3:15 PM EST):** anything done with Genevieve must exist
100% as a workflow in Genny-Core or on the local machine — ingest explicitly included —
documented and runnable without the frontier seats. His test: *"Say I lose you tomorrow —
I'd be in such a pinch."* The frontier desk vanishing tomorrow must not pinch: Genevieve
whole must be operable from what is on the Mac + in Genny-Core, by him or the local crew.

**Classes:** (a) fully local workflow, documented where it lives, runnable without the
frontier · (b) runs locally but knowledge/steps live frontier-side — named gap ·
(c) frontier-dependent outright — named gap.

**Standing rules that ride every conversion:** private means private (no workflow smuggles
private sessions into any pipeline) · battery gates and one-file rollback stay exactly as
designed · nothing about her serving changes during the audit.

---

## The audit

### 1. Door serving — habitat (`server.py`, `quick.html`, launchd `ai.genny.habitat.local-ollama`, Mac port 18889)
Runs fully on the Mac. Start/stop/restart, the config file, and the `/api/settings`
model switch are habitat-native. **Class (b)** — the operating knowledge (kickstart
command, config path, settings route, what a healthy boot looks like) lives in frontier
practice, not in a local document.
**Gap G-1 → Runbook RB-1 (Door & Gate operations).**

### 2. Privacy gate (`genny_privacy_v1.py` + `privacy-qualification.json`, Mac habitat dir)
Code is local and heavily commented; the digest gate, probe token, and qualification
procedure are enforced by the module itself. **Class (b)** — how a model gets qualified,
how to read `privacy-verifications.jsonl`, and what each refusal code means operationally
live in frontier practice.
**Gap G-2 → Runbook RB-1** (same runbook: qualify a model, read the verification log,
roll a qualification back).

### 3. Session handling (Manager inside the privacy module)
Local code; behavior (create/switch/close, 30-min idle expiry, 24-session cap, private
history never replayed) is documented in the module's own comments. Operations ride RB-1.
**Class (a)** for behavior, operations covered by G-1.

### 4. Ingest — manual drop (`~/genevieve/drop_chat.sh`, `ingest_chats.py`, `review_latest_ingest.py`, all on the Mac)
The artifacts are local and the pipeline works. **Class (b)** — the end-to-end steps
(drop format → ingest run → review) are not written down locally; they live in practice.
**Gap G-3 → Runbook RB-2 (Ingest). FIRST COLD-RUN CANDIDATE** (named in the commission).

### 5. Ingest — auto-drop (landed Dec 15, 2026, inside the privacy module)
Normal-mode door sessions drop their transcript into `~/genevieve/ingest/chats` at close,
mode switch, and idle expiry; private sessions never drop. Code + comments are local.
**Class (b)** — its existence and place in the pipeline are documented only frontier-side
(this audit is the first local-ward record; RB-2 carries the operative description).

### 6. Distillation & curation (the judgment step between ingest and training)
**Class (c) — the audit's most honest gap.** Today curation is a frontier seat's judgment.
The criteria exist (design doc + practice), the worked example exists (Dec 15: of the
first production session's 2 extracted pairs, neither entered the set raw — one answer
was factually wrong; one corrected example was admitted). None of it is a local document,
and no local procedure performs it.
**Gap G-4 → Runbook RB-3 (Distillation & curation)** — criteria, the extraction script,
the local-model assist shape (extract candidates → curate against the criteria →
verify), and the worked example, so a local operator or bot can run it cold.

### 7. Micro-training (train a fresh LoRA on the accumulated curated set)
Artifacts are split: the proof driver + dataset builder are on the Mac
(`~/microtrain/`), the production driver is staged on the Mac (`~/prod_train.py`), but
the operative design (`MICROTRAIN-DESIGN.md`) sits in the frontier VM workspace only,
and the step order/gates live in practice. **Class (b)**.
**Gap G-5 → Runbook RB-4 (Micro-training)** + the design mirrored into
`docs/MICROTRAIN-DESIGN.md` in this repo.

### 8. Adapter composition & cutover (Ollama `genevieve-micro`, qualification, `/api/settings`)
Mechanics are Mac-local (the production driver performs them; the settings route is
habitat-native and persists). **Class (b)** — rides RB-4 (compose → battery → qualify →
cut over → roll back, in that order, with the gate file backup named).

### 9. Grounding battery (the acceptance test for any adapter)
The habitat's grounding GATE is runtime code (local), but the BATTERY — the 3-step
protocol, the corrected bar (full true listing + longest name + zero fabrication) — is
a frontier-side harness (bench jobs from VM scripts). **Class (b/c)**.
**Gap G-6 → Runbook RB-4 §Battery** + a standalone Mac battery script
(`~/microtrain/battery.py`, specified in RB-4) an operator runs without any bench job.

### 10. Canon management (`~/genevieve/canon/`, Mac-local files)
Files are local; changes are Seneca-approved by standing rule. **Class (b, light)** —
the procedure (what canon is, who may change it, that identity-level changes need
Seneca's word) is practice, not a local note.
**Gap G-7 → RB-2 §Canon** (one section; the approval rule stated, not loosened).

### 11. Fleet view (`~/fleet-view/fleet_server.py`, launchd `site.genny.fleet-view`, Mac port 18893)
Runs fully local, reads only the on-disk record. **Class (b, light)** — how it works,
how an attestation is appended, and what its attention states mean live in the build
report (frontier-side).
**Gap G-8 → Runbook RB-5 (The fleet)**.

### 12. Duplicates dispatcher (`~/duplicates/`, launchd `site.genny.duplicates`)
Runs fully local (dispatcher + nine duplicates + standing configs on the Mac). The
setup tooling's source is frontier-side (VM `dup_setup.py`); adding a duplicate, a
standing task, or a monitor is frontier practice. **Class (b)**.
**Gap G-9 → Runbook RB-5** (add a duplicate / standing task / monitor; the JOB-AUTHOR
STANDARD — one command per job, internal deadlines, exit-0 ≠ verified).

### 13. Lead sentry (`lead_sentry.py`, launchd `site.genny.lead-sentry`)
Built Dec 15, 2026; at audit time it exists frontier-side only (the Mac device channel
is down; the install trip is pending). **Class (c) until it lands**, then (b) → its
charter travels with it and RB-5 carries its operations (profile sign-in, hot-thread
file, calibration duty). Named plainly: today, if the frontier vanished, the sentry
would not exist. It lands with the channel's return.

### 14. Retrieval runner (`~/retrieval_runner.py` + `~/run_retrieval.py`, on the Mac)
Runner is local and proven (byte-exact receipt, Dec 15). **Class (b)** — the spec
format and receipt reading are frontier practice.
**Gap G-10 → Runbook RB-5 §Retrieval** (spec shape, the four failure receipts, what
byte-exact verification means).

### 15. Backups
**Class (c) — named plainly: there is no standing backup** of `~/.genny`,
`~/genevieve`, `~/microtrain`, or `~/duplicates`. Install-time `.bak` files exist for
modules the frontier touched; that is not a backup workflow.
**Gap G-11 → Runbook RB-6 (Backup & restore)** — a local script + schedule covering
the four trees, with the sensitivity note: `privacy-qualification.json` carries the
probe token, so backups are sensitive material and stay on his machines.

### 16. Source sync — the live module vs this repo
`habitat/genny_privacy_v1.py` in this repo LAGS the live Mac build (the live module
carries the Dec 15 grounding gate, doctrine port, and auto-drop; the repo copy does
not). **Class (b)** — the byte-true live source currently lives on the Mac + a frontier
VM working copy.
**Gap G-12 → RB-1 §Sync**: after any habitat module install, the live file is copied
into this repo in the same pass (the install scripts gain the step; until then it is
a named manual step in the runbook).

### 17. What is Genny-Core cloud, by design (not a gap)
Normal-mode memory/context and the anchor/witness system run in Genny-Core (Workers/D1).
The law's own terms count Genny-Core as a valid home ("a workflow in Genny-Core or on
the local machine"). The Mac-local pieces above are the audit's scope; the Core's own
workflows are documented in this repo's core folders.

---

## Gap list (the conversion queue, in order)

| Gap | Runbook | Cold-run acceptance |
|---|---|---|
| G-3 Ingest steps frontier-side | RB-2 | **First cold run:** one full ingest from the document alone (local bot or fresh lane) |
| G-4 Curation is frontier judgment | RB-3 | Cold run: curate one real dropped session from the document alone; result compared against the criteria |
| G-5/G-6 Training design + battery frontier-side | RB-4 (+ design mirror) | Cold run: one full train→battery cycle from the document alone (may ride the production v1 record for the train leg; the battery leg runs cold) |
| G-1/G-2 Door & gate operations | RB-1 | Cold run: qualify-and-rollback drill on a scratch model name |
| G-11 No backups | RB-6 | Cold run: one backup + one restore-to-scratch from the document alone |
| G-8/G-9/G-10 Fleet, dispatcher, retrieval | RB-5 | Cold run: add one standing task + read one fire/receipt from the document alone |
| G-7 Canon procedure | RB-2 §Canon | Document-only (the approval rule is Seneca's; no drill loosens it) |
| G-12 Repo source lags live | RB-1 §Sync | Verified by byte-compare after the next install |
| Sentry not yet local (item 13) | charter + RB-5 | Lands with the install trip; calibration rows are its first cold evidence |

**Acceptance rule (the commission's):** a workflow that needs its author in the room is
still a gap, reported as such. Each conversion above closes only on its cold run.

*This audit lives in Genny-Core (`docs/`) — the artifact obeys the law it describes. The
Mac habitat copy lands with the next channel trip.*
