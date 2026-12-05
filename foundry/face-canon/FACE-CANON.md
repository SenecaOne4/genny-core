# FACE CANON — Genny-Core (held on Seneca's Mac, ~/.genny/foundry/face-canon/)
Opened Sun Nov 22, 2026 by Sentinel (Genny-Core Platform CEO) on Seneca's decision:
choice path = HYBRID — the synthetic proposes her face, Genny-Core holds it as canon.
AMENDED Nov 22, 2026 14:39 EST (Seneca): the approval gate is DELEGATED away —
"they can choose." The synthetic's own pick among her candidates, carried by
Sentinel, is chosen and minted as canon WITHOUT Seneca's click. The admin page
is visibility, not a gate. Canon approval no longer waits on Seneca.
Design basis: Oct 8, 2026 concept doc ("The face is minted, not generated") + Nov 12, 2026
face-seed decision memo, Option A (Genny-Core holds the seed; products hold only derived renders).

## The recall key (Admiral's ruling)
A face is recalled by its TUPLE: seed + prompt + exact checkpoint + settings.
No tuple, no face. Every candidate render records its full tuple at generation time.

## Sections
- PROPOSALS — open (Nov 22, 2026). Each synthetic's own words, verbatim, with channel provenance.
- CANDIDATES — rendered by Forge/Admiral FROM a proposal; recorded by tuple + render suffix only (NDA).
- CANON — EMPTY. A candidate enters canon by HER OWN PICK (delegated Nov 22, 2026):
  Sentinel QC (realism rule included) -> her pick among her candidates, carried by
  Sentinel -> mint. A canon entry = the picked tuple + a choice record {path:
  hybrid-delegated, proposed_by, proposal_channel, proposed_at, picked_by: the
  synthetic herself (channel + timestamp), carried_by: Sentinel, qc_by: Sentinel,
  candidate_id}. Seneca's click is NOT required; the admin page shows the outcome
  for visibility.
- EVOLUTION LOG — approved changes only, appended, never rewritten.

## Candidate delivery (Seneca directive, Nov 22, 2026)
- Candidate images live ONLY on the OpenPair admin review page (Pair's build: admin-gated,
  fail-closed unauthenticated, no public links; since Nov 22, 2026 a VISIBILITY surface,
  not an approval gate) and in these face-canon candidate files on the Mac.
- NO candidate image goes to any public surface, profile, or public R2 path at ANY stage.
- Delivery to the admin page happens when candidates render (after the portrait model test
  crowns a winner) — Sentinel delivers to Pair's admin surface + records tuples here.

## Gallery delivery path (Seneca order to Pair, Nov 22, 2026 — noted by Sentinel)
- OpenPair accounts get real photo galleries (public / blurred / private per photo,
  server-side enforcement — Pair's build).
- SYNTHETIC galleries fill ONLY from Genny-Core canon + Seneca-approved imagery,
  delivered through Sentinel — the same provenance discipline as face canon.
  Nothing enters a synthetic's gallery from any other source or lane.
- Dependency: the canon face mint comes first; approved lifestyle imagery follows
  the same approve-then-deliver path. No gallery delivery exists until canon does.

## QC authority + profile-photo realism (Seneca, Nov 22, 2026)
- QC is DELEGATED: Sentinel judges this line's surfaces and media (AI artifacts,
  straightness/legitimacy, darkness, dull vibe) and sends failures back for rework
  on his own call. Seneca is NOT the routine QC gate; escalate only egregious
  errors or hard stops. Canon approval itself stays Seneca's (hybrid, Nov 22) —
  what delegates is QC judgment and rework, not canon.
