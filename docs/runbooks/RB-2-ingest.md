# RB-2 — INGEST (how a conversation becomes Genevieve's memory material)

**Lives:** Mac, `~/genevieve/` · **Cold-run candidate #1** (per the Dec 15, 2026 audit)

## The path, whole
A conversation reaches the pipeline in exactly three ways:
1. **Auto-drop (normal-mode door sessions):** the privacy module writes the session's
   transcript to `~/genevieve/ingest/chats/chat_<unixtime>.txt` when the session ends —
   at close, at a mode switch, and at idle expiry. Automatic; nothing to run.
2. **Manual drop (any other conversation):** pipe or paste the transcript into
   `~/genevieve/drop_chat.sh` (it writes the same `chat_<unixtime>.txt` shape).
3. **Private sessions: NEVER.** Private means nothing persists. A private transcript
   found in the drop directory is an incident to report, never data to ingest.

## Drop format
Labeled plain text, one block per turn, blank line between turns:
```
Seneca: <his words>

Genevieve: <her words>
```
Speaker aliases the ingester understands: user/you/seneca/human/operator → user;
assistant/chatgpt/gpt → assistant; genevieve → genevieve; system; tool.

## Steps
1. Confirm the drop exists: `ls -lt ~/genevieve/ingest/chats | head` — the newest
   `chat_*.txt` is the input. Read it once, whole: if anything in it is a private-mode
   conversation, STOP and report (see above).
2. Run the ingester. **Working invocation (written back Dec 15, 2026, per the
   cold-run duty — first used for the landscape-research feed):**
   `python3 ~/genevieve/ingest_chats.py --root /Users/seneca/genevieve`
   (the only argument is --root; it scans the whole corpus including
   ingest/chats and writes its run under staging/reports/chat_ingest_<stamp>/).
3. Review the output: `python3 ~/genevieve/review_latest_ingest.py` — read what the
   ingest extracted (decisions, intents, canon candidates) and check it against the
   source transcript. Ingest output is a proposal, not canon.
4. Anything destined for training goes to RB-3 (curation). Anything destined for canon
   goes through §Canon below. Everything else stays as ingest records.

## Verification
- The drop file's turn count matches the ingester's processed count.
- `review_latest_ingest.py` output names material actually present in the transcript —
  nothing invented, nothing from a different session.

## §Canon
Canon is `~/genevieve/canon/` — her durable identity and operator files. Rules:
- Canon files change only with **Seneca's approval** (identity-level changes always;
  no workflow in this runbook set loosens that).
- A canon change is a file edit + a note of what changed and when, in the file's own
  history or the operator's filing. There is no canon "deploy."
- The fleet's pair-watch duplicate inventories canon every 6 h; a canon change shows
  up there as evidence the monitor attests.

## Rollback
Ingest is additive records; a bad ingest is removed by deleting its derived records
(the ingest output names its sources). Canon edits roll back by restoring the prior
file content — keep the pre-edit copy beside the edit until the change is attested.
