- Do not preserve backward compatibility. Remove obsolete paths instead of adding compatibility layers, fallbacks, or migrations.
- Choose the simplest implementation that fully meets the current requirements. Avoid speculative abstractions, configuration, andindirection.
- Grow the system in layers. Start from the smallest version that works end to end, and add each new capability on top of a product that already works. Never trade a working product for unfinished complexity.
- Keep components modular and concerns clearly separated.
- Prefer established, well-maintained libraries when they reduce overall complexity or improve reliability. Do not reimplement common functionality without a clear reason.
- Lean on the dependencies already in the project before writing your own implementation or adding packages. Do not assume a library lacks a capability without checking its documentation and types.
- Make architectural decisions for the long term. Do not accept a stopgap that only works for now and is meant to be replaced later.

## Design tokens

- A module owns its own boundaries. Whether a module's visual surface is shared is something that module has to declare — a class another module happens to reuse is not a declaration.
- Cross-module consistency covers only boundaries declared shared: entries in `CONTEXT.md` and files under `src/shared/styles/` and `src/shared/components/`. Everything else belongs to the module that defines it; matching it from outside is a guess, not consistency.
- Before aligning anything to another module, name where that boundary is declared. If there is no declaration, the boundary is local: keep it inside the module instead of reaching into another module's private stylesheet.
- Inside a module, visuals come from `src/shared/styles/tokens.css` — use `--atv-*` as named instead of inventing per-module colors, radii, type sizes, durations or easing.
- `rgb(255 255 255 / N%)` shades that are not in the token set are not a new token: pick the nearest canonical step (`--atv-text-primary/emphasis/secondary/tertiary`, `--atv-bg-elevated/hover/hover-strong`, `--atv-border-subtle/medium/strong`).
- Type sizes come from the ladder (`--atv-type-title`…`--atv-type-micro`), weights from `--atv-font-weight-*`, motion from `--atv-duration-*` + `--atv-ease-out`.
- Green is the module's single accent: primary actions, pressed pills and selected rows only. Icons and passive state badges stay neutral.

## Agent skills

### Issue tracker

Issues and PRs are tracked on GitHub Issues. External PRs are treated as a triage surface. See `docs/agents/issue-tracker.md`.

### Triage labels

The standard five triage labels are used. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context — one `CONTEXT.md` at the repo root. See `docs/agents/domain.md`.
