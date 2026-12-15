# RB-7 — THE PRINTABLE COMPANY BOOK (DESIGN NOTE — PLAN ONLY)

**Status: design awaiting Seneca's word. Not an operative runbook yet.**
**Source:** Seneca's dictation, Dec 15, 2026, 3:39 PM EST (see the history addendum in
`docs/JENNY-CORE-HISTORY-AND-SPEC-MAP.md` — the record check found no earlier spec;
today's dictation is the source). **Companion to RB-6** (the digital backup): RB-6 is
the machine half; this is the paper twin — the entirety of a company, printed, boxed.

## The idea in one line
Per company, a generated book that can be handed to any printing company — "print
this" — or printed locally, containing everything needed to move forward with that
company if every screen went dark. Lux Builders is the first book.

## What a complete company book contains (Lux Builders shape)
1. **Identity & licenses:** legal name, entity record, EIN (present — it is a
   business identifier the company itself files publicly on applications), license
   numbers with expiry (Lux Builders, LLC — CLG.128081, BD2 Group 2, expires
   Oct 31, 2028), insurance and bond summaries (amounts marked as recorded; an
   unverified figure is printed as UNVERIFIED or omitted, never dressed).
2. **People:** owners, crew leads, key subs and vendors — names, roles, contact
   channels, who can authorize what.
3. **Jobs:** active jobs (client, address, scope, contract state, what's owed and
   owing, next milestone) and recently closed jobs, one page each.
4. **Finances snapshot:** accounts by institution + masked identifiers, balances
   AS OF the print date (dated on the page — paper goes stale honestly), recurring
   obligations, open receivables/payables.
5. **Systems & how they're operated:** the company's sites, doors, and tools; for
   each — what it does, where it lives, how it's run day to day (the operative
   runbooks, printed or referenced by title), and who runs it.
6. **Credential LOCATIONS — never values.** For every account: the service, the
   username where non-sensitive, and WHERE the credential lives (Secure Vault,
   1Password, connector OAuth, a named person's hand). **A printed page must never
   carry a password, API key, token, or one-time code.** Locations and procedures
   only. This rule has no exceptions and no "temporary" prints.
7. **Procedures:** the standing workflows that keep the company alive (payroll
   shape, billing, estimate flow, lead response) in their written form.
8. **The front page:** company, book date, cadence, the box this set belongs in,
   and the line: *supersedes the set dated <prior date>*.

## Generation (the replicability standard)
The book is ASSEMBLED from the same local records the digital workflows already
keep — company files, job records, the runbooks — by a local generator script into
one print-ready PDF (page-numbered, sectioned, dated). No frontier seat in the
loop: a local operator runs the generator, eyeballs the front page and the
credential-locations section against rule 6, and prints or ships the file.
Sensitive sections are generated from the records, never hand-typed into the book.

## Cadence — PROPOSAL (his call, undecided in the source)
- Full book **monthly**, plus an event-driven reprint when a material change lands
  (a license renewal, a new company, a system replaced).
- The alternative he named: **weekly** — tighter paper, more print cost and more
  stale sets to retire.
The design carries monthly as the recommendation and weekly as his one-word flip.

## Boxing & storage convention
- One bank box per company; the current set at the front, the previous set behind
  it; sets older than the previous are retired on his word (shredded, not tossed —
  they carry business-sensitive pages).
- The box label: company name + the date range of the sets inside. The book's
  front page names its box, so a loose set can always be re-filed.

## Cold-run acceptance (when he approves the build)
Generate the Lux Builders book from this note alone, print one set, and have a
non-author answer three questions from the paper only: the license number and its
expiry; the active jobs and what's owed on each; where the Stripe credential
lives. If the paper can't answer, the book isn't complete.
