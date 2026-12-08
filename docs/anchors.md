# Anchors — the GENNY Core signature ledger (SIGNA)

GENNY Core issues **anchors**: append-only, hash-chained records that a
fact — a signature, an approval — happened, attested by the surface where
it happened, at a stated time, over a stated document digest. The product
built on the ledger is **SIGNA**: the standard under which contracts are
sworn.

A signature on SIGNA is not a picture of ink. It is a position on a
ledger anyone can recompute.

## Try it — no account, no guide

- **Verify an anchor, free, in your browser:**
  [api.genny.site/verify](https://api.genny.site/verify) — paste any
  anchor code. A worked example, the platform's own proof anchor:
  [verify 9a0dcc19…](https://api.genny.site/verify/9a0dcc192eeb4f15f4b8caabec1369f0e2116fc6eccf16dd1df5e3aad630d3d7)
- **The public witness:** [`witness/`](../witness/README.md) in this
  repository — periodic checkpoints of the ledger's head hash and entry
  count, committed to this public repo. The ledger's head is on public
  record; its history cannot be quietly rewritten later.
- **The specs:** [Spec v0.2](anchors-spec-v0.2.md) (the current ledger
  rules) and [signa-fractal-1](signa-fractal-1.md) (how a document's
  seal figure derives from its running hash, reproducibly, for any
  verifier).

## How it works

- **One append-only chain.** Every entry carries the hash of the entry
  before it: `entry_hash = SHA-256(prev_head | canonical_entry)`. The
  first entry's `prev_head` is null. There is no update or delete API.
- **Surfaces attest; Core derives.** A consuming product (a "surface")
  holds a scoped, revocable credential and submits raw facts — signer,
  document digest, ceremony, time. Core derives the entry's binding
  (principal vs. attested-by-surface) itself; a surface cannot assert it.
  Core stores a hash of each credential, never the credential.
- **Documents the signer never uploads.** The document digest is computed
  where the document lives; Core never sees the file. What Core proves
  is existence, integrity, the attested signer, and time.
- **Per-document running hash (v0.2).** A document's signatures can chain
  against the document itself: genesis is the document's own checksum,
  and each further signature folds in —
  `doc_hash = SHA-256(prev_doc_hash | entry_hash)` — returning the new
  running hash and its sequence number. The document's seal derives from
  its current running hash, so the seal's state changes as signatures
  accumulate. A stale starting hash is refused (409); the chain cannot
  fork quietly.
- **Algorithm agility (v0.2).** Every entry carries its hash algorithm.
  A root-only *checkpoint* entry can move the chain to a stronger
  algorithm; entries before the checkpoint keep verifying under theirs.
  The production chain has already crossed SHA-256 → SHA-512 → SHA-256
  in a live drill, with both checkpoints on the ledger.
- **Two verify forms.** A credentialed read returns the full record plus
  Core's verdict (hash recompute, linkage, current head, chain
  algorithm, document state). A public read returns the minimal record —
  kind, surface, signer name and role, document title, times, verdict —
  and **never an amount**.
- **Mirrored and recomputed.** The ledger is exported through a
  root-gated feed and mirrored off-host, where the full chain is
  recomputed from genesis on every sync and compared against Core's
  head. A mismatch is reported, never repaired silently.

## Status

Operating, not promised. The first consuming surface — a construction
job desk — anchors real signatures and approvals today (its first real
entry is seq 3 on the ledger, behind two honestly-labelled proof
entries). The public verify page is live; the witness log in this repo
began December 8, 2026.

One boundary, stated as plainly in the code as here: an external
public-blockchain crossing for the ledger is **designed, chain unnamed,
and not operating**. Core's hash-chained ledger is the operating
authority. The seal proves existence, integrity, an attested signer,
and time — it is not marketed as a qualified electronic signature.

## Lineage

Spec v0.1 (December 7, 2026) defined the ledger: scoped credentials,
the two anchor kinds (signature, approve), idempotent issue with
conflict refusal, the two verify forms, backfill in original signing
time. Spec v0.2 (December 8, 2026) added the per-document running hash,
the algorithm-agility checkpoint, and froze the export format the
mirrors consume. Both were built, deployed, and proven against the
production API the day they were specified.
