# 交接：用 Oxlint 拦截「导出必须在文件末尾」

## 目标

给仓库加一条自定义 Oxlint 规则 `douban-plus/exports-last`，用 lint 强制 `CONTEXT.md` 里已经写下、但目前只靠 review 遵守的约定，并把现存 9 个违例文件收敛掉。

验收：`pnpm lint` 无诊断，`pnpm run ci` 退出码 0，架构测试里新增的 fixture 断言能证明「行内 export 报错、末尾 export 放行」。

## 开始前

先确认工作区只剩这次要改的文件。仓库里常有其他 agent 未提交的改动（例如 `src/modules/people/album/**`），它们会让 `pnpm lint` 和 `pnpm exec oxlint src` 报出一堆无关诊断，验收结论因此不可信。动手前先 `git status --short`，必要时 `git stash -u` 隔离，收尾再恢复。

## 约定原文

`CONTEXT.md:545`（Key design decisions → Bottom exports）：

> All exports are declared at the bottom of each file via a single `export { ... }` block. Never use `export const` or `export function` inline.

这条只是文档约定。`oxlint.config.ts` 用的是 `ultracite/oxlint/{core,react,vitest}` 预设加 `scripts/oxlint-plugin.mjs` 自定义插件，没有任何等价规则；Biome 的 `style/useExportsLast` 已经随迁移弃用，不要再引 Biome。

## 现有基础设施

- 插件注册：`scripts/oxlint-plugin.mjs:76` 起的 `rules` 对象，当前有 `no-raw-html`、`page-module-boundaries`、`prefer-modal-shell`、`prefer-plain-primary-click`、`require-busy-button-content`。
- 规则文件：`scripts/oxlint-rules/*.mjs`，`export default { meta, create }`，用 `context.report({ messageId, node })` 上报（参考 `scripts/oxlint-rules/plain-primary-click.mjs:66-88`）。
- 配置：`oxlint.config.ts`，`jsPlugins: ["./scripts/oxlint-plugin.mjs"]`，`sourceFiles = ["src/**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}"]`，规则按 `overrides` 分文件类型开启。
- 规则测试：`tests/architecture/oxlint-rules.test.ts`。它把 `oxlint.config.ts`、`scripts/oxlint-plugin.mjs`、`scripts/oxlint-rules/` 复制到临时目录，写入 `fixtureSources`，真实跑一次 oxlint `--format json`，再用 `findingsFor(["规则名"])` 断言 `文件:行:列 规则码`。

## 规则语义

只挂 `Program` 访问器，遍历 `node.body`（AST 里 `Program.body` 是真语句，import 不算 export）：

1. 从后往前扫，找到末尾连续 export 声明的起点 `tailStart`（允许 `export { … }`、`export type { … }`、`export * from "…"`、`export default …` 连续出现）。
2. 对 `body` 中索引小于 `tailStart` 的每个 `ExportNamedDeclaration` / `ExportDefaultDeclaration` / `ExportAllDeclaration` 各报一次，`messageId: "exportsLast"`，消息文案建议：`Move exports into a single block at the bottom of the file.`
3. 只有 export、没有其它语句的文件（大量 `index.ts` 就是 `export { … }` 或 `export {}`）自然落在末尾块内，不报。

不要做的事：

- 不要限制「只能有一个 export 语句」。仓库里同类文件常见 `export { A, B };` 后面再跟 `export type { C };`，末尾连续多个 export 块要放行。
- 不要把规则开到 `tests/**`、`scripts/**`、`*.config.ts`：这些地方 `export default defineConfig({...})`、fixture 里的 `export const` 本来就是行内写法。只对 `sourceFiles` 开启，不需要 `excludeFiles`。
- 不要顺手改 `CONTEXT.md` 的措辞；规则实现后它就是被强制执行的原文。

参考实现（约 40 行，注意项目 ESLint 风格要求箭头函数、单引号转双引号两种写法以仓库现有规则文件为准）：

```js
const isExport = (node) =>
  node.type === "ExportNamedDeclaration" ||
  node.type === "ExportDefaultDeclaration" ||
  node.type === "ExportAllDeclaration";

const exportsLast = {
  meta: {
    messages: {
      exportsLast:
        "Move exports into a single block at the bottom of the file.",
    },
    schema: [],
  },
  create(context) {
    return {
      Program(node) {
        const { body } = node;
        let tailStart = body.length;
        for (let index = body.length - 1; index >= 0; index -= 1) {
          if (!isExport(body[index])) {
            break;
          }
          tailStart = index;
        }
        for (let index = 0; index < tailStart; index += 1) {
          if (isExport(body[index])) {
            context.report({ messageId: "exportsLast", node: body[index] });
          }
        }
      },
    };
  },
};

export default exportsLast;
```

