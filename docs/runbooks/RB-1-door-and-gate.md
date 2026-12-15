# RB-1 — DOOR & GATE OPERATIONS (serving Genevieve, qualifying models)

**Lives:** Mac, `~/.genny/habitats/local-ollama/` · **Closes audit gaps G-1, G-2, G-12**

## Serving
- Service: launchd `ai.genny.habitat.local-ollama`; port **18889** (habitat + Quick
  Door at `/quick` and `/`); the module is `genny_privacy_v1.py` in the habitat dir.
- Restart: `launchctl kickstart -k gui/501/ai.genny.habitat.local-ollama`.
- Proof a restart happened: `GET http://127.0.0.1:18889/api/privacy/info` — the `epoch`
  value changes every process start. An unchanged epoch = the restart did not happen,
  whatever the command said.
- Config: the habitat's own config file (model, keep_alive). The model switch is the
  settings route, never a hand edit: `POST /api/settings {"model": "<name>"}` —
  it validates the model is installed and persists atomically.

## The privacy gate (what the module enforces)
- A private turn is authorized only when the model's LIVE digest (from Ollama
  `/api/tags`) equals the digest recorded in `privacy-qualification.json` under
  `qualified_models`. Digest changed → refusal
  `qualified_digest_changed_seneca_decision_required` (503) — a hard stop by design:
  a changed model is a Seneca decision, never an automatic re-qualification.
- Model absent from `/api/tags` → `installed_local_model_required` (400).
- Every authorization decision is appended to `privacy-verifications.jsonl` beside the
  module — read it to see why a turn was refused (`decision`, `reason` fields).
- Private sessions: in-memory only, 30-minute idle expiry, max 24; history is never
  replayed to a refreshed browser and never persisted. Normal sessions persist through
  the habitat's own store and auto-drop at end (RB-2).

## Qualify a model (the drill — also the cold-run acceptance for this runbook)
1. Confirm the model is installed: `GET http://127.0.0.1:11434/api/tags`.
2. Read its digest from the same response.
3. Back up `privacy-qualification.json` (`.bak-<date>-<reason>`).
4. Add `qualified_models["<model>:latest"] = "<digest>"`; keep `qualified: true`.
5. Restart the habitat (above) and make one private turn; then check
   `privacy-verifications.jsonl` for `allow / digest_match_live`.
**Rollback of a qualification:** restore the backup (or delete the entry) + restart.

## Refusal codes an operator will meet
`private_qualification_required` (gate file missing/unqualified) ·
`model_requires_private_qualification` (model not in the map) ·
`qualified_digest_changed_seneca_decision_required` (digest moved — STOP, Seneca's
call) · `installed_local_model_required` (not in Ollama) · `local_runtime_required`
(engine not the local Ollama) · `verified_local_model_required` (model not a local
GGUF) · `runtime_request_failed` (the engine errored mid-turn; the page falls back to
the main session and SAYS SO on the page — that fallback is designed behavior).

## §Sync (G-12)
After ANY install to the live module, copy the live file into this repo
(`habitat/genny_privacy_v1.py`) in the same pass and verify by byte-compare. The repo
copy lagging the live build is a named gap whenever it is found.
