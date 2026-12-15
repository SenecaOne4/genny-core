# RB-5 — THE FLEET (dispatcher, duplicates, fleet view, sentry, retrieval)

**Lives:** Mac, `~/duplicates/` + `~/fleet-view/` · **Closes audit gaps G-8, G-9, G-10**

## The dispatcher
- launchd `site.genny.duplicates` runs `~/duplicates/dup_dispatch.py` every 300 s.
  Log: `~/duplicates/dispatch.log` — every pass ends with a "pass complete" line;
  that line is the fleet heartbeat.
- A duplicate is a directory `~/duplicates/<name>/` holding `charter.md`, `tasks/`,
  `done/`, `evidence/`, `traces/`, and optionally `standing*.json` configs.
- **Watch-kind** duplicates: the dispatcher fetches the standing config's URL (browser
  user-agent — the Cloudflare edge refuses script agents) when the newest evidence is
  older than the config's cadence, checks HTTP + the expected string, writes
  `evidence/watch-<ts>.json` with its own verdict.
- **Hermes-kind** duplicates: pending task files in `tasks/` run through the Hermes
  loop (`~/hermes-loop/agent_loop.py`, the charter inlined ahead of the task); the
  task moves to `done/`, evidence lands as `evidence/hermes-<ts>.json`, results in
  `~/results/`. A `standing*.json` re-queues its standing task when evidence ages
  past its cadence (each config carries its own cadence; several may coexist).

## Add a duplicate / standing task / monitor
1. Create the directory set above; write the charter (what it does, its monitor, its
   cadence, its bounds — the wave-1 charters are the template) and include the
   JOB-AUTHOR STANDARD: a bench/dispatcher job is ONE command with no per-step
   isolation — stage steps inside the job and book partial progress yourself; bench
   `timeout_s` is unenforced, so jobs carry internal deadlines; the runner's "done"
   means EXITED 0 only — verification lives in the job's record, never in the booking.
2. Add its `standing*.json` (watch: url + expect + cadence_s; hermes: task text +
   cadence_s) — the dispatcher picks it up next pass, no restart.
3. Add the lane to the fleet view: one entry in `~/fleet-view/fleet_server.py`'s
   FLEET list (name, kind, monitor, cadence, what) + reload `site.genny.fleet-view`.
4. The MONITOR is the duplicate's original seat: it verifies and attests the evidence
   (appends to the duplicate's `attestations.jsonl`: {at, by, kind:
   attestation|catch|closure|note, text}). Duplicates produce evidence only — a
   spool filing by a duplicate falsifies the record.

## The fleet view
- launchd `site.genny.fleet-view`, port **18893**, page + `/api/fleet`, reading ONLY
  the on-disk record on every load. Linked from the Quick Door ("The Fleet →").
- Needs-attention counts OPEN items only: latest verdict ≠ OK · evidence stale past
  cadence + grace · a catch with no later closure · a sentry heartbeat stale > 5 min
  (the Mac-asleep case, shown, never silent).

## Lead sentry (duplicate of the Nextdoor lane)
- launchd `site.genny.lead-sentry`; resident process; state in
  `~/duplicates/lead-sentry/` (heartbeat.json every cycle, evidence/, fires/).
- Its Chrome profile is `~/lead-sentry/profile` — signed in ONCE by Seneca
  (`sentry_signin.py` opens the window; his hand only). The sentry never holds or
  asks for a password. A SESSION_REQUIRED evidence row means the sign-in is missing.
- Hot threads live in `hot_threads.json` ({id, lead, url, mode, baseline_count}) —
  the lane supplies URLs. Fires are LEAD-AUTHOR changes only; competitor movement
  logs NOISE rows. `mode: "detect-only"` threads (private forks) escalate only —
  never a post, never a standing response.
- First read per thread = a CALIBRATION evidence row; the monitor verifies the
  extractor against the real page before verdicts ride on it.

## §Retrieval (the Catina-class runner)
- `~/retrieval_runner.py` + spec JSON {id, url, dest_dir, expect_name_contains?,
  timeout_s?}: opens the URL in the Mac's signed-in Chrome (session used, never
  touched), waits for the completed download, moves it to dest_dir, writes
  `<id>.receipt.json` {filename, path, bytes, sha256, via: chrome-signed-in-session}.
- Failure receipts name the stage: `chrome_no_response` · `download_timeout` ·
  `session_or_login_page` (the session wasn't signed in — the fix is a sign-in,
  not a retry loop).
- Verification is frontier-or-monitor-side: re-hash the pulled file and compare to
  the receipt. A receipt without a byte-exact re-check is a claim, not a proof.
