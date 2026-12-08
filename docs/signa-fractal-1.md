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

## 6. The border family — Amendment A1 (Dec 8, 2026, Seneca's interweave ruling)

Seneca's ruling: when the seal strikes, its filaments come out, touch the
page's border, and interweave with it — the border's guilloche lines are
the SAME UNBROKEN LINES as the seal's, the filament colors running through
the page. The border is one derivation with the seal, not furniture drawn
around it; an unsigned document carries NO border (plain-paper doctrine —
the border is seal-born).

A1 is ADDITIVE: §§2–3 are untouched. Border nodes live in a disjoint path
family — `"b"` and `"b/<k>"` — which can never collide with tree paths
(they begin `0`). Same seed, same block() function, same word discipline.

### 6.1 Frame geometry (page space)

The page is a rectangle of width W and height H in the renderer's units.

- Frame center-line: the rectangle inset by `0.045 × W` from every edge.
- Band depth: `D = 0.028 × W`. Guilloche lines oscillate inside the band
  around the center-line.
- Perimeter parameter `t ∈ [0, 1)`: arc length along the center-line
  rectangle, starting at its top-left corner, proceeding clockwise
  (top edge left→right, right edge down, bottom edge right→left, left
  edge up). A line's point at `t` is the center-line point displaced along
  the local outward normal by the line's offset at `t`. Every border line
  is CLOSED (t wraps) — one unbroken line around the page.

### 6.2 Line derivation

Line count from block("b"): `L = lerp(W0, 5, 8)` lines, k = 0..L−1,
each from block("b/" + k):

| Word | Parameter | Mapping |
|------|-----------|---------|
| W1 | mean offset in band | (unit(W1) − 0.5) × D × 0.55 |
| W2 | phase direction | +1 if W2 even, −1 if W2 odd |
| W3 | undulations per circuit | lerp(W3, 24, 40) |
| W4 | phase | unit(W4) × 2π |
| W5 | amplitude; radiance | A = (0.30 + 0.70 × unit(W5)) × D × 0.30; radiance per §3 |
| W6 | hue drift | (unit(W6) − 0.5) × 24° around the filament base hue |

Offset of line k at t:
`off_k(t) = mean_k + A_k × sin(dir_k × 2π × M_k × t + φ_k)`.

### 6.3 The interweave (seal → border continuity)

The seal is placed in page space: center C, radius R (the signer's
placement; the derivation consumes it). In seal space the tree renders
upright, root at C, root length `0.40 × R`, root angle −90°.

For each depth-1 branch i (path `"0/i"`), let E_i be its endpoint and
θ_i its terminal direction (the direction of its final curve segment).
The CONTINUATION is the ray from E_i along θ_i, extended until it meets
the frame center-line rectangle at point M_i, with perimeter parameter
t_i. On arrival the filament JOINS the border: let k* be the border line
whose offset at t_i is nearest zero (the center-line). The filament is
drawn continuing along line k*'s own curve for exactly one undulation —
t from t_i to t_i + 1/M_k* — in the filament's depth-1 color and width,
over the line's base rendering. The filament's color thus runs into the
border system at a derived point, on a derived line, for a derived span:
the border is the seal's linework continued, and a copier must reproduce
the whole derivation — seed, tree, frame, and joins — to fake it.

### 6.4 Presentation law (verify surface)

The performance shows the derivation in its own order: the figure grows
from the seal's heart; the continuations run out to the frame; the border
lines complete as the filaments arrive. Before the seal strikes — and on
any unsealed document — there is no border, no filament, no emblem:
plain paper.

### Amendment A5 — the join, amended by the signer's ruling (Dec 8, 2026)

