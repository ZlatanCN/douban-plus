# Douban Plus 跨模块 Oxlint 规则研究

首批建议做两项。用 Oxlint 内置规则限制特权 HTTP 导入，避免绕过统一的请求生命周期。增加一条窄范围自定义规则，消除点击接管判断的三处重复，保护原生链接行为。页面模块导入隔离已有 CI 测试，适合随后迁移到 Oxlint 获得编辑时诊断。调查基于提交 `0e2f357` 与本地 Oxlint `1.93.0`。

## 当前检查覆盖

`pnpm lint` 执行 Ultracite、Stylelint 和 CSS audit。CI 另跑 TypeScript 检查及 Vitest。现有本地 `douban-plus` 插件只有两条规则，分别要求忙碌按钮使用 `BusyButtonContent` 和 JSX 图片使用 `SafeImage`。页面模块的 Oxlint overrides 只显式列出 `movie-home`、`subject`、`personage` 的别名路径，架构测试则扫描全部页面模块，覆盖相对导入和字面量动态导入，并单独检查入口导出。当前 `oxlint src` 无诊断。 [package.json:28](../../package.json#L28) · [CI:29](../../.github/workflows/ci.yml#L29) · [oxlint.config.ts:14](../../oxlint.config.ts#L14) · [oxlint-plugin.mjs:71](../../scripts/oxlint-plugin.mjs#L71) · [page-module-boundaries.test.ts:19](../../tests/architecture/page-module-boundaries.test.ts#L19)

| 优先级 | 候选 | 采用理由 |
| --- | --- | --- |
| P1 | 特权 HTTP 入口 | 唯一合法调用点已存在，内置规则可以锁定。 |
| P1 | 原生链接的点击接管 | 已有共用接口，发现三个可复现的重复判断。 |
| P2 | 页面模块导入所有权 | 已有 CI 检查，增量是编辑时诊断与消除不完整的别名限制。 |
| P2 | HTML 渲染入口与原生 `dialog` 创建点 | 两条边界都有稳定的调用形态及少量明确的归属。 |
| P3 | 生产 CSS 加载入口与类型感知 Promise 检查 | CSS 入口已有唯一写法。Promise 检查需要先接通工具并审视存量。 |
| 测试 | 路由、分页与原生提交 | 正确性取决于响应、时序或用户动作。 |

## P1 原生链接的点击接管

`isPlainPrimaryClick` 已定义主按钮及四个修饰键判断。日记阅读器复制了同一个谓词，全部剧照和讨论列表各手写了一次反向判断。四处都是静态可辨认的同一组合。短评、影评和演职员入口已经采用 `handleNativeNavigationLink`，该接口还处理 `defaultPrevented` 与锁定状态。迁移时，纯判断使用 `isPlainPrimaryClick`，负责拦截浏览的入口按需采用 `handleNativeNavigationLink`。 [共享谓词](../../src/shared/utils/click.ts#L1) · [日记复制](../../src/domains/note-reader/note-identity.ts#L15) · [全部剧照](../../src/modules/subject-all-photos/presentation/page.tsx#L77) · [讨论列表](../../src/modules/subject/discussions/discussions-section.tsx#L123) · [导航接口](../../src/shared/runtime/native-navigation.ts#L13)

- **命中。** 首版只识别同一事件绑定上的完整五项判断，覆盖正向 `&&` 和反向 `||`、不同顺序及括号。豁免谓词定义文件。单独判断修饰键、键盘快捷键和表单 `preventDefault()` 照常通过。 [共享谓词](../../src/shared/utils/click.ts#L1)
- **验证。** CLI 样例复现三个重复形态。行为测试检查普通点击就地打开、修饰键点击保留原生链接、已经取消的事件保持原样。规则无需自动重写，因为纯判断和接管导航的接口承担的职责不同。 [导航接口](../../src/shared/runtime/native-navigation.ts#L13) · [原生导航测试](../../tests/runtime/native-navigation.test.ts)

## P2 页面模块导入所有权

ADR 0004 把页面模块定义为组合层。`src/main.ts` 注册八个页面，`domains` 承载跨页面复用。现有架构测试已覆盖大部分行为，Oxlint 的增量主要是即时诊断和去掉部分覆盖的别名名单。测试中的 `modules/photo-reader`、`modules/review-reader` 例外仍引用旧位置，两个 reader 目前位于 `domains`，新规则无需继承该例外。 [ADR 0004](../adr/0004-page-modules-form-a-modular-monolith.md#L8) · [main.ts:18](../../src/main.ts#L18) · [page-module-boundaries.test.ts:97](../../tests/architecture/page-module-boundaries.test.ts#L97) · [subject-page.tsx:4](../../src/modules/subject/runtime/subject-page.tsx#L4)

- **命中。** 在 `src` 的 JS/TS 文件上检查 `ImportDeclaration`、有 `source` 的 re-export 和字面量 `ImportExpression`。将 `@/` 与 importer 相对路径归一到 `src`，按完整目录段提取 `modules/<page>`。跨页面、`shared` 或 `domains` 反向引用页面、`main.ts` 深入页面内部都报错。类型导入和副作用导入同样形成模块依赖。内置 `no-restricted-imports` 适合按说明符限制静态导入，完整的相对路径与 importer 所有权适合项目插件。 [tsconfig.json:20](../../tsconfig.json#L20) · [Oxlint no-restricted-imports](https://oxc.rs/docs/guide/usage/linter/rules/eslint/no-restricted-imports.html) · [Oxlint JS 插件](https://oxc.rs/docs/guide/usage/linter/js-plugins.html)
- **放行及验证。** 同页面相对导入、任意页面引用公共 domain、`main.ts` 引用八个公开目录入口与测试白盒导入应通过。用一对 alias/relative 用例验证同一违规路径会得到相同结果，另测 re-export、动态导入、路径分段、相似模块名和 `main.ts` 深层导入。计算型动态导入和 CSS 导入图在这条规则之外。保留架构测试对八个公开导出形状的独立断言。 [page-module-boundaries.test.ts:128](../../tests/architecture/page-module-boundaries.test.ts#L128)

## P1 特权 HTTP 与原生传输

`request.ts` 是生产代码唯一的 `GM_xmlhttpRequest` 使用点。`gmRequest` 统一 15 秒默认超时、单次结算、取消监听清理和响应缺失的区分。原生导航另外校验发起与重定向后的地址，并通过取消控制器和请求顺序保护页面状态。 [request.ts:1](../../src/shared/utils/request.ts#L1) · [request.ts:29](../../src/shared/utils/request.ts#L29) · [native-navigation.ts:94](../../src/shared/runtime/native-navigation.ts#L94) · [native-navigation.ts:169](../../src/shared/runtime/native-navigation.ts#L169)

- **命中。** `src` 中除 `src/shared/utils/request.ts` 外，限制模块 `$` 的 `GM_xmlhttpRequest` 命名导入及直接再导出，重命名以 imported 名称判断。使用内置 `no-restricted-imports` 的 `paths[].importNames`。用当前版本实测，别名导入和命名再导出均报错，同一命名空间导入也会报错，其他 `$` 命名导入通过。另一个 override 若重设同一 rule，实测会替换原有选项，因此把两组限制合并进各自最终生效的配置，并用 `--print-config` 检查。 [Oxlint no-restricted-imports](https://oxc.rs/docs/guide/usage/linter/rules/eslint/no-restricted-imports.html) · [vite.config.ts:84](../../vite.config.ts#L84)
- **放行及验证。** 正常 `gmRequest` 消费者、同源 `view.fetch`、Rexxar 的页面 realm `FormData`、为上传进度使用的原生 XHR、从 `$` 导入其他授权能力都应通过。用别名导入和直接再导出检验拒绝，用上传、同源写入和请求适配器本体验证放行。POST 能否重试取决于是否产生副作用，IMDb GraphQL 的 POST 是读。保留请求响应丢失不重放、超时后迟到回调、上传取消和导航请求抢占测试。 [legacy-responses.ts:325](../../src/shared/components/media-responses/legacy-responses.ts#L325) · [rexxar-comments.ts:334](../../src/shared/utils/rexxar-comments.ts#L334) · [upload-api.ts:233](../../src/domains/photo-upload/upload-api.ts#L233) · [IMDb query.ts:111](../../src/modules/subject/api/external-ratings/imdb/query.ts#L111) · [request.test.ts:174](../../tests/utils/request.test.ts#L174) · [upload-api.test.ts:225](../../tests/domains/photo-upload/upload-api.test.ts#L225) · [native-navigation.test.ts:14](../../tests/runtime/native-navigation.test.ts#L14)

## P2 HTML 渲染入口、弹窗和 CSS

- **HTML 渲染入口。** 现有 `react/no-danger` 覆盖显式 JSX 属性。`HtmlContent` 通过 props 对象构造唯一的渲染入口，并在传入 DOM 前消毒。建议补一条针对静态 `.innerHTML`、`.outerHTML` 写入、`insertAdjacentHTML()` 和 `dangerouslySetInnerHTML` 对象属性的规则，唯一允许的渲染入口是 `HtmlContent`。扫描发现五处 `innerHTML` 读取、零处上述 DOM 写入和一处对象属性渲染入口。允许这些读取、丢弃 raw prop 的解构和 detached `DOMParser` 提取，分别用样例锁定。现有浏览器测试负责验证实际消毒和渲染效果。 [HtmlContent](../../src/shared/components/common/html-content.tsx#L258) · [日记解析](../../src/domains/note-reader/note-api.ts#L285) · [组件测试](../../tests/components/common/html-content.test.tsx) · [浏览器测试](../../tests/visual/html-content.ts)

- **弹窗。** 在生产 JS/TS 中捕获 JSX 宿主标签 `<dialog>` 和静态 `document.createElement('dialog')`，首版仅识别明确的 DOM 创建形态。放行 `ModalShell` 本体和现存 Global Search，本项目的 Search 自行调用 `showModal()` 和 `close()`，并使用原生选择器判断其他模态状态。让 `<ModalShell>`、`<ReaderModal>`、`<Dialog>` 组件名、`querySelector('dialog…')` 和读取宿主弹窗保持合法。用静态标签、字面量创建及以上非例检查诊断精度。焦点栈、Escape 优先关闭图片预览、同实例重开和 drawer 退场继续由现有行为测试验证。 [CONTEXT.md:471](../../CONTEXT.md#L471) · [modal-shell.tsx:214](../../src/shared/components/modal/modal-shell.tsx#L214) · [global-search.tsx:140](../../src/shared/components/layout/search/global-search.tsx#L140) · [use-modal-accessibility.ts:22](../../src/shared/components/modal/use-modal-accessibility.ts#L22) · [modal-shell.test.tsx:137](../../tests/components/modal-shell.test.tsx#L137) · [reader-modal.test.tsx:77](../../tests/components/reader-modal.test.tsx#L77)
- **CSS 入口。** 对生产 JS/TS 的静态导入、再导出和字面量动态导入检查实际路径后缀 `.css`，同时识别带查询串的写法。允许 `src/main.ts` 的动态 `import('./styles.css')`，拒绝任意模块直接加载和入口静态加载全局 CSS。CSS 清单内部的 `@import`、Vite 构建时读取启动样式、独立 login frame 的 scoped 样式机制保持合法。用入口动态导入、静态导入和组件 `import('./module.css?inline')` 检验规则。路由匹配后才加载和盖层生命周期继续用启动或构建测试验证。 [main.ts:29](../../src/main.ts#L29) · [styles.css](../../src/styles.css) · [vite.config.ts:16](../../vite.config.ts#L16) · [page-startup.ts:14](../../src/shared/runtime/page-startup.ts#L14)
- **CSS 所有权。** 所有增强页面加载同一份样式清单。Subject 的 `.atv-review-modal-body .image-container` 能命中 `review-reader` 的共享模板，该模板也用在 Movie Home、People、Subject Reviews。CSS audit 的存活判断依赖任意一项精确 token 证据，对路径归属不做比较。调查中现有 audit 通过，内存探针里用 Personage 的 token 也能让 Subject 下的 compound selector 通过。先把这个例子当作归属审查线索。若未来需要查 selector owner，使用现有 PostCSS selector parser 和明确的共享类归属，实际渲染效果通过选择器与视觉回归验证。 [review-content.css:2](../../src/modules/subject/styles/review-content.css#L2) · [review-modal.tsx:81](../../src/domains/review-reader/review-modal.tsx#L81) · [movie-home reviews.tsx:160](../../src/modules/movie-home/presentation/reviews.tsx#L160) · [people writing.tsx:368](../../src/modules/people/presentation/writing.tsx#L368) · [subject-reviews page.tsx:180](../../src/modules/subject-reviews/presentation/page.tsx#L180) · [CSS audit index.mjs:14](../../scripts/css-audit/index.mjs#L14) · [selector.mjs:3](../../scripts/css-audit/selector.mjs#L3)

## P3 类型感知的异步检查

`--print-config` 显示 Ultracite 预设已把 `typescript/no-floating-promises` 和 `typescript/no-misused-promises` 设为 `deny`。本地运行 `oxlint --type-aware src/main.ts` 返回 `Failed to find type-aware linter executable`，因此当前交付无法验证真实类型诊断。`tsc` 与普通 Oxlint 通过也无法证明这两条规则生效。 [package.json:28](../../package.json#L28) · [Oxlint 类型感知](https://oxc.rs/docs/guide/usage/linter/type-aware.html) · [Oxlint no-misused-promises](https://oxc.rs/docs/guide/usage/linter/rules/typescript/no-misused-promises.html)

- **命中与放行。** 第一条检查未处置的 thenable 表达式，`mountPageWhenReady()` 是待验证样本，即使函数内部已捕获启动失败。第二条按目标类型检查把 thenable 交给要求 `void` 的 JSX 或事件回调，`onClick={() => submit(onShare, onSuccess)}` 是待验证样本。用 `await`、将 Promise 返回给接受它的调用方以及带内部错误处理的显式 `void` 作反例。`void` 表明调用方有意丢弃返回值，是否处理 rejection 仍需看实现。 [main.ts:28](../../src/main.ts#L28) · [share-composer.tsx:89](../../src/shared/components/common/share-composer.tsx#L89) · [use-search-suggestion-request.ts:38](../../src/shared/components/layout/search/use-search-suggestion-request.ts#L38)
- **验证边界。** 单独接通类型感知检查器后，先验证上述一正一反和全量基线，再判断 CI 耗时与存量修复范围。取消传输和拒绝过期结果是两件事，原生导航用 `AbortController` 和序列检查，review reader 用 cleanup 标记拒绝过期更新。测试应验证请求抢占、卸载后结果和错误分支。 [native-navigation.ts:169](../../src/shared/runtime/native-navigation.ts#L169) · [use-review-content.ts:109](../../src/domains/review-reader/use-review-content.ts#L109)

## P3 共享路由定义

八个 `PageMount.matches` 已经委托给共享 `matchesPageRoute`，Vite 启动盖层也从共享定义生成。实际重复点发生在 reviews 目录路径，route table、fetch 防护和 extractor 分别维护匹配式，comments extractor 已有复用捕获规则的先例。先核对 reviews 的捕获、尾斜杠和终止边界，再决定是否收口。 [page-routes.ts:32](../../src/shared/runtime/page-routes.ts#L32) · [vite.config.ts:22](../../vite.config.ts#L22) · [subject-reviews fetch.ts:9](../../src/domains/subject-reviews/fetch.ts#L9) · [subject-reviews extract.ts:25](../../src/domains/subject-reviews/extract.ts#L25) · [subject-comments extract.ts:16](../../src/domains/subject-comments/extract.ts#L16)

如做 lint，限定到页面入口的 `PageMount.matches` 属性与它直接引用的同文件函数，检查是否委托给绑定到共享模块的 `matchesPageRoute` 并传 `enhancedPageRoutes` 成员。正例为入口内自写 host/path 谓词，反例为共享 helper、本地合法委托、URL 构造、查询参数解析、同源与重定向校验。目录 fetch/extract 的路径捕获目的不同，优先通过共享函数和行为测试验证。用例应覆盖真实页面注册表与构建生成的盖层对同一组 URL 的结果、错 host、同级目录、people 保留 slug，以及错 subject 的重定向。现有测例覆盖其中若干边界，本次未发现完整注册表与盖层的对照测试。 [page-mount.ts:1](../../src/shared/runtime/page-mount.ts#L1) · [page-mount.test.ts:21](../../tests/runtime/page-mount.test.ts#L21) · [people route.test.ts:33](../../tests/modules/people/route.test.ts#L33) · [subject-comments navigation.test.ts:69](../../tests/modules/subject-comments/navigation.test.ts#L69)

## 用运行时测试锁住分页和写入

三个抽屉已复用 `usePagedFeed`，另有 CSS reveal 和 StickyNav 使用 `IntersectionObserver`。光凭 observer 或 `next` 字段无法判断游标是否前进、筛选参数是否保留、切页后旧响应是否覆盖当前状态。类似地，IMDb 用 POST 读 GraphQL，而评论和上传需要区分已提交、请求失败与结果未知。优先补共享状态机的对照用例，覆盖重复下一页、切筛选后旧响应、两次点击最多一次写入、服务端结果未知时保留输入。 [分页状态机](../../src/shared/runtime/paged-feed.ts#L67) · [讨论分页测试](../../tests/modules/subject/discussions-feed.test.ts#L149) · [IMDb 读取](../../src/modules/subject/api/external-ratings/imdb/query.ts#L118) · [请求测试](../../tests/utils/request.test.ts#L174)

## 现有规则值得补的验证

- **BusyButtonContent。** 抽样基线中 32 个显式 `aria-busy` 的原生按钮都使用了共享内容组件。保留 CLI 正反样例，覆盖别名、忙碌标记、裸 spinner、普通禁用与面板 spinner。现有检查沿 JSX 子树查找，无法识别渲染函数内部或运行时拼装的文案。对实际忙碌状态，用组件测试断言 spinner 可见、普通标签隐藏、屏幕阅读器仍有状态，并在浏览器测按钮尺寸与对比度。 [现有规则](../../scripts/oxlint-plugin.mjs#L74) · [加载样式](../../src/shared/styles/loading.css#L48) · [People 关注测试](../../tests/modules/people/hero-actions.test.tsx#L897)
- **SafeImage。** 当前例外覆盖分层查看器、共享 `SafeImage` 自身与本地文件预览。保持例外按文件可审计。CSS 背景、视频 `poster` 和运行时富文本图片不属于 JSX `<img>` 检查，继续通过各自渲染入口和测试验证 CDN 重试。 [例外清单](../../oxlint.config.ts#L24) · [SafeImage 测试](../../tests/components/common/safe-image.test.tsx)

`DrawerSelect` 当前用于演职员和讨论。有些原生 `<select>` 是上传或设置表单字段。先延续共用组件与变量，避免全仓用标签名或按钮 class 猜测语义。CSS token 和选择器归属继续由 Stylelint、CSS audit 及视觉检查处理。 [DrawerSelect](../../src/shared/components/common/drawer-select.tsx#L12) · [上传表单](../../src/domains/photo-upload/upload-workbench.tsx#L526) · [CSS audit ADR](../adr/0006-static-css-audit-with-explicit-boundaries.md)

## 首批规则的验收方式

用 Oxlint `1.93.0` 的真实 CLI 运行最小正反样例，断言规则 ID、文件与位置。检查各路径的 `--print-config` 以确认同一 `src` 文件同时应用架构和传输约束。随后跑 `pnpm lint` 与相关 Vitest，用架构测试验证公开入口，用运行时测试验证导航、弹窗及请求行为。自定义规则沿用现有插件入口，先验证所依赖的 visitor 与 binding API。安装包的配置 schema 把 JS 插件标为 alpha，版本更新时这些最小样例也能检验接口兼容性。本次验证了普通 Oxlint、类型感知启动探测、CSS audit、内置导入规则的临时 CLI 样例，并运行了架构、原生导航、富文本和请求的相关测试（47 个通过）。候选规则仍处于提案阶段。 [oxlint.config.ts:17](../../oxlint.config.ts#L17) · [Oxlint JS 插件](https://oxc.rs/docs/guide/usage/linter/js-plugins.html)
