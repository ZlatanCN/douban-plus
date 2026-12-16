# Domain docs

How the engineering skills should consume this repo's domain documentation.

## Before exploring, read

- **`CONTEXT.md`** at the repo root — the single context for this repo. It carries the domain glossary and the architecture, module layout, rating pipeline, and harness notes that the code assumes.
- **`docs/adr/`** — read the ADRs that touch the area you are about to work in. ADRs are historical records: they explain why a decision was made, and later notes in the same file may amend or supersede it.
- **`docs/design/`** — long-form design discussions behind a feature, including the confirmed boundaries and sample evidence.

There is no `CONTEXT-MAP.md` and no per-directory `CONTEXT.md`; this repo is deliberately single-context. If `CONTEXT.md` is missing, proceed silently rather than proposing one.

## Use the glossary's vocabulary

When your output names a domain concept (in an issue title, a refactor proposal, a hypothesis, a test name), use the term as defined in `CONTEXT.md`. Don't drift to synonyms the glossary explicitly avoids — for example 「短评」 and 「影评」 are different sections with different routes, and 「作品图集总览页」 is not 「剧照页」.

If the concept you need isn't in the glossary yet, that's a signal — either you're inventing language the project doesn't use (reconsider) or there's a real gap (note it for `/domain-modeling`).

## Flag ADR conflicts

If your output contradicts an existing ADR, surface it explicitly rather than silently overriding:

> _Contradicts ADR-0013 (single accent role) — but worth reopening because…_

When you resolve such a conflict by changing direction, record the amendment in the ADR itself rather than leaving the old rule standing.
