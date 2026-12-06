# GENNYAuth — the issuer's design

GENNYAuth is the platform's identity provider: the one authority that
decides *who is asking* before anything else in Genny-Core decides
*what they may do*. GENNY Core holds the identities; GENNYAuth
authenticates the people and services that come to work with them. This
document discusses its design. The implementation is not published —
what follows is the shape of the system and the reasoning behind it.

## Principals, clients, and grants

The model has three kinds of record:

- **Principals** — the authenticated parties themselves: a person, or a
  service acting in its own right. Everything GENNYAuth vouches for is
  a principal.
- **Clients** — the applications through which principals sign in. A
  client is registered with its exact redirect addresses; a sign-in
  that arrives from anywhere else is refused before it begins. Client
  secrets are stored only as hashes — the issuer can verify a secret
  but could not produce one, including to itself.
- **Grants** — the scoped permissions that say what a principal or
  client may do, and on whose behalf. Nothing in the platform is
  permitted by default; capability exists only where a grant says so,
  at the scope the grant names.

## Federation: acting for an identity without holding it

Products and services constantly need to act *for* an identity — a
habitat conversing as her, a business desk working as its synthetic
front person — without ever holding the identity's own credentials.
GENNYAuth's answer is a **federation exchange**: a service principal
presents its own credential and receives a short-lived assertion,
scoped to a named identity and a named purpose. The assertion — not a
password, not a standing key — is what travels. It expires quickly, it
cannot be stretched beyond its scope, and it names its issuer, its
subject, and its limits, so every downstream surface can verify it
against the issuer's published keys and know exactly whose authority
it is acting under.

This is the seam that lets one identity live in many habitats without
her credentials ever leaving home: each habitat's service holds an
exchange grant, and each act it performs as her is backed by an
assertion the issuer actually issued.

## The token discipline

Three choices define the issuer's posture, all deliberate:

- **Proof-key exchange (S256 PKCE) is mandatory** for authorization
  flows — the party redeeming a code must prove it is the party that
  began the flow.
- **ID tokens are signed with elliptic-curve keys (ES256)** and verified
  against the issuer's published key set. Any relying party can verify
  a token's signature independently; no shared secret is involved.
- **There are no refresh tokens.** Sessions are re-established by
  signing in again, not by presenting a long-lived bearer artifact.
  The platform accepts the friction because the alternative — durable
  tokens whose theft is durable access — is the worse trade for a
  system whose whole value is the integrity of its identities.

## The watch

An issuer's configuration is itself an attack surface: a quietly added
client, a widened grant, a rotated key would each be invisible in
ordinary operation. So GENNYAuth's live surface — its clients, grants,
principals, keys, and zone state — is continuously compared against a
signed baseline by the auth watch (published in this repository at
`auth/watch/auth_watch.py`). Drift is classified by severity; drift on
the authentication path is treated as critical and escalated
immediately, and attributed changes are folded into the baseline only
after they are explained. The issuer does not merely authenticate the
platform. It is itself kept under the same discipline it enforces:
nothing about who may act changes silently.