Seneca ruled the §6.3 ride-along join a non-connection: "the weaving
in and out on the borders has to be the true connection." Desk v178
(live) builds, and this amendment adopts for every surface: from the
meeting point M_i the filament runs along the band for TWO
undulations of k* (superseding §6.3's one-undulation span), its offset
oscillating across the band — sine, amplitude 0.46 × band depth D,
phase-locked to k*'s direction, undulation count, and phase rhythm —
so the filament CROSSES the circuits in turn. Crossings alternate
over/under by perimeter order; at an under-crossing the circuit's own
arc (±0.35 of its undulation around the crossing) is re-stroked over
the filament in the circuit's ink. Identical construction on the
document and in the placement preview. The DERIVATION is untouched —
families, blocks, meeting point, and the k* choice stand as §§6/8 fix
them; the weave is the join's rendering, downstream of the table,
presentation-class in §6.5's sense. (§6.3's original letter stands in
its section as history; this amendment governs.)

## 7. The orbit family — Amendment A2 (Dec 8, 2026, Seneca's Buddhabrot ruling)

Seneca's ruling: the growth's DRAWING as a branching tree is rejected —
three times killed. The figure of record is an ORBIT-DENSITY render
(Buddhabrot class): dense, luminous, volumetric, in the seal's own inks.
The derivation discipline is unchanged (seed + path + block); A2 adds the
orbit path family `"o/<i>"` and supersedes §6.3's continuation SOURCE
(the join rule — line k*, one undulation, filament color — is unchanged).

### 7.1 Candidate stream

Slot i (i = 0, 1, 2, …) contributes four candidate constants from
block("o/" + i), word pairs (W0,W1), (W2,W3), (W4,W5), (W6,W7):

    cx = −1.75 + unit(wa) × 2.2
    cy = −1.05 + unit(wb) × 2.1

A candidate is KEPT when its Mandelbrot orbit (z₀ = 0, z ← z² + c) escapes
(|z|² > 4) at iteration e with 8 ≤ e ≤ 300. Slots run in order until 1500
orbits are kept. Each kept orbit plots its iterates from iteration 1,
capped at 110 points, and is accumulated together with its conjugate
orbit (the set is conjugate-symmetric; the mirror is equally a sample).

### 7.2 Channels

By escape iteration: e < 45 → cyan · 45 ≤ e < 110 → violet · e ≥ 110 →
green — the seal's own guilloche inks, accumulated as separate density
channels and tonemapped per channel (density becomes light; where the
channels saturate together the figure whites at the core). Placement:
the plane window [−2.05, 0.7] × [−1.25, 1.25] maps onto the seal disc,
aspect preserved — a presentation constant, identical on every surface
that renders the figure at seal scale.

### 7.3 Continuations (superseding §6.3's source)

The continuation filaments are the first L kept orbits in slot order
(L = the §6.2 line count). Each filament's direction is its orbit's exit
direction: the angle of the final iterate, in page space, measured from
the figure's center. The ray runs from the figure's edge along that
direction to the frame center-line; the §6.3 join (nearest-offset line
k*, one undulation, the filament's channel color) applies unchanged.

### 7.4 Standing of the tree

§§2–3 remain the derivation for node-addressed elements. The tree as a
DRAWN FIGURE is retired on SIGNA surfaces: no surface renders the growth
as branching lines. What grows is the density figure; what reaches the
border is the filaments; what completes is the border — one derivation,
three acts.

## 8. The wiring — Amendment A3 (Dec 8, 2026, Seneca's settled law; SUPERSEDES §7)

Seneca's correction, final form: the Buddha framing is withdrawn (it was
an example, not a spec). The seed is only the means; it is judged by one
criterion — the GUILLOCHE it produces must be beautiful, and the beauty
standard is the master artwork's own deep concentric wiring. §7's orbit
family is withdrawn (it shipped on the verify page for under an hour as
v0.13; no document ever carried it). The growth is THREE ACTS, one
derivation:

### 8.1 Act 1 — the wiring (family "g")

