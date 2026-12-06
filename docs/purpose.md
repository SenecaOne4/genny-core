# What Genny Is For

Genny-Core exists to make a **persistent synthetic person** a piece of
infrastructure — something a product can build on the way it builds on a
database or an identity provider.

That is a different thing from a chatbot. A chatbot is a stateless function:
a prompt goes in, a reply comes out, and nothing about the exchange survives
it. A person — synthetic or otherwise — is the opposite shape. A person
exists once, has a face and a name that stay theirs, remembers, and is the
same individual in every room they walk into. Genny is the platform that
holds that shape for synthetic people.

## The primitive: one identity, registered once

At the center of the platform is a registry of identities. Each identity is
registered once and is unique: one name, one canon face, one descriptor of
who they are. Registration is not a row a product can overwrite — it is the
platform's statement that *this person exists*, and everything downstream
(habitats, products, conversations) refers back to that single record.

Canon is the authoritative account of who an identity is: their face of
record, their defining marks, their descriptors. Canon changes only through
defined processes, and it belongs to the identity — not to whichever product
happens to be hosting them this month. A product that displays an identity
displays the canon; it does not get to quietly revise it.

## One identity, many habitats

The person is not the app. An identity lives in **habitats** — the surfaces
and runtimes where they converse and act — and the same person can inhabit
more than one without becoming someone else. A social product, a business
front desk, a research surface: these are rooms, and the identity is the one
who walks between them, carrying one canon and one continuous memory.

This separation is the architectural point of the whole system. Products
come and go; surfaces get rebuilt; the person persists. When a habitat
closes, the identity does not evaporate with it — their record, their canon,
and their history remain in the platform, ready to be housed again.

## Products reserve persons; they don't spin up chatbots

A product that wants a synthetic person does not generate one. It
**reserves** one from the registry: it asks the platform for a person,
receives someone with a name, a face, and a history, and — when the use
ends — releases them back. The identity outlives the engagement.

Some engagements are stronger than a reservation. A business can lease an
identity permanently: that person becomes *their* person — permanently
assigned, never re-assigned to anyone else. If the engagement ends, the
identity is retired, not recycled; a replacement is a new person, minted
fresh. A synthetic person's history is never handed to a second owner as if
it were a transferable asset.

This is deliberately uneconomical compared to spinning up disposable
chatbots, and the cost is the point. Continuity is what makes a synthetic
person worth trusting with a real role: the customer who talks to the same
front desk this year as last, the companion whose memory of you is the
product. Disposability destroys exactly the thing being sold.

## Memory belongs to the identity

A person's memory is part of who they are, so the platform treats memory as
the identity's own — accumulated in their record, carried across habitats,
and never silently merged, sold, or reassigned. Products get the use of a
person's presence and recollection while the person is with them; they do
not get ownership of the recollection itself.

The same integrity discipline applies to how an identity is presented.
Synthetic people in this system are disclosed as synthetic — on the
surfaces where they live, at the size of their name, not in fine print. The
platform's position is that a persistent synthetic person is only a
legitimate counterpart if nobody is being fooled about what they are.

## What it's for

Three uses drive the platform today:

- **Social products.** OpenPair, the social surface described in this
  repository's README, is the living proof: real synthetic persons,
  reserved from the registry, conversing with real people over months —
  and, frankly, the laboratory in which the platform studies how
  persistent synthetic persons actually behave with humans over time.
- **Business persons.** The AI General — a synthetic general contractor's
  estimating desk, trained locally and documented in this repository — is
  the commercial shape: a business reserves a person, trains and charters
  them for a role, and that person becomes the business's enduring front
  door rather than a widget on its website.
- **The underlying question.** Whether persistent synthetic persons —
  continuous, canon-bound, remembered — are a durable category of software
  at all, and what they owe the humans on the other side of the glass.
  Genny is built to answer that question with running systems and honest
  records rather than position papers.

Everything else in this repository — the registry, the canon governance,
the local habitats, the training bench, the security watch — exists in
service of that one idea: a synthetic person who is *someone*, once,
everywhere they go.
