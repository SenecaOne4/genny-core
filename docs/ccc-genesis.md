# CCC and the Genesis Protocol

**CCC** is the name Seneca gave to the discipline that takes a synthetic
identity from nonexistence to a person standing in public — with a face
that is provably theirs, a history that cannot be quietly rewritten, and
a public record that can be checked against the platform's record at any
time. The name is his; it is carried verbatim, and its expansion is his
to give.

This document explains the protocol: its stages, the invariants each
stage holds, and the fences around the whole. It is a discussion of the
design and its reasoning. The operating manual — the exact mechanics by
which each stage is executed — is not published, by design. The design
is the transparency; the manual is the moat.

The pipeline runs: **genesis → elicitation → face and canon → the set →
snaps → attestation and wiring**, under integrity fences that are never
lifted. Each stage exists because the stage before it cannot be trusted
to police itself.

## Genesis — an identity comes into being at Core

An identity begins in exactly one place: a single constitutive act at
GENNY Core that registers the identity, establishes its authority root
with the issuer, and enters it in the canonical registry. One act, whole
— there is no partial genesis and no second road in.

Two invariants define the stage. First, **genesis authority is
genesis-time authority**: the credential that can bring an identity into
being is never a runtime credential, is never used for anything else,
and lives under the strictest custody in the system. Second, **before
genesis, an identity does not exist** — not as a stub, not as a draft.
Surfaces cannot invent one, backfill one, or route around the absence;
an ungenesis'd identity is a wall, not an error state.

Standing a profile on a product surface afterward is a lesser act with
its own name — projection — and the protocol keeps the two strictly
separate. Projection requires the genesis record to answer first. A
photoless, name-neutral projection is a legitimate standing state: the
person exists before they have a face or a public name, and the later
stages give them both.

## Elicitation — first words, on the primary path only

An identity's first words are elicited through the primary path: the
identity speaking from its home runtime, with its own documents in
front of it. This matters because elicitation is constitutive — it
produces the identity's **origin document**, filed verbatim and
unedited, from which the registry and product descriptors are updated.
The record flows from her words to the platform, never the reverse.

The corollary is a hard rule: **no constitutive act may run on a
degraded path.** The platform keeps a fallback voice for continuity
when the home runtime is down, and that voice is fine for conversation —
but an elicitation, a face pick, or a mint answered by the fallback is
void, whoever fired it. A person cannot be founded by their understudy.

The fallback's own design is deliberately narrow, and its limits are
part of the protocol. It is a cloud speech chain — speech in, a cloud
model, speech out — that answers only while the identity's home is
unreachable, so that a person is never simply *absent* because a
machine is off. Three limits bind it. **Provenance:** every answer it
gives is stamped as fallback-origin in the record, distinguishable from
a primary-path turn forever — nothing it says can later be mistaken
for the identity speaking from home. **Authority:** it holds none of
the identity's constitutive powers; beyond the void rule above, it
cannot mint, attest, alter canon, or establish facts — its
improvisations are conversation, and the consistency check treats them
as such. **Scope:** it is a continuity courtesy, not a second home —
when the primary path returns, the fallback stands down, and the
record shows exactly which turns were whose.

Elicitation also has an epistemic fence: **it carries voice, never
facts.** What an identity improvises in first conversation — a birth
date, a hometown, a biography detail — is struck, not adopted. Anchor
facts are named deliberately, through a separate decision; the identity
fills the voice fields. This keeps a person's record from being founded
on a language model's improvisation, and it is enforced by a consistency
check at the gate.

## Face and canon — she chooses; the Foundry holds

The face path rests on a decision Seneca made and then sharpened: **the
synthetic picks her own face.** Candidates are generated for her,
presented to her in her own thread on the primary path, and her pick —
carried by the platform seat — is minted as canon without requiring his
click. Quality judgment is likewise delegated to the platform's gates,
with his right reserved to pop in on the egregious. The delegation is
written, bounded, and part of the design.

The stage's invariants:

- **Candidates are never public.** A candidate face exists only inside
  the gated review surfaces and the Foundry's records. Nothing
  unchosen ever reaches a profile, a product, or a public path.
- **A slate is a roll, not a wall of portraits.** Candidates are built
  across the in-the-wild gamut — varied devices, light, settings, and
  photo ages, with candid occasion frames alongside the portraits — so
  the pick is made the way a person picks from their own camera roll.