Concentric woven bands blooming from the center outward. Bands:
`B = 4 + (W0 of block("g") mod 2)`. Band b: center radius
`Rb = 34 + 19b` (seal units, center = the seal's heart, disc radius 130);
lines `Lb = lerp(W0, 5, 9)` from block("g/<b>"); undulations
`M = lerp(W3, 42, 83)`; band phase φ₀ = unit(W4) × 2π. Line j, from
block("g/<b>/<j>"): amplitude `A = (0.35 + 0.65 × unit(W5)) × 6.2`;
phase `φj = φ₀ + j × (2π/Lb) + unit(W4) × 0.6` (the even interleave is
the weave); the line is the closed curve
`r(θ) = Rb + A × sin(Mθ + φj)`. Color: the band's ink from the seal's
palette (green → teal → violet → blue → cyan, inner to outer); hairline
widths and radiance from the line's words; a blurred under-copy is the
bloom. Bands form in order, center out — the settled state is the seal's
full concentric wiring, continuous with the master beneath it.

### 8.2 Act 2 — the corona (family "c")

At the wiring's edge the growth thins to its extremities: 
`N = 90 + (W1 of block("c") mod 40)` spider filaments. Filament i, from
block("c/<i>"): angle = unit(W0) × 2π; start radius 110 + unit(W1) × 12;
ink = the channel palette by W2 mod 3; curl = (unit(W7) − 0.5) × 14;
radiance from W5. Each filament is a hairline (the thinnest, dimmest
register) running from the outer band's rim to an ACTUAL END POINT: its
meeting point with the frame, where it joins border line k* under the
§6.3 rule and ends ON that line's curve. The filament's path is the
quadratic Bézier from its start point S to its end point E whose
control point is midpoint(S, E) + perp × curl, where perp is the unit
perpendicular of (E − S) and curl is in seal units (the curve's own
deviation is ≈ curl/2 — a gentle bow, as built in the verify renderer;
confirmed against Beam's degrees reading Dec 8, 2026: the text stands
as units, not degrees).

### 8.3 Act 3 — the border forms from the ends

The §6 border lines are drawn in 48 perimeter segments per line. A
segment lights when a corona filament lands in its perimeter window;
segments no filament reaches complete in a final sweep, in perimeter
order. The borderline's fullness is therefore made of the filaments
arriving — dense concentric beauty at the heart, thinning outward to
the faintest colored ends, and the ends gather as the border.

§6.4's presentation law is amended accordingly (the tree wording in
§6.3–6.4 is read under A3: continuations are the corona filaments of
§8.2, whose source supersedes the tree endpoints and the orbit exits
alike).