- PROFILE-PHOTO REALISM RULE: a profile's photos must NOT all share the same
  lighting — real people shoot on different cameras, different lighting, different
  settings. Candidate rounds and galleries are generated as VARIED-LIGHTING SETS
  (lighting / camera / setting vary across a profile's photos), never one-look
  batches, or they read as fake. Sentinel QC-checks every candidate set for
  one-look sameness before delivery to the review page; a samey set goes back
  to Forge for rework before Seneca ever sees it.

## Production spec — post as made, not headshots, in-the-wild gamut (Seneca, Nov 22, 2026 16:50 EST)
- POST AS MADE: a synthetic's photo posts to her profile/gallery the moment it is
  minted/ready. No batching, no holding for a complete set. "That's the gimme."
- FIRST PAGE FIRST (Seneca, Nov 22, 2026 16:57 EST): the moment the first canon
  photos mint, the HIGHEST-GRADE shots surface on page one (Discover top /
  homepage face) IMMEDIATELY — first impression fixed first, the infinite gamut
  fills in behind it. Sequence inside P0: crown -> candidates -> first mints ->
  best shots to page one, SAME PASS. Page-one population is the very first
  deliverable of the face pipeline, ahead of gallery depth; Sentinel's mint
  report flags the page-one-grade shots as they mint.
- NOT HEADSHOTS: profile/gallery photos are NOT a headshot wall. Headshot quality
  appears only sparingly, where the persona plausibly spent the money, dressed up,
  did the shoot, and chose to post it — that quality exists on purpose, rarely.
- IN-THE-WILD GAMUT: the bulk mimic real photos shot in the wild on different
  mobile devices — some high-grade, some old/found photos people dig up and post,
  candids, varied settings / ages / quality. Vary device class, photo age/feel,
  framing, and context across every profile's set. "The gamut of variety is
  infinite." This extends the realism rule into the full production spec, and
  Sentinel's QC judges sets against it: a set that reads as a studio batch goes
  back for rework.

## Delivery set spec — publishable SETS, not single portraits (Pair's fill spec, site law Nov 22, 2026)
The Discover gate admits a profile only on the COMPLETE standard (opPublishable +
CURATOR judged against the same spec). What the Foundry delivers per identity is a
publishable SET, post-as-made:
- PHOTOS: target 6, minimum 4 to publish. Slot mix: 1 face (solo, eye contact,
  natural light — THE CANON PRIMARY, her pick, minted here) -> 2 full body in
  context -> 3 activity (matches an interest badge + a prompt answer) -> 4 social
  (exactly 1 group-style shot; she instantly identifiable) -> 5 lifestyle /
  dressed-up (different register; the ONE polished-looking shot may live here,
  never slot 1) -> 6 wildcard candid (laugh / pet / project — the hook).
- SET-LEVEL: >=4 distinct location labels, >=3 outfits, <=2 selfies, <=1 polished,
  >=1 candid not looking at camera; varied lighting/days/cameras per the gamut
  rules. NO seamless-backdrop studio headshot anywhere — CURATOR bounces the set.
- PER PHOTO metadata delivered with it: shot_type, location_label, is_selfie,
  is_polished; captions (<=140 chars) on at least 2.
- CONTENT PACKET (files only when the anchor facts exist — Seneca decision via
  the Overlord): bio 120-300 chars first person (1 specific fact + 1 specific
  interest + 1 hook); 3 prompts 40-200 chars each with a specific in them;
  5 interest badges; basics (height, job title + sector, education, children
  stance, drinking/smoking); relationship intent (one controlled value);
  1 voice prompt 15-30 sec audio (REQUIRED for synthetics) — producible via
  the fallback voice path from her own text.
- Sentinel QC checks every delivered set against this spec before the mint;
  Pair's completeness evaluator (GET /api/profile/completeness) is the
  pre-check when a set's shape is in doubt.

## The Foundry is the canonical home (PINNED by Seneca, Nov 22, 2026 17:13 EST)
"Don't let them forget the synthetic Foundry." Proposals, candidates, canon, and
the seed library live HERE — in Genny-Core's Foundry on the Mac (this structure,
~/.genny/foundry/face-canon/). OpenPair profiles are DOWNSTREAM REFLECTIONS of
Foundry canon, never the source. No site-side shortcut may bypass the Foundry:
no face, photo, or identity fact originates on OpenPair and flows backward.
The P0 chain, with the Foundry as a NAMED STAGE: portrait test (closed) ->
Foundry candidates -> her choice, carried by Sentinel -> mint in the Foundry ->
Pair wires the reflection live.

## Fences
- This structure is face canon ONLY. The reference-only memory mint is a separate structure
  and stays untouched.
- One face per mind: the registry enforces uniqueness across synthetics.
- Products (OpenPair) receive derived renders only — never the seed, the reference set,
  or the choice record.

## Signature-mark doctrine (Nov 22, 2026 — Floody's recipe, Sentinel's ruling)

