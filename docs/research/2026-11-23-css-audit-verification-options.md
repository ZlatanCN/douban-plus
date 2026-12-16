# CSS audit verification options

> [ADR 0006](../adr/0006-static-css-audit-with-explicit-boundaries.md) records the current audit. `pnpm lint` runs `node scripts/css-audit/index.mjs`. This note records the evidence behind that design, not open work.

## Findings

The original audit printed 1,687 `unverified` rows and exited successfully. Most were false positives: it checked the broad dynamic class prefix `atv-` before checking exact class evidence, so dynamic templates tainted unrelated selectors already present in JSX. Checking exact evidence first reduced the selector boundary count to 117; those rows all came from `login-frame-theme.ts`.

Magpie Browser inspection of the current Douban login page identified SMS, password, and QR-code states. The theme also contained legacy selectors absent from all three states, including `.login-box`, `.account-tab a`, generic `.error`/`.tip` variants, and `.qrcode` variants. The audit originally used sanitized structural snapshots in `tests/fixtures/login-frame/`. Commit `c2933df9` removed those fixtures and the theme when login switched to direct Passport requests.

The audit separates dynamic runtime-expression locations from CSS selector results. It uses exact source evidence for project-owned selectors and HTML fixtures for host selectors. Missing host fixtures leave selectors unverified; selectors absent from supplied fixtures become dead-rule findings. The audit fails on parser errors, dead findings, or unverified CSS branches. The 2026-11-30 run recorded 0 dead findings and 0 unverified branches, with 64 dynamic expression sites separately inventoried in JSON. This is scoped to current source evidence and the checked-in host DOM matrix; it does not prove computed layout or future Douban markup.

The Happy DOM exception was a security-boundary diagnostic, not a failed test assertion. Happy DOM v21 disables iframe page loading by default to prevent SSRF when parsing untrusted HTML. An iframe with `src="about:blank"` logs `NotSupportedError`; the test fixture now uses `srcdoc` without an explicit `src`, so it preserves the host iframe case without requesting a page. Do not enable iframe page loading globally to suppress this diagnostic. [Happy DOM v21 release notes](https://github.com/capricorn86/happy-dom/releases) · [Happy DOM SSRF advisory](https://github.com/capricorn86/happy-dom/security/advisories/GHSA-c8p4-j97h-3vg8)

## Existing approaches

| Approach | What it proves | Adversarial limitation |
| --- | --- | --- |
| PostCSS/AST plus host DOM fixtures | Deterministically checks project class/ID/tag evidence, host selector matches, custom-property dependencies, keyframes, and unresolved variables. | Source token evidence is not computed-style evidence. Host coverage is only as complete as its declared fixtures, which must be refreshed when Douban changes its DOM. |
| PurgeCSS | Extracts selector tokens and can prune unmatched CSS; custom extractors and safelists handle generated names. | A safelist means “keep this selector”, not “prove this selector matches the DOM.” It does not run application code, so it is not a complete-verification gate. [PurgeCSS safelisting](https://www.purgecss.com/safelisting) |
| Puppeteer CSS Coverage | Measures stylesheet rule ranges used during browser scenarios. | It sees only exercised scenarios. Its high-level wrapper skips some dynamically inserted styles without `sourceURL`. [Puppeteer Coverage](https://pptr.dev/api/puppeteer.coverage) · [Puppeteer implementation](https://github.com/puppeteer/puppeteer/blob/main/packages/puppeteer-core/src/cdp/Coverage.ts) |
| Playwright with raw Chromium CDP | The repository already has Playwright. CDP can report used rule offsets, and `CSS.getMatchedStylesForNode` returns matched selector-list indexes. [Playwright CDP session](https://playwright.dev/docs/api/class-browsercontext#browser-context-new-cdp-session) · [Chrome CSS protocol](https://chromedevtools.github.io/devtools-protocol/tot/CSS/) | Chromium-only; coverage is limited to tested routes, viewports, media, and interactions. A production-bundle spike on the movie-home fixture confirmed that the userscript's dynamically injected stylesheet appears through the GM shim even with an empty `sourceURL`; raw CDP read its 214,803-character text and returned 117 usage records, 116 mapped to the userscript sheet. This proves the injection path for that fixture only, not full module coverage or real manager behavior. |

## Decision

Keep the deterministic AST audit and add explicit host DOM evidence; do not replace evidence with a safelist or a smaller warning count. Any selector without source or fixture evidence must fail lint. The successful CDP spike makes raw Playwright/CDP a viable next layer for rules whose validity depends on runtime interaction evidence. Before it gates lint, add a declared scenario matrix and map rule offsets and selector-list branches back to source.

Vitest can configure Happy DOM through `environmentOptions.happyDOM`; enabling iframe loading is unsafe for tests that parse host HTML. [Vitest environment options](https://vitest.dev/config/environmentoptions) · [Happy DOM settings](https://github.com/capricorn86/happy-dom/wiki/IBrowserSettings)