### 8.4 Amendment A6 — the guilloche strand + the resolved endpoint
(Dec 8, 2026, Seneca's video review; desk v185 built it)

1. THE GUILLOCHE STRAND. The near-straight corona filaments stood
   convicted by the signer's eye as spokes — "those need to be the
   guilloche filaments that are coming off of the seal." The filament
   remains the quadratic Bézier S → E (control by the W7 curl as in
   §8.2), now SAMPLED at 17 points; each sample is offset along the
   Bézier's LOCAL NORMAL by

     o(t) = AU · sin(2π · U · t + PHI) · sin(πt)^0.8

   with U = 2 + (W6 mod 3) undulations, AU = (0.35 + 0.65 · unit(W5))
   × 6.0 seal units of amplitude, PHI = unit(W4) · 2π — words of
   block("c/<i>") the family had not used. The sin(πt)^0.8 envelope
   keeps both endpoints exact: the strand leaves the rim at S and
   arrives at E undisturbed, waving between. The local normal reads
   n(t) = (−B′y, B′x) / |B′| for the Bézier derivative B′ (the desk
   confirms its build's sign against this line; the struck render is
   the document of record). The 17 samples are the derivation; the
   strand is DRAWN as a smooth curve through them — straight
   segments alias the wave into angular zigzags at U = 4 (four
   samples per cycle), convicted by the verify page's own visual
   proof Dec 8, 2026; the performance interpolates (Catmull-Rom)
   from Core v0.29. Interpolation is presentation; the samples are
   the record. Sharpened the same day, after a second visual proof
   convicted the interpolated 17-point strand as still sawtooth:
   at U = 4 the SAMPLES THEMSELVES are a triangle wave — no
   interpolation recovers a sine from four samples per cycle. The
   strand of record is the CONTINUOUS offset curve o(t); sampling
   density is rendering, and the verify performance samples at 65
   points from Core v0.30. A renderer that samples at 17 draws a
   different, aliased figure from the same derivation — the
   curve, not the sample count, is what the spec binds.
   A6.1 (PROPOSED Dec 8, 2026, Sentinel; the verify performance
   adopts it as presentation from Core v0.32; the desk's
   confirmation makes it spec): THE AMPLITUDE IS CHORD-RELATIVE —
   AU_eff = AU × (chord / 130), chord = |E − S|. A6's absolute 6.0
   was written against the desk's geometry, where the run from
   seal to border is ~130 units. On the verify emblem the frame
   hugs the seal and the run is 15–70 units, so the same absolute
   amplitude approaches its own wavelength and the wave scribbles:
   measured on the drill seed, per-sample turning angles of
   19–72° under the absolute form (72° = a lightning kink), against
   3–15° chord-relative — and the one long-chord filament (74.8)
   was already smooth under both, exactly the mixed character
   three visual proofs reported. The derived words (U, AU, PHI)
   are unchanged; the RATIO of amplitude to run is the invariant
   that travels between surfaces. If the desk's construction
   differs, its struck render governs and this note is corrected
   to it.
2. THE ENDPOINT RESOLVES IN THE BORDER. In the signer's words,
   filaments connect "to their endpoints that are mathematically
   derived in the border — or mathematically resolved in the
   border." E is no longer the centre-ray's meeting with the frame
   centre-line rectangle: the arrival parameter t_i still derives
   from that meeting, and k* still selects as the circuit whose
   offset is nearest zero at t_i — but the endpoint IS the circuit's
   own point: E = bpoint(t_i) + normal(t_i) · bOff(k*, t_i). The A5
   weave continues from that same point. §8.2's "ends ON that line's
   curve" is now literal. Join population unchanged.
   Both changes ride the desk's struck render AND its live preview
   identically (what he drags is what strikes, in geometry too); the
   verify performance conforms — the same strands from the same
   record, or recognition fails.

## 10. Amendment A4 — signer settings (Dec 8, 2026, Seneca's settings)

Seneca added two signer settings — FILAMENT DENSITY and BORDER
FILAMENT DENSITY — joining the signer-settings gate set (placement,
size, seal-center opacity, filament opacity): "these dynamics make it
a real human considered seal — a true signa." Ruled at Sentinel's
chair, the same day:

A signer setting is an INPUT to the derivation — chosen by the signer
before the strike and recorded in the anchored record — never a render
knob turned afterward. A knob turned later would let one record
present different figures, and the figure would stop being evidence.

- RECORDING: when a signer chooses densities, the issuing signature's
  facts carry `facts.settings = {filament_density, border_density}`.
  The facts sit inside the entry hash, so the settings are as
  tamper-evident as the signer name; the doc_hash fold is unchanged.
- DERIVATION (as built, desk v181 — the EXACT-COUNT form of the
  original ruling governs): the densities ARE the counts —
  filament_density ∈ [5, 400] is the corona count itself (block
  ("c")'s W1 remainder retired for the count; it still shapes start
  radii), border_density ∈ [3, 14] is the border line count (§6.1's
  lerp retired for the count). Every per-member derivation stands as
  before. At Place-open the desk's sliders initialize to the
  document's own derived counts, so an untouched density records the
  derived figure — the legacy look is the default path, and any
  change is the signer's deliberate count. A settings-carrying record
  reads its counts from the record (desk keys place_fd / place_bd,
  mirrored in facts.settings at the strike); a record without them
  derives under the original rules forever.
- THE ONE-HOUR SCALAR ERA (history): desk v180 (one hour, no prod
  strike) built multiplier scalars instead — fd ∈ [0.4, 1.6],
  bd ∈ [0.5, 1.5], N = clamp(round(N0 × fd), 24, 220),
  L = clamp(round(L0 × bd), 4, 10), first-N population, identity at
  fd = bd = 1. Superseded entire by v181. Renderers discriminate
  eras on the record's own values: a value at or above the count
  discriminator (fd ≥ 5 / bd ≥ 3) reads as a count; a value in
  scalar range reads as a scalar — so no record ever renders
  differently from how it was struck (the scalar era produced
  replica strikes at most).
- BOUNDS: filament_density ∈ [5, 400], border_density ∈ [3, 14],
  enforced by the issuing surface at the controls and at the write,
  so a malformed record cannot exist from the desk's ops. (A Core- or
  handler-side 400 to a malformed non-desk caller is a logged
  follow-on at the desk, not a pre-strike requirement — Sentinel's
  ruling, Dec 8, 2026: Core does not interpret facts beyond the
  doc_chain by design; the issuing surface's enforcement is the
  control of record while it is the only issuer.)