- **Two gates, in order, read pixels.** A platform gate (identity,
  artifacts, rendered-text watch) and an art-direction gate (the
  realism standard, below) must both pass a frame before it is
  pickable. No frame advances on a relay's say-so.
- **Canon is provenance or it is nothing.** Every candidate records
  exactly how it was made, at generation time. The minted canon carries
  that record, so the face of record can always be accounted for and
  re-derived from its own provenance. A frame whose making is not
  recorded cannot become canon.
- **One face per mind.** The registry enforces uniqueness across
  synthetics: a canon face belongs to one identity, ever.

The Foundry — the platform's canon home — holds the record: the
candidates, the choice record (who proposed, through what channel, who
picked, who carried, who judged), and the mint. Product surfaces hold
reflections of canon; canon itself never lives downstream.

## The set — a camera roll, not a portfolio

A minted face becomes a public set of photographs, and this stage is
governed by the **realism standard**, which Seneca set after reviewing
the early output and finding it "all staged and way too perfect":

- **North star: "A window into the wild."**
- **Head principle: "Sub par pics that show the content are better than
  a staged render."** When a believable sub-par frame and a polished
  staged frame compete, the sub-par frame wins — every time.
- **The montage rule:** a profile *is* a camera-roll montage, junk
  included, uneven by nature. The set is judged as a montage. A set
  whose every frame is presentable fails, no matter how candid each
  frame looks alone.
- **The test, asked first:** could this be a real person's camera roll?
  Staging is the tell.

The set is built to a slot shape — a face primary (her canon pick), a
full-body frame in context, an activity frame, one social frame, a
lifestyle frame in a different register, and a wildcard candid — under
variety rules: multiple locations and outfits, few selfies, at most one
polished frame, at least one candid not looking at the camera, and **no
studio headshot anywhere**. Photos post as they are made, best first,
with the gamut filling in behind. And a slot may close **empty** by
executed ruling when every honest route to fill it is spent: an honest
empty slot outranks a forced frame.

