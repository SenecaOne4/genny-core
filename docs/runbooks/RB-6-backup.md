# RB-6 — BACKUP & RESTORE (the gap was: there wasn't one)

**Lives:** Mac · **Closes audit gap G-11** · Paper twin: RB-7 (design note, plan only)

## What gets backed up
`~/.genny` (habitats, qualification, training) · `~/genevieve` (canon, ingest,
memory, staging) · `~/microtrain` (datasets, adapters, venv may be skipped — it
rebuilds) · `~/duplicates` (charters, evidence, standing configs) ·
`~/fleet-view` + `~/lead-sentry` profile is EXCLUDED (a browser profile is a live
session; re-create it by sign-in, never by copy).

## The backup (one command, runnable by hand or launchd)
```
STAMP=$(date +%Y%m%d-%H%M)
DEST=~/genny-backups/$STAMP
mkdir -p "$DEST"
tar -czf "$DEST/genny-trees.tgz" -C /Users/seneca .genny genevieve microtrain duplicates fleet-view
shasum -a 256 "$DEST/genny-trees.tgz" > "$DEST/SHA256"
```
Keep the last ~8 stamps; older ones are deletable by hand. Suggested cadence:
weekly, plus one stamp immediately before any habitat module install.

## Sensitivity — read before copying anything anywhere
`~/.genny/habitats/local-ollama/privacy-qualification.json` carries the gate's probe
token, and the habitat tree carries session material from normal-mode work. A backup
archive is therefore SENSITIVE: it stays on Seneca's machines or his own storage.
Never upload it to a third-party host without his explicit word naming the service.

## Restore (to a scratch dir first — never over the live trees)
```
mkdir -p /tmp/genny-restore && tar -xzf ~/genny-backups/<STAMP>/genny-trees.tgz -C /tmp/genny-restore
shasum -a 256 -c ~/genny-backups/<STAMP>/SHA256   # run inside the backup dir
```
Verify the hash, inspect the restored trees, and only then copy individual pieces
into place (a module file, a canon file) — wholesale overwrite of a live tree is a
Seneca decision, not a restore step.

## Cold-run acceptance
One backup + one restore-to-scratch + hash verify, run from this document alone.