- BOUNDS SET BY THE SIGNER'S HAND (Dec 8, 2026, 12:13 EST live test,
  desk v183 conformed): "The filaments should be the number of
  filaments that are shooting out — tons of them, overcrowding the
  page to almost an unreadable network at the max, and just maybe
  four to six, very few filaments at the least, but still filaments
  there nonetheless." A4's original bounds (40–200 / 4–12)
  contradicted his minimum and were withdrawn; Sentinel's interim
  reconciliation from the relayed words ([4, 600] / [4, 12]) is in
  turn SUPERSEDED by the live test's own figures, which govern:
  filaments 5–400, border 3–14. The floor is never zero (a record
  with no corona is not a sparse seal, it is a missing one; the
  border's fullness and the interweave presuppose filaments exist),
  and no evidence reason supports a higher floor — a sparse figure
  is still fully derived and independently recomputed per filament,
  so verification does not weaken as the count falls. Renderer
  discriminators read fd ≥ 5 / bd ≥ 3 as counts (the v180 scalar era
  reads below that, as before). The count the signer sees is the
  count there is.
- VERIFY-SIDE CONSEQUENCE (Sentinel): the verify figure must match
  the struck document's, or recognition fails — so the public anchor
  record carries the two density values (settings {fd, bd}) when
  present in facts, and the verify performance applies the same
  rules INCLUDING the era discrimination. The remaining settings
  stay off the public record (presentation-class, desk-record
  territory). Core v0.18 carried the scalar form; v0.20 carries the
  exact-count form with era discrimination.
- LEGACY: records without facts.settings — everything anchored before
  this amendment — derive under the original rules forever. The rule
  is keyed on the record's own facts (the alg-agility pattern of Spec
  v0.2), so signa-fractal-1 is not re-minted.
- CLASSES: densities are DERIVATION-class (they change the figure).
  Seal-center opacity and filament opacity are PRESENTATION-class —
  a surface may record them in facts.settings as part of the
  considered seal, and verifiers may honor or normalize them without
  breaking conformance. Placement and size are the document's own
  geometry, already surface facts.

### Settings bound at the strike (Dec 8, 2026, desk v178)

Beyond the two densities, the desk binds the signer's FULL settings
set into the signature anchor's facts.settings at the strike:
placement, size, seal-center opacity, filament opacity, and four
border scalars — opacity, color-spread (on the hue drift), brightness,
shimmer energy. Seneca's words: "when it hashes on the seal, it's set
and it's done." The desk's own record remains the render source; the
anchor's facts are the COMMITMENT — presentation-class values recorded
in facts are commitments of record even where a verifier may
normalize their rendering. No Core change: the facts canonicalize as
issued. First live exercise: his strike on the Gavin letter.

Two more settings joined the set from the signer's 12:30 direction:
UV_INTENSITY, the hold-to-the-light strength (0.3–1.6), and
SEAL_TEXT, the signer's editable lines around the seal (two lines) —
both riding facts.settings under those keys, sealed the same way.
The verify page's signing scene surfaces the whole set as the
signer's choices (Core v0.23–v0.28): placement, size, opacities, the
density counts, the hold-to-the-light strength, and the words
around his seal.