## 落地步骤

1. 新建 `scripts/oxlint-rules/exports-last.mjs`，内容如上。
2. `scripts/oxlint-plugin.mjs`：顶部 `import { exportsLast } from "./oxlint-rules/exports-last.mjs";`，在 `rules` 里加 `"exports-last": exportsLast`（字母序插在 `"page-module-boundaries"` 附近）。
3. `oxlint.config.ts`：在 `overrides` 里加一条
   ```ts
   {
     files: sourceFiles,
     rules: { "douban-plus/exports-last": "error" },
   },
   ```
4. `tests/architecture/oxlint-rules.test.ts`：
   - 在 `fixtureSources` 里加两个 fixture，例如
     - `"src/domains/exports-last.ts"`：一行 `export const early = () => 1;`，后面跟 `const local = () => early();` 与 `export { local };` → 期望 1 条诊断，行号指向第一行。
     - `"src/domains/exports-last-ok.ts"`：`const early = () => 1;`，末尾 `export { early };\nexport type { Early };` → 期望 0 条。
   - 新增一个 `it(...)`，用 `findingsFor(["exports-last"])` 断言精确的行列与规则码（`douban-plus(exports-last)`），风格照抄同文件已有的 `it` 块。

## 需要一起修的 9 个文件

这些是当前 `src/` 下导出不在末尾的文件。修法统一：删掉行内 `export` 关键字，在文件末尾追加一个 `export { … }` 块（值导出在前，类型导出放 `export type { … }`）。改完必须逐个确认导出名与顺序没变、没有漏掉仅类型导出。

| 文件 | 行内导出 |
| --- | --- |
| `src/domains/subject-discussions/hobbit-city.ts` | 39 `fetchRegions`、65 `fetchHotCities`、71 `resolveCity`、96 `fetchCityProfile`、107 `searchRegions` |
| `src/domains/subject-discussions/studio/hobbit-calendar.tsx` | 13 `isoDay`、290 `HobbitCalendar` |
| `src/domains/subject-discussions/studio/hobbit-city.tsx` | 356 `HobbitCity` |
| `src/domains/subject-discussions/studio/hobbit-record-form.tsx` | 156 `HobbitRecordForm` |
| `src/domains/subject-discussions/studio/use-hobbit-panel.ts` | 22 `usePanel` |
| `src/shared/utils/snapshot-cache.ts` | 36 `createSnapshotCache` |
| `src/modules/people/album/photos.tsx` | 230 `AlbumPhotos` |
| `src/modules/people/album/settings.tsx` | 30 `AlbumSettings` |
| `src/modules/people/album/transport.ts` | 6 `AlbumLoginError`、57 `loadAlbumSession`、96 `uploadPhoto`、154 `removePhoto`、160 `saveAlbum`、216 `searchChannels` |

注意 `hobbit-calendar.tsx`、`hobbit-city.tsx`、`hobbit-record-form.tsx`、`album/*.tsx` 里组件的 `Props` 类型、内部辅助函数不能跟着挪；只搬 `export` 关键字与末尾汇总块。`transport.ts` 有 `class` 与多个 `async function`，末尾汇总写一行即可。

## 验收与提交

1. `pnpm exec oxlint src` — 除 0 条外，把修复前/后的诊断数记下来验证规则真的在跑（修复前应报 9 个文件、共 19 处）。
2. `pnpm run typecheck`、`pnpm exec vitest run tests/architecture` 通过。
3. `pnpm build` 重新生成 `dist/douban-plus.user.js`（修复改动了打包源码，userscript 必须同步）。
4. `pnpm run ci` 退出码 0（lint / typecheck / vitest / build / E2E / 富文本夹具）。

建议拆两笔本地提交，中文、`type(scope): 说明` 格式：

1. `chore(lint): 新增导出位置规则并要求 export 落在文件末尾` — `scripts/oxlint-rules/exports-last.mjs`、`scripts/oxlint-plugin.mjs`、`oxlint.config.ts`、`tests/architecture/oxlint-rules.test.ts`。
2. `refactor(src): 收敛行内导出到文件末尾` — 上述 9 个文件 + `dist/douban-plus.user.js`。

第一笔提交单独存在时 `pnpm lint` 会红（默认约定如此，因为修违例依赖规则）；如果需要每笔都绿，就反过来先修 9 个文件、再加规则，或者合成一笔 `chore(lint): 用 Oxlint 强制导出落在文件末尾`。优先选「合成一笔」，仓库其它同类改动（如 `prefer-safe-image`）都是规则与存量一起改。
