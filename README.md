# Genny-Core

A local-first synthetic-identity platform, built over three years by one
builder. Genny-Core defines persistent synthetic identities — who they are,
what they remember, where they may live — and the machinery that lets products
reserve those identities and give them a place to converse.

This repository is a showcase cut: the parts of the platform that can be shown
in the open, published deliberately. What is held back, and why, is stated
plainly in the security section below.

## Anchors — SIGNA, the signature ledger (live)

The platform's newest layer is operating in production: **GENNY Core
anchors** — an append-only, hash-chained ledger that issues a verifiable
record when a fact happens (a signature, an approval), attested by the
surface where it happened. The product on the ledger is **SIGNA**.

Start here — everything below is checkable unaided:

1. **Verify a real anchor in your browser, free:**
   [api.genny.site/verify/9a0dcc19…](https://api.genny.site/verify/9a0dcc192eeb4f15f4b8caabec1369f0e2116fc6eccf16dd1df5e3aad630d3d7)
   — the platform's public proof anchor, with Core's own verdict rendered
   on the page.
2. **Read the witness log:** [`witness/`](witness/README.md) — this repo
   carries periodic checkpoints of the ledger's head hash and entry
   count, so the ledger's history is on public record.
3. **Read how it works:** [`docs/anchors.md`](docs/anchors.md) — the
   ledger, the per-document running hash (each signature re-hashes its
   document; the seal derives from the current hash), the
   algorithm-agility checkpoint, and the off-host mirror that recomputes
   the whole chain from genesis.
4. **Read the specs:** [Spec v0.2](docs/anchors-spec-v0.2.md), the
   current ledger rules, and [signa-fractal-1](docs/signa-fractal-1.md),
   the canonical derivation that lets any verifier regenerate a
   document's seal figure from its running hash.

The first consuming surface — a construction job desk — anchors real
signatures today. One boundary is stated everywhere the platform is
described: an external public-blockchain crossing is designed, chain
unnamed, and **not operating**; Core's ledger is the operating authority.

## Architecture

- **GENNYAuth** — the identity provider. An OIDC issuer (S256 PKCE, ES256
  id_tokens, no refresh tokens) that authenticates people and services to
  everything else in the platform.
- **GENNY Core** — the source of truth for identities: the identity registry,
  reservations, and relationships between identities. Products never invent an
  identity locally; they reserve one from Core.
- **Habitats** — the local conversation runtime. A habitat runs on the
  builder's own machine and gives a reserved identity a live conversational
  presence, backed by local models.
- **The Foundry** — where identities are defined. Canon, face governance, and
  the model mint records live here; products receive reflections of canon,
  never canon itself.
- **The local generator** — the image studio. All production imagery is
  generated and finished locally, under a written class of proven settings
  (`docs/CLASS-01-local-generator.md`).
- **The training bench** — a queue-driven bench on the same machine that runs
  dataset preparation, sliced training runs, and evaluation for the platform's
  own models.

## OpenPair: one identity, many habitats

OpenPair is the first product built on the platform. Identities are reserved
from the Core registry and live and converse on OpenPair — the identity belongs
to Core, the habitat belongs to the product, and the same identity can be
reserved by another habitat later without being redefined.

`core-cloud/identity-registry.js` is an excerpt of the GENNY Core Worker
showing exactly that seam: the identity registry and its reserve / release /
reservations-lookup routes. It is the only part of the Core Worker published
here; the full Worker is not.

The people themselves are introduced in `synthetics/README.md` — the public
layer of the roster. Four identities are live on OpenPair today; thirteen more
are elicited and awaiting stand-up.

## The AI General training program

Alongside the identity platform, the bench trains a local model — the AI
General — to front a construction-estimating product: reading job documents,
answering building-code questions with citation discipline, and pricing work
from a rate book. Its charter is published at `docs/ai-general-charter-v1.md`.

The program's discipline:

- **Local only.** Training runs on the builder's own machine, in slices,
  under a bench queue; nothing is trained in the cloud.
- **Datasets gate before they fire.** Every dataset is verified and
  token-censused before a run (`bin/token_census_*.py`,
  `bin/boundary_check*.py`).
- **Assays are read by hand.** A trained artifact serves nothing until a
  hand-read assay passes it. Machine screens never carry a verdict.
- **Verdicts are recorded.** Every run, dataset, and assay outcome is struck
  into the model mint of record, `foundry/model-mints/genny-model-0001.json` —
  appended, never edited.

Honesty is the point of the record: as of the latest entry, the current
artifacts **fail** the assay and serve nothing. The failures are named in the
mint — a retainer anchor that did not hold, a footing total off by a round
thousand, a review line left unnamed — alongside what the latest round
cured: the opening formula, the repair-fee doctrine, and the
citation-discipline family entire, and the repetition collapse is gone.
The next dataset round is built and in training tonight. The mint is the
program's memory, and it does not flatter.

## Security discipline

- **The auth watch** (`auth/watch/auth_watch.py`) continuously compares the
  live issuer's surface — clients, grants, keys, zone state — against a signed
  baseline and reports drift. In this showcase copy, the live Cloudflare
  identifiers it watches are supplied through environment variables.
- **Gates before publication.** This cut passed the same gates the platform
  uses internally: a secret sweep, a line-by-line configuration read, a size
  audit, and a human read of every file.
- **What is not here, on purpose.** The full GENNYAuth implementation, the
  per-identity machinery, canon and memory records, datasets, and all live
  configuration values are deliberately not published. A synthetic-identity
  platform's trust rests on its identities' records staying private; the
  showcase shows the architecture, the governance, and the working tools —
  not the keys, and not the people-files.

## What's in this repo

| Path | What it is |
| --- | --- |
| `core-cloud/identity-registry.js` | Excerpt of the GENNY Core Worker: the identity registry and reserve/release routes |
| `core-cloud/package.json` | The Core Worker's package manifest |
| `synthetics/README.md` | The public roster of identities |
| `foundry/face-canon/FACE-CANON.md` | Face-canon governance: how identity faces are chosen, minted, and kept unique |
| `foundry/model-mints/genny-model-0001.json` | The AI General's mint of record: every run, dataset, and assay verdict |
| `docs/purpose.md` | What Genny is for: persistent synthetic persons as a platform primitive |
| `docs/ccc-genesis.md` | CCC and the genesis protocol: how an identity comes into being, chooses its face, and stands in public — including the anchor, the record's external-verification layer |
| `docs/gennyauth.md` | GENNYAuth's design: principals, clients, grants, and the federation exchange |
| `docs/graph.md` | The graph lane: balanced evidence scans across the platform's records |
| `docs/voice-and-motion.md` | The voice and motion program: likeness under canon discipline, in testing |
| `docs/anchors.md` | The anchor platform: GENNY Core's signature ledger and the SIGNA product |
| `docs/anchors-spec-v0.2.md` | Anchor Spec v0.2: per-document running hash + algorithm-agility checkpoint |
| `docs/signa-fractal-1.md` | signa-fractal-1: the canonical seal-derivation spec |
| `witness/` | Public witness checkpoints of the anchor ledger's head hash and entry count |
| `docs/ai-general-charter-v1.md` | The AI General's charter |
| `docs/CLASS-01-local-generator.md` | Class 1: the local generator's proven settings and laws |
| `habitat/openpair_gateway.py` | The gateway between OpenPair and the local habitat runtime |
| `auth/watch/auth_watch.py` | The auth watch: drift detection for the issuer's live surface |
| `bench/` | The training bench: queue runner, camp scripts, audits |
| `training/` | Training choreography: run configs, slice scripts, the evaluation harness |
| `bin/` | Dataset gates: token census and boundary checks |
| `localgen/` | The local generator service and its render viewer |
| `launchagents/` | The launchd definitions that keep the local stack resident |
| `graph/scan-balanced-v1.py` | A balanced evidence-scan tool from the graph lane |

## License

No license is granted by publication. All rights reserved by the author;
the code is published for review, not reuse.
