# SIGNA fractal seed derivation — canonical spec (companion to anchors Spec v0.2)

Status: SPEC OF RECORD, Dec 8, 2026 (Sentinel, on Seneca's fractal-seed
ruling via the desk). The seal's variable layer — strings, weave, radiance —
is fractal-generated from the document's running hash. This document fixes
HOW the hash becomes fractal parameters, so that any verifier holding the
doc_hash regenerates the identical figure at every zoom. It is the fractal
layer's export-freeze: implementations may differ in rendering, never in
derivation.

## 1. Seed input

- The seed input is the document's current **doc_hash** (64 lowercase hex
  chars) as defined by Spec v0.2 §B — the running hash after the latest
  chained signature.
- For a document with no chained signatures, the seed input is the
  **entry_hash** of the anchoring signature (Beam's existing fallback,
  adopted here as spec).
- The derivation version tag is `signa-fractal-1`. The tag is recorded with
  every seal build (in the seal-base anchor's facts, alongside the base
  digest) so a render is always pinned to the derivation that produced it.

## 2. Node-addressed derivation (the canonical rule)

The fractal is a tree of nodes. Every node has a **path**: the root is
`"0"`; a child appends `"/" + child_index` (child indices are 0-based
integers assigned in the generator's fixed branch order). Example paths:
`"0"`, `"0/2"`, `"0/2/1"`.

For a node at path P, its parameter block is:

    block(P) = SHA-256( seed_bytes || 0x1F || utf8("signa-fractal-1") || 0x1F || utf8(P) )

where seed_bytes is the 32 raw bytes of the seed input (hex-decoded).
The block is 32 bytes = eight unsigned 32-bit big-endian words
W0..W7, read in order. Each fractal parameter of the node is a named word
(or a defined combination) mapped by the parameter table in §3 — nothing
else may feed a parameter: no wall clock, no Math.random, no environment.

Because every node derives from (seed, path) alone:

- **Zoom determinism:** rendering deeper levels never changes shallower
  structure — a node's parameters do not depend on how much of the tree
  has been rendered, on traversal order, or on what any other node drew.
- **Verifiability:** a verifier regenerates any node, at any zoom, from
  the doc_hash and the path — no shared state, no PRNG to port. SHA-256
  is the only primitive (WebCrypto / hashlib / any standard library).

## 3. Parameter table (v1)

All mappings are integer-exact; ranges are closed. `lerp(w, lo, hi)` =
lo + (w mod (hi - lo + 1)) for integer parameters; for continuous
parameters, `unit(w)` = w / 2^32 and value = lo + unit(w) * (hi - lo).

| Word | Parameter            | Mapping                                   |
|------|----------------------|-------------------------------------------|
| W0   | branch count         | lerp(W0, 2, 5)                            |
| W1   | branch angle spread  | 15° + unit(W1) * 50°                      |
| W2   | length ratio         | 0.55 + unit(W2) * 0.25                    |
| W3   | string/weave density | lerp(W3, 3, 11) strands                   |
| W4   | weave phase          | unit(W4) * 2π                             |
| W5   | radiance intensity   | 0.35 + unit(W5) * 0.65                    |
| W6   | radiance hue drift   | (unit(W6) - 0.5) * 24° around the base hue|
| W7   | curl / turbulence    | (unit(W7) - 0.5) * 0.6                    |

The table is part of the version: changing any mapping, range, or word
assignment mints `signa-fractal-2`; v1 renders stay reproducible forever
under v1. The base wax + structure (Beam's anchored base build) is NOT
fractal-derived — it is the fixed master; only the variable layer
(strings / weave / radiance) derives under this spec.

## 4. Lineage

A document's fractal figure is a function of its doc_hash, and the
doc_hash changes with every chained signature (Spec v0.2 §B fold). The
figure therefore grows from the document's own history: genesis = the
document digest, each signature extends the lineage. Two documents with
different histories never share a figure; the same document at the same
signature count always renders the same figure, on any machine, at any
zoom.

## 5. Conflict check against Spec v0.2 as built

None. v0.2 defines how doc_hash is produced (the fold: SHA-256 hex of
prev_doc_hash + "|" + entry_hash, text form); this spec consumes doc_hash
as an opaque 32-byte input and defines only what is derived FROM it. The
one alignment note: the fold's genesis is the document's own digest, so
the fractal lineage starts at the document checksum — which is the
lineage-per-document framing in Seneca's ruling, not a deviation from it.
