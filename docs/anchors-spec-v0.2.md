# GENNY Core Anchors — Spec v0.2 (Sentinel, Dec 8, 2026)

Decided at the desk Dec 8, 2026: v0.2 builds WITH BOTH the algorithm-agility
checkpoint bridge and the per-document running-hash rule (Seneca's own
composition). The export feed (shipped Dec 8) is the third item: its format
freezes as the mirror format of record. Nothing in v0.2 rewrites history;
every change is an append or a stricter issue rule. v0.1 entries stay valid
forever under their original rules.

## A. Algorithm agility — the checkpoint bridge

- Every entry carries `alg` (string). All v0.1 entries are `sha256`,
  synthesized at read/export time — no storage migration, ever.
- Supported registry (WebCrypto-native only): `sha256`, `sha384`, `sha512`.
  An entry's hash is SHA-<alg>(prev_head | canonical) using ITS alg; the
  canonical form includes the alg value.
- New kind `checkpoint`, issuable ONLY through the root admin path
  (POST /v1/admin/anchors/checkpoint), surface `genny-core`. Facts:
  {prior_head, prior_alg, new_alg}. The checkpoint entry's own hash is
  computed under new_alg over (prior_head | canonical). prior_head must
  equal the current head or the call is refused 409.
- After a checkpoint, new issues chain under new_alg. Verify walks entries,
  switching primitive at the checkpoint. Verdicts gain `chain_alg` (the
  alg of the head entry).
- The destination primitive is chosen when the day comes, not now. The
  bridge is the provision.

## B. Per-document running hash (Seneca's composition)

- The document has a checksum: H0 = subject.doc_digest_sha256.
- A signature issue MAY carry `facts.doc_chain = {prev_doc_hash}`.
  Opt-in per issue: issues without it behave exactly as v0.1 (the live
  desk never breaks; adoption is the desk adding one field).
- Core keeps doc_heads keyed by (surface, doc_id): {doc_hash, last_anchor_id,
  sig_count}.
- Rules, enforced at issue:
  - No doc head exists: prev_doc_hash MUST equal H0 (the doc digest),
    else 409 anchor_doc_chain_genesis_mismatch.
  - A doc head exists: prev_doc_hash MUST equal the current doc_hash,
    else 409 anchor_doc_chain_conflict. A forked or stale document state
    cannot be anchored silently.
  - On success: new_doc_hash = SHA-256(prev_doc_hash | entry_hash) —
    the document's new state folds its previous state and this
    signature's own ledger hash. (Always SHA-256 for the doc fold in
    v0.2, independent of the chain alg; the fold's primitive is a spec
    constant, revisited only by a future amendment.)
- The issue response gains `doc_hash` (the new running hash) and
  `doc_seq` (1-based count of chained signatures on the document).
- Verify (credentialed AND public) of a chained signature gains
  {doc_hash, doc_seq}. The seal derives from doc_hash when present
  (the document's current state — the visual changes as signatures
  accumulate), else from entry_hash as in v0.1. Face work is Beam's;
  Core supplies both values.
- New read: GET /v1/anchors/doc/<surface>/<doc_id> (credentialed, own
  surface only) returns the document's chained signatures in order:
  anchor_id, doc_hash, doc_seq, signer, occurred_at. The public verify
  page can render a document's chain by walking public per-anchor
  records; no new public endpoint in v0.2.

## C. Export format freeze

- The Dec 8 export shape is mirror format v1. v0.2 entries export with
  `alg` and (when chained) `doc_hash`/`doc_seq` added; legacy entries
  export with alg synthesized. Mirrors recompute each entry under its
  own alg and the doc fold where present.

## Battery (v0.2 proof, extends the 26-check v0.1 battery)

1. All v0.1 checks still pass against legacy entries (verify + public).
2. Doc chain: sig1 genesis (prev = digest) 201, response doc_seq 1;
   sig2 (prev = doc_hash 1) 201, doc_seq 2; sig3 with sig1's hash
   (stale) → 409 conflict; sig on a fresh doc with prev != digest →
   409 genesis mismatch; unchained signature still issues as v0.1.
3. Doc read returns the chain in order with matching hashes.
4. Checkpoint: root checkpoint sha256 → sha512 201 (entry under sha512);
   issue after checkpoint chains under sha512; verify across the seam
   passes (hash + linkage); checkpoint with stale prior_head → 409;
   surface credential attempting checkpoint → 401/403 (admin path only).
5. Export carries alg + doc fields; the Mac mirror (puller updated in
   the same pass) recomputes the whole chain incl. the seam → OK.

## Rollout

Spec → build → battery against staging discipline (test surface) →
deploy → auth-watch rebaseline → Beam adopts doc_chain on the desk's
next wiring pass (contract note sent to Beam with this spec).
Production entries are never used as test fixtures beyond reads.

---

## Companion spec (Dec 8, 2026)

The fractal seed derivation for the seal's variable layer is specified in
`anchors-spec-fractal-seed.md` (version tag `signa-fractal-1`): every
fractal node derives from SHA-256(seed_bytes ‖ path) with a fixed
parameter table, so any verifier holding the doc_hash regenerates the
identical figure at every zoom. No conflict with this spec — v0.2
produces doc_hash; the fractal spec consumes it.