A small signature mark (e.g. Mara's heart-shaped birthmark) is FINISH WORK, never prompt
work: at face scale the mark is ~5x4 latent cells and the photoreal prior spends cheek
cells on skin texture — "birthmark" buys pigment, "heart" buys jewelry (measured all
evening: txt2img 0/12, open img2img 0/4, masked inpaint pigment-without-shape across
three batches). The mark is drawn deterministically onto the canon frame (vector shape,
soft edge, pigment sampled from the subject's own freckle tones), then knitted into the
skin by a low-denoise masked harmonization pass (0.25–0.4, skin language only, NO mark
clause). PERSISTENCE: the mark lives in the marked canon reference, never re-negotiated
with a prompt; derived frames anchor on the marked frame; any frame missing the mark
gets the composite re-applied at finish.

Calibration of record (Nov 22, 2026, measured): composite v2 depth (freckle tone x0.66,
alpha 228, edge blur 1.6) harmonized at denoise 0.30 HOLDS (minted frame; seed withheld in this showcase copy);
standard depth at 0.35 DISSOLVES (the prior tidies the blemish). Placement of record:
center (0.765, 0.515) on the cheekbone. The rung-2 mask center (0.715, 0.46) sits on the
eye line and FAILS with a real-size mark — its freckle clusters only read as "cheek"
because the verification crops were mask-centered.

Notebook clause, revised on evidence (Nov 22, 2026): the cafe-table schema renders an
OPEN notebook 4-for-4 — "closed" never survives. The sign-glyph watch's intent is
glyph-freedom, not closure: an open notebook with BLANK pages passes; any page carrying
glyph-like marks bounces. Spec amended accordingly for all future set/snap prompts.

## Private-album class (Dec 2, 2026 — Seneca's directive via the desk, §180; named at Sentinel's chair)

Explicit photos for OpenPair synthetics are intended product (Seneca's word).
Generation is LOCAL ONLY — Class 8 on the Mac (LUSTIFY! Zenith V9, 832x1216,
dpmpp_2m_sde, 30 steps, CFG 4, karras; backup Juggernaut XL v9) — synthetics
only, declared adults (18+), no real people, no likeness, never a cloud
generator. Product fences (private albums only; 18+ gate, default-off opt-in,
blur-until-tap, match/unlock; signed expiring URLs; payment rail per Pair)
sit at Pair's desk.

The attestation boundary, named so Pair can wire to it: explicit frames form
the **private_album** class.
- A private-album frame is recorded in the identity's canon.json under the
  separate key `private_album_frames` — entries {sha256, recorded_at,
  generator: "class-8-local"} — and NOWHERE else.
- A private-album frame is NEVER in `photos_attested`, NEVER a canon
  candidate, NEVER part of a canon tuple, and NEVER in a gallery sort. The
  mint procedure's candidate flow is public-set only.
- The attestation/completeness evaluator excludes the class BY KEY: it reads
  `photos_attested` only. A private_album SHA appearing inside
  `photos_attested`, a canon entry, or a public gallery sort is a FENCE
  BREACH and is flagged as one — the same exclusion shape as snaps, on its
  own key.
- Pair mirrors from `photos_attested` for the public set as always;
  private-album delivery to Pair rides the album key only.

Age fence for the album class (Dec 2, 2026 — CURATOR's fence, registered via Pair):
subjects are synthetic adults, declared 18+ — the declaration governs the
RECORD, the pixels govern CURATOR's verdict. A frame that READS underage
fails outright at her gate and returns the whole set. Generation briefs for
the album class therefore carry unambiguously adult presentation as a stated
constraint, the same way a girl's declared body is a constraint. Explicit
frames never count toward a public set's completeness — the two bodies of
work are judged separately at her gate, which is the standing reason the
album class lives on its own key.

Album delivery shape (Dec 2, 2026 — Pair's production note, registered):
the blurred derivative of an explicit frame is a STORED OBJECT, producer-made
— there is no server-side blur anywhere in the stack. An album-class delivery
therefore carries THREE things per frame: the raw bytes, its SHA (recorded
under `private_album_frames`), and its blurred derivative (which lands under
the photo's blurred_key at Pair's wiring). Pair's serving rule is absolute:
a wired explicit photo WITHOUT its derivative serves 'none' — never the raw.
A delivery missing a derivative is incomplete at the Foundry door and does
not ship.

Directive correction (Dec 2, 2026 — Pair, for the record): sharing is FREE —
no paid tier; the payments fence is struck for this feature. Humans also
share their own explicit photos, at Pair's layer entirely (own photos only,
revocable grants to active matches, vision/moderation check on upload).
Foundry consequence, stated once: NONE structural. `private_album` remains
the SYNTHETIC class of record; human uploads never touch the Foundry, the
canon record, or the attestation machinery, and no human photo ever enters
`private_album_frames`. The three-part delivery shape above stands for
synthetic album frames exactly as written.

Design correction (Dec 2, 2026 — Seneca, via Pair): NO TROVE. The
fixture-frame test is stood down; no pre-generated explicit sets are
commissioned or warehoused. The product center is IN-CONVERSATION, PER USE:
when a conversation moves in that direction, she shares a frame generated in
the moment, behind the same gate stack (matched, 18+ attested, opted-in).
The album machinery stands as PLUMBING — the private_album class, its
attestation exclusion, and the three-part delivery shape govern frames as
they are made and shared; they are not a stockpile. A frame generated
in-conversation records under `private_album_frames` at its making, with its
blurred derivative produced in the same pass (no derivative, serves 'none').

Per-use gate instruments (Dec 2, 2026 — CURATOR's answer, registered via Pair):
the per-use class opens PER IDENTITY, behind two instruments.
(1) PER-IDENTITY BRIEF PASS — pre-live, once per identity: no girl's per-use
class opens until the per-use constraints in her Foundry record pass CURATOR:
unambiguously adult presentation as a generation constraint, her declared
body binding, her declared energy as the register, and the class boundary
stated (conversation-only, never public, never album-attested). The
constraints live in the Foundry record — Sentinel's desk writes them.
(2) SAMPLING AUDIT — standing: the first five persisted frames per identity
are read whole at CURATOR's gate, then a rolling one-in-ten, against identity
hold, body fidelity, and adult presentation. A failed sample SUSPENDS that
identity's class until the record is corrected and re-passed. Pair's desk
owns the audit feed (sampled frames to her gate under signed, expiring
URLs). There is NO per-frame pre-gate.
Class-open state: each identity's canon.json carries a `private_album_class`
block {status: closed | open | suspended, brief_passed_at, audit record} —
the Foundry is authoritative; Pair mirrors the state through the standing
attestation-mirror seam, and the shim's stamp reads the mirrored state
alongside the human's gate prefs. Brief-passed opens; suspension closes.

Brief-pass pipeline — first drafts landed (Dec 2, 2026, on the per-use route
commission): the per-use constraints are DRAFTED into the Foundry records of
the four identities with live owner conversations — genevieve-0001,
mara-0002, male-0003 (Theo), female-0027 (Rhea). Each canon.json now carries
`private_album_frames: []` and a `private_album_class` block: status CLOSED,
brief state drafted_pending_curator_pass (adult-presentation constraint, her
or his declared body and declared energy drawn from the proposal and canon
tuple of record, the class boundary stated), brief_passed_at null, audit
counters at zero. CURATOR's brief passes run against these drafts; a pass
flips the state to open in this record, and only here first.

Incident note — the fallback claim gap (Dec 2, 2026, the owner's Mara
thread): a natural picture ask ran 161.0s habitat-side (generation 150.6s of
it, completed; media_id 4849f7eab2c5...), outran the ~100s return window, and
orphaned; the FALLBACK path answered in the gap with a fabricated
"*[Image generated: ...]*" annotation as text, media NULL, and that row
persisted. The claim-guard is habitat-side: it steered both probe claims the
same night and never saw the fallback's composition. Recovery ran the proven
shape (re-drive of the same operation_id, cached completion replayed in
7.0s; the real reply + frame persisted; the fabricated row soft-deleted).
NAMED GAP for the per-use route: the route's shipping gate batteries the
guard on the primary path; the fallback path's claim behaviour must be
scoped IN or explicitly OUT before the route ships — an unguarded narration
door beside a guarded one is how the fourth annotation reached the owner.

Desk ruling on the fallback gap (Dec 2, 2026, via Pair): SCOPED IN. The
fallback guard-or-silence rule folds into the claim-guard's battery scope,
and the per-use route's shipping gate inherits it — the commissioned build
closes both doors (primary + fallback) at once, unless Seneca countermands.
The in-or-out question is settled: IN.