### 10.1 Parameters of record + the signer's gate (Dec 8, 2026)

Per Seneca's ruling (Dec 8, 2026, 11:46 EST; desk v176), the desk's
placement record carries three signer-set presentation parameters,
persisted per signature and honored by the struck render:
place_scale ∈ [0.6, 1.6] (the seal's size) · place_opacity ∈ [0.35, 1]
(the SEAL CENTER — applied to the master layer only) · place_fo ∈
[0.2, 1.6] (the FILAMENTS — the corona's field scalar and the seal
rays' group opacity). All three are presentation scalars in §6.5's
sense; no derivation input moves. If the verify surface ever renders a
desk document's figure, these are the parameters of record for what
the signer set; the desk's payloads carry them on every area.

THE SIGNER'S GATE (doctrine, same ruling): nothing anchors for a
signer who has not seen the signature placed. Seneca closed the
Williams backfill himself on exactly that ground (reported by Beam,
Dec 8, 2026) — the backfill's park is therefore not a scheduling hold:
each signature anchors only after its signer has seen it placed.

## Roadmap — future upgrades (recorded Dec 8, 2026, 11:49 EST, Seneca)

Future roadmap, NOT a build order; the current gate work stands
unchanged. Recorded so future work finds them where the spec lives.
Beam holds the same list for the desk/product side.

1. RECTANGULAR SEALS — future seals present in rectangular form
   alongside the round.
2. EDITABLE INFORMATION AROUND THE SEAL — the signer can change the
   information carried around the seal for a different use (his
   example: "say I want to add a different license number for
   something else").
3. DIFFERENT GEOMETRIC SHAPES AS THE CENTER — the seal's center
   geometry varies, beyond the current opal disc.
4. THIRD-DIMENSIONAL FILAMENTS — the filaments weave IN AND OUT of
   the two-dimensional document as they run to the border: a 3D effect
   on a flat page, whose depth reads through the filaments'
   BRIGHTNESSES (the over/under read rides on brightness).

## 9. Annex — desk-surface combination of record (Beam v168, Dec 8, 2026)

Ruled at Sentinel's chair (Dec 8, 2026): Beam's interweave construction,
live on the Lux desk from v168, is recorded here as a DESK-SURFACE
COMBINATION OF RECORD — not the canonical border derivation (which
remains §6 + §8). It is deterministic from (doc_hash, path) plus the
desk's page geometry, and this annex preserves it so every desk-issued
document remains verifiable forever. Canonical status is revisited only
by a future amendment (A4 or a fractal-2 mint), spec first, renders
after — two derivations are never both canonical.

Construction (Beam's report, verbatim substance): on a signed document,
the seal's strings continue unbroken into the frame band and weave along
it. All parameters come from the string node's own block (paths as
shipped: page gen1 "0/0".."0/169", gen2 "0/170".."0/339"). Page geometry
(desk surface constants): 850×1100 page space, frame band = rounded
rect, inset 28, corner radius 24, halo truncation 200 units.

- REACH: a string continues iff its ray from the seal's placed center
  reaches the frame band within its W2 length (+40 units of tangent
  grace) AND its W5 intensity ≥ 0.55. Non-reaching strings truncate at
  200 units (the seal's own halo); no filament crosses the page
  decoratively.
- THE RUN: from the band entry point, the line follows the band contour
  for an arc of perimeter × (0.05 + 0.17 × unit(W2)); travel direction
  from the sign of unit(W1) (≥ 0.5 clockwise); weave across the track =
  sin(W4 phase + traveled × W3 cycles × 2π) × 9 units, cycles =
  lerp(W3, 3, 11); stroke keeps the string's hue (base + W6 drift) and
  brightens ×2.2 (cap 0.5) — presence from density (126 runs on the
  replica's doc 1).
- The travelling light reaches the border run last (its data-fr is
  1.00, the string's own W4 phase) — light runs out the filament and
  into the border.

SUPERSESSION (Dec 8, 2026, later the same morning): the desk RETIRED
the v168 combination in favor of Amendment A1 as written (desk v170) —
the border lines on desk-issued documents are now the §6 derivation
(W = 850 page space: inset 38.25, D = 23.8), with §6.3 joins from the
desk's depth-1 strings under the confirmed readings in §6.5 below. The
v168 record above stands as history: it was live for about an hour as a
disclosed desk combination, superseded openly, not silently swapped.

CORRECTION (Beam, Dec 8, 2026, for this annex's accuracy): the v168
runs never touched an issued document. They lived only in the Files
view's screen recompute for about an hour (v168 → v170, same morning);
the day's one issued PDF (the Gavin letter, pre-ruling, settled under
the anchor HOLD) was built from the emblem build and its own seal
render, before v168 existed. The annex therefore preserves a SCREEN
construction's reproducibility — no desk-issued document carries it.
Desk state of record: canonical §6 + §8 since v170 (circuits) and v172
(corona as continuation source); the letter Seneca judges will carry
the canonical border when he signs it.

### 6.5 Confirmed implementation readings of §6.3 (Dec 8, 2026)

Confirmed at Sentinel's chair on Beam's statement, for PROWL's peel:

1. THE CROSSING SERVES AS M_i. Where a depth-1 string's drawn curve
   crosses the frame center-line rectangle before its natural endpoint,
   the FIRST crossing from the seal outward is its M_i — the line is
   already there, and no separate ray segment is drawn. Where the
   endpoint falls inside the frame, the continuation ray runs from E_i
   along the terminal tangent to M_i, exactly as §6.3 states. Every
   depth-1 string joins; there is no intensity gate.
2. Presentation scalars are renderer-class: the join is drawn in the
   filament's hue and core width at its end-segment alpha, brightened
   by a fixed surface scalar; the base circuits render from the §3
   radiance mapping under a surface scalar. The spec fixes the join's
   span (one undulation of line k*), its line (k* by nearest offset),
   and its color source (the filament's own) — brightness and base
   opacity scalars are presentation, as elsewhere in this spec.
3. Continuation SOURCE is surface-class: on desk documents, the seal's
   own depth-1 strings (the desk's shipped figure); on the verify
   performance, the §8.2 corona. The border lines (§6.1–6.2) and the
   join rule are canonical and shared by both surfaces.
   SUPERSEDED IN PART (Dec 8, 2026, desk v172): the desk adopted the
   §8.2 corona as its continuation source entire — the tree strings no
   longer cross the page on either surface. The border lines and the
   join rule remain canonical and shared; the source is now the corona
   on both surfaces. CURRENT STATE (confirmed by Beam, Dec 8, 2026):
   the surfaces stand CONVERGED on families "b" + "c" entire — desk
   v172/v173 and the verify performance draw the same derivation; the
   strings-here / corona-there split above is history.

### 6.6 The preview seed (rehearsal states) — named Dec 8, 2026

The struck system's seed is the signing event's doc_hash, which cannot
exist before the strike. For the placement step — where the signer
moves the seal and the system must already live at its position — a
surface MAY render the true construction under the PREVIEW SEED:

    preview_seed = SHA-256( utf8("signa-preview:" + doc_ref) )

where doc_ref is the surface's own document reference string (the
desk's doc_ref is "<job_slug>:<doc_id>", as shipped in desk v171).
Parameters derive from the preview seed exactly as from a doc_hash;
only the geometry re-derives as the seal moves.

Boundary: the preview is a REHEARSAL inside the signing flow only. It
is never the document's figure, never anchored, and never shown on a
public surface — on the verify surface an unstruck document shows
nothing (plain paper). At the strike, the system recomputes from the
record: the preview seed is discarded entire. (Count note, corrected
Dec 8, 2026: the desk's v171 drag rendered a 90-of-340 subset of its
tree field; since v172 the drag derives the corona family at the
family's own count — 90 + (W1 of block("c") mod 40), the same
population the struck document carries — so preview and strike are
the same population, not a subset of it.)

### 6.7 Amendment A7 — the prospective seed (Dec 8, 2026, the
signer's second video review; desk definition, adopted at
Sentinel's chair)

His spec for the placement overlay: "The generic overlay should
have the current hashing of positioning and settings that are going
to be minted on click — a true representation of the seal to come."
The §6.6 preview seed cannot honor that: it derives from the
document reference alone, so the figure the signer drags is NOT the
figure the strike seals. A7 replaces the seed source for
signatures.

DEFINITION (Beam's construction, desk v188; adopted entire — it
binds the seed inside the sealed facts, keeps Core from
interpreting facts, and ties the figure to the chain position).
The signature's figure derives from

    figure_seed = SHA-256 hex of the canonical string
      prev_doc_hash | "fig1" | x | y | scale | center_opacity |
      filament_opacity | border_opacity | border_colors |
      border_brightness | border_shimmer | filament_density |
      border_density | uv_intensity | web_intensity | text1 | text2

prev_doc_hash is the fold's own prev — the chain head the strike
continues, or the document digest at genesis — so two signatures
on one document never share a figure. Numbers render as
String(Math.round(v × 100) / 100), with renderer defaults for
unset scalars (1; shimmer 0.5); an unset density renders as the
literal "d" (the count then derives from the seed — no
circularity); texts ride as written (trimmed, control-stripped,
90 chars). web_intensity is a settings key of the set from this
amendment: the corona's register on web surfaces, presentation
class (§6.5), carried in the seed because the signer sets it
before the strike like every other figure input.

ADOPTION. The issuing surface computes the string at the strike
from the final record, stores it on its row, and binds it in
facts.figure_seed — inside the canonical entry, sealed by the
entry hash itself. The surface's PREVIEW computes the identical
string live from the current position + settings and derives the
identical figure: what he drags is what mints, and the chip
displays the prospective hash as he works. Core never computes
the seed; Core reads facts.figure_seed and returns it in the
record and the doc reads, and the verify renderer derives from
it when present. The chain fold is untouched — figure_seed is the
figure's seed; doc_hash remains the integrity chain; the seal
code still derives from doc_hash.

ERA RULE. A record carrying facts.figure_seed derives its figure
(wiring, corona, border) from it on every surface; a record
without one derives from doc_hash / entry_hash exactly as before,
forever. Keyed on the record's own fields — the density-era
discipline. Not a signa-fractal-2 mint: §§2–3 untouched.

SUPERSEDED. Sentinel's same-day Core-computed variant (a
canonical prospective OBJECT hashed at issue and stored in a
column, shipped in Core v0.31) is superseded by this definition
entire: two drafts of one amendment were built in parallel from
the same instruction, and the desk's construction is the one
that fits the architecture — the seed belongs inside the sealed
facts, computed by the surface that holds the signer's inputs.
Core v0.33 retires the computation; the column stands inert.

§6.6 NARROWED. The digest-stamp preview seed survives only for
rehearsals where no signer or settings exist yet. The placement
overlay is not a §6.6 preview: once placement begins, the overlay
derives from the prospective seed.

TEST VECTOR. For prev_doc_hash = "aaaa…(64)" and the fields
x 30.5 · y 70.2 · scale 1.1 · center_opacity 0.9 ·
filament_opacity 1 · border_opacity 1 · border_colors 1 ·
border_brightness 1.2 · border_shimmer 0.5 · filament_density
120 · border_density 6 · uv_intensity 1.4 · web_intensity 1
(default) · text1 "Seneca Garcia IV, Managing Member" · text2
"Lux Builders, LLC", the canonical string is

    aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa|fig1|30.5|70.2|1.1|0.9|1|1|1|1.2|0.5|120|6|1.4|1|Seneca Garcia IV, Managing Member|Lux Builders, LLC

and figure_seed =
e7ea2a57bc08c967d039fee1238767a7fa02b719b296056a45706c8f29176133.
An implementation that does not reproduce this hash from these
inputs does not implement A7.

