# Anchor ledger witness

This directory witnesses GENNY Core's append-only anchor ledger from
outside Core's own control plane.

- `anchor-ledger.json` — the current checkpoint: the ledger's head hash,
  its entry count, and when the checkpoint was taken.
- `anchor-ledger-log.jsonl` — one line per checkpoint, appended in order;
  the git history of this directory is the checkpoint sequence.

A checkpoint carries no facts, no amounts, and no signer data — only the
head hash and the count. Its purpose is simple: the head of the ledger is
on public record, so the ledger's history cannot be quietly rewritten
later. Any anchor can be checked by anyone, free, at
`https://api.genny.site/verify/<anchor-code>`, and the ledger itself is
mirrored off-host, where the full chain is recomputed from genesis on
every sync and compared against Core's head.

Checkpoints are posted when the head moves materially. The witness began
December 8, 2026, at 15 entries.
