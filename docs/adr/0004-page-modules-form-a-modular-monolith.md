# Make page modules the modular monolith boundary

douban-plus continues to ship as one userscript, but `subject` and `personage` are independent page modules rather than folders within a horizontal technical-layer architecture. Each module owns its page-specific UI, domain types, DOM extraction, external read/write adapters, runtime lifecycle, and styles; `main` may import only its public `index.ts` entry point, while modules may depend only on shared, page-agnostic primitives. This makes page ownership explicit without changing userscript behavior, and prevents the growing `subject` feature set from becoming a de facto global application layer.

## Consequences

- Migrate `subject` first and use its final public boundary as the template for `personage`.
- 共享代码是 `src/shared/`：只放页面无关的 UI、样式、HTTP、缓存与 DOM 原语；它不能导入页面模块，页面模块也不能互相导入或深层导入另一个模块的实现。跨页面复用的领域特性放在 `src/domains/`（ADR-0005），不属于页面模块之间的互相依赖。
- CI 用 Oxlint 的 `douban-plus/page-module-boundaries` 检查生产代码的导入边界，并用 `tests/architecture/page-module-boundaries.test.ts` 验证各页面入口的公开导出。
- `subject` 的全局页面类型、提取器、API 适配器、运行时与页面样式已迁入模块，没有留下转发层；`modules/` 现在只容纳页面模块（每个对应一个 `PageMount`）。
- Production code may access a page module only through its `index.ts` API. White-box unit tests remain implementation-owned tests and may directly import internal seams; public-entry tests separately lock the published contract.