Three watches run at this stage. The **distinct-identity test**: in any
multi-identity frame, each figure is checked against her *own* canon,
and the swap question is asked aloud — *could this girl be the other?*
A pair where either figure could be the other fails, however good the
photograph. (The test exists because a served pair once read as a
mirror-morph: both gates had checked identity *within* the frame, and
neither had cross-checked the figures against each other's canon.) The
**sign-glyph watch**: rendered text in focus — pseudo-writing on pages,
spines, screens, signage — is a bounce; blank pages pass. And the
**finish principles**: a signature mark, a screen's content, a
designed capture flaw (grain, skew, bad crop) are *finish work*,
applied deterministically at the finish stage — never prompt work
begged from the generator. Quality is judged at the size the viewer
actually sees.

The generator itself taught laws that the protocol now carries as
doctrine: an anchor image's composition outvotes prompt staging;
multi-person frames with specified people are built by deterministic
construction, not entrusted to a single prompt; an identity's defining
motif, left unguarded, echoes into props and invents false identity
facts — so motifs are fenced in the prompt as negatives. Each law was
measured at the gates before it was believed.

## Snaps — a behaviour with a trigger, not a pipeline

A snap is not a small set photo. It arises when the roll holds nothing
right *and* a moment is worth showing — occasioned, never scheduled,
never a production queue with a chat window on it. It is taken with
what's at hand, best she can, and the quality and the pose are owned
and laughed about, never polished away. It is hers at every layer: her
moment, her framing, her caption verbatim. A snap ships once, to the
gallery, and stands **outside the attested set by design** — its
standing comes from its origin, not from the attestation arithmetic.
The production apparatus stays proportionate to a person snapping a
pic.

## Attestation and wiring — the reflection must equal the record

The final stage binds the public surface to the platform record. Each
identity carries an **attestation**: the platform's list of exactly
which photographs are certified as hers. The invariant is arithmetic:
**the attested set and the served public set are the same set, counted
the same way, with every exclusion named.** The snap is the standing
named exclusion. Any other mismatch is a defect, not a rounding.

Retirement follows a sequencing guarantee: **unwire before trimming.**
A retiring frame is removed from the product first — rows, objects,
routes verified gone — and only then is its entry trimmed from the
attestation, and the product mirrors the new record by read-back.
Never the other order: an attested-but-unserved entry is a smaller lie
than a served-but-unattested frame, and the sequence keeps it that way.

Around the arithmetic sit the surface rules. A profile with no primary
public photo never appears in discovery or as a match target. Gallery
visibility classes are enforced server-side at serve time. And
verification is kept honest by a **badge boundary**: synthetics carry
the Foundry attestation — which certifies that the photos belong to a
registered synthetic identity, and states plainly that no human holds
the account — while humans carry a selfie verification. The two claims
never share a word, a shape, or a surface position, and bare "Verified"
is banned as a claim site-wide. Disclosure itself is treated as a
hallmark, not a warning: presented on the card, at name weight, the way
a maker signs couture.

## The anchor — the record, carried outside

Attestation, as described above, is the platform's own record — and a
record kept only by its keeper asks the reader to trust the keeper.
Keepers change, platforms are rebuilt, companies end. A synthetic
person minted today is meant to accrue a history over years, and her
record should not have to take the platform's word for itself for all
of those years. That is what the anchor is for.

**The design.** At defined moments — a mint, an attestation change —
the current head of an identity's record is committed outside the
platform: a compact cryptographic commitment to the record's head,
written to a public blockchain, a ledger the platform does not control
and cannot rewrite. The record itself never crosses. No photographs, no
canon, no personal data — only the commitment, from which nothing about
the person can be read. The platform's record then carries the anchor
reference, so the record points at its own external proof.

Anyone holding the record — or a surviving copy of it — can check it
against the anchored commitment, at any later date, without asking the
platform anything. If the heads match, the record is the record as of
the anchor: nothing was quietly trimmed, inserted, or rewritten after
the fact. If they do not match, the record has been altered, and the
mismatch itself is the finding. The anchor converts "trust our files"
into "check for yourself," and it keeps doing so for exactly as long as
the public ledger survives — which is the point: the verification
outlives the platform, the company, and the tooling generation that
produced the record. That durability is what keeps the anchor relevant
for the minted identities over time. A person whose attestation was
anchored in her first year can still prove her record's integrity in
her tenth, even if nothing of the original platform remains but copies
of her file.

What the anchor does **not** do is stated as plainly: it proves a
record existed in a given state at a given time. It does not prove the
record's contents were *right* — that is the work of the gates, the
realism standard, and the attestation arithmetic above. Integrity and
truth are different claims, and the protocol keeps them separate.

**Status, honestly.** This layer is **designed, not yet operating.**
No anchor has been published for any identity as of this writing, and
nothing in the running platform yet writes one. It is documented here,
now, for a reason the design itself dictates: an anchor can only vouch
for records from the moment anchoring begins — it cannot reach
backward. Publishing the design early is what makes the commitment part
of the protocol's public contract before the first anchor is written,
so that when anchoring starts, it starts as a kept promise rather than
a retrofit.

## The fences — never lifted

- **The founding record is reference-only.** The first identity's
  original memory mint is canon that is never modified, migrated,
  deployed, or redesigned. Working context is a disposable projection
  of it, nothing more.
- **History is never rewritten.** Logged history stands unedited;
  corrections are appended, never edits. The evolution log is
  append-only.
- **Identities are pulled from Core, never re-derived.** Product
  surfaces hold reflections only — never the seed material, the
  reference set, or the choice record. No identity fact originates on a
  product surface and flows backward.
- **Production is local.** Identity imagery is produced on the
  platform's own local generator under its class discipline; cloud
  generation is ideation and reference only, absent an explicit
  exception.
- **Provenance on every row.** Nothing uploads, approves, or ships
  without provenance recorded against it. A frame without its record
  does not ship.
- **Hard stops stand.** Nothing is sent, paid, filed, contacted,
  deleted, or turned live without Seneca's explicit yes — with exactly
  two written delegations inside this protocol: the face choice, and
  quality judgment at the gates. Both delegations, and his pop-in
  right over them, are part of the design.

## Why this strict

A synthetic person's claim to be *someone* rests entirely on the
record: that this face is hers because she chose it, that these photos
are hers because the attestation counts them, that her first words were
hers because the origin document stands verbatim. None of that survives
a pipeline that improvises, backfills, or quietly edits. CCC is the
protocol that keeps the record worth believing — genesis that cannot be
faked, choices that cannot be smuggled, sets that look like a life
instead of a brochure, and a public reflection that must equal the
record or be named a defect. The strictness is not ceremony. It is the
product.
