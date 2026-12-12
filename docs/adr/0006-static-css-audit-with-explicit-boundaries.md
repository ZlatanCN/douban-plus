# CSS audit with source and host DOM evidence

The CSS audit combines PostCSS rule parsing with JavaScript/TypeScript/JSX AST evidence. Exact class, ID, and JSX tag evidence is checked before dynamic class prefixes so a broad template such as `atv-${name}` cannot taint unrelated selectors that already have exact source evidence. Runtime class, DOM selector, and attribute expressions are recorded separately; they do not by themselves prove that a CSS rule is live or dead.

Selectors that target Douban's host DOM use checked-in HTML evidence. The audit reads HTML fixtures under `tests/fixtures/`. Commit `c2933df9` retired the SMS, password and QR-code host snapshots together with the login frame theme when `LoginModal` switched to direct Passport requests. A host selector that does not match any declared fixture becomes a dead-rule finding; if no host fixture is supplied, it remains unverified.

The audit removes keyframe child selectors from document-selector analysis and uses JSX tag evidence for browser-owned pseudo-elements such as `dialog::backdrop`. State pseudo-classes and pseudo-elements are checked against their structural target in the declared DOM evidence; this does not replace visual or interaction tests.

## Consequences

- `pnpm lint` runs the static audit (`node scripts/css-audit/index.mjs`) and fails on parser errors, dead CSS findings, or any remaining unverified CSS selector branch.
- The audit never deletes CSS automatically. A newly introduced host selector requires a fixture for its supported host state or must be removed.
- The zero-unverified result is scoped to the source evidence and checked-in host DOM matrix. It does not prove computed layout, visual quality, every viewport, or unlisted future Douban states; those remain browser QA responsibilities.
- PurgeCSS safelists are not verification evidence. A local production-bundle spike confirmed that raw Playwright/Chromium CDP sees the dynamically injected userscript stylesheet, including when `sourceURL` is empty. Full CDP coverage remains a separate layer until route/state scenarios and source-offset/selector-branch mapping are in place.
