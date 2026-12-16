# Make page modules the modular monolith boundary

douban-plus ships as one userscript. Each page module owns its `PageMount`, page-specific UI, domain types, DOM extraction, external read/write adapters, runtime lifecycle and styles. `src/main.ts` registers pages through their public `index.ts` entries. Page modules may depend on page-independent primitives in `src/shared/` and reusable domain features in `src/domains/` ([ADR 0005](0005-review-reader-is-an-independent-domain-module.md)). This keeps page ownership explicit as new pages are added and prevents `subject` from becoming a global application layer.

## Consequences

- 共享代码是 `src/shared/`：只放页面无关的 UI、样式、HTTP、缓存与 DOM 原语；它不能导入页面模块，页面模块也不能互相导入或深层导入另一个模块的实现。跨页面复用的领域特性放在 `src/domains/`（ADR-0005），不属于页面模块之间的互相依赖。
- CI 用 Oxlint 的 `douban-plus/page-module-boundaries` 检查生产代码的导入边界，并用 `tests/architecture/page-module-boundaries.test.ts` 验证各页面入口的公开导出。
- `subject` 的全局页面类型、提取器、API 适配器、运行时与页面样式已迁入模块，没有留下转发层；`modules/` 现在只容纳页面模块（每个对应一个 `PageMount`）。
- Production code may access a page module only through its `index.ts` API. White-box unit tests remain implementation-owned tests and may directly import internal seams; public-entry tests separately lock the published contract.
