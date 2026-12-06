# The graph lane — evidence, weighed in the open

Alongside the identity machinery, Genny-Core keeps a small analysis
lane whose job is weighing evidence across the platform's records:
when several sources describe the same thing — an identity, a surface,
a state of the world — the graph lane's scans assemble what each source
actually says, in balance, so a decision rests on the whole record
rather than on whichever fragment arrived last.

The lane's discipline is in its name of record: **balanced**. A scan
does not go hunting for confirmation of a position already taken. It
lays the evidence out — supporting, contradicting, and silent — with
provenance attached to each piece, and the weighing is shown rather
than performed invisibly. The platform's seats use its scans the way
they use the attestation arithmetic: as a check that can disagree with
them.

The published surface of the lane is deliberately small:
`graph/scan-balanced-v1.py` is its first-party tool in this
repository — a balanced evidence-scan instrument. The lane's working
material (its accumulated scan data and environments) is not
published; as with the identities themselves, the platform shows the
instrument and the discipline, not the accumulated record it has been
pointed at.
