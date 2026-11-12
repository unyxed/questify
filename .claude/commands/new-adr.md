---
description: Create the next numbered Architecture Decision Record
argument-hint: <short decision title>
---

Create a new ADR titled **$ARGUMENTS**.

1. List `docs/adr/` and pick the next number (zero-padded to 4 digits).
2. Create `docs/adr/NNNN-kebab-title.md` using the template in `docs/adr/README.md`. Status starts as `proposed`.
3. Fill Context and Alternatives from the conversation; leave Decision and Consequences as a concrete proposal for the owner to accept.
4. Add the ADR to the index table in `docs/adr/README.md`.
5. Do not implement anything that depends on the decision until the owner marks it `accepted`.
