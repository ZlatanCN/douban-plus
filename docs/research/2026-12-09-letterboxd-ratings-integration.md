# Letterboxd 评分接入调研

核对日期：2026-12-09。

## 建议

以 **与现有评分卡零视觉偏差** 为验收要求，采用自绘评分卡方案。Letterboxd 数据通过获准的 API 或明确授权的来源取得，展示直接复用现有 `RatingPanel` 和 `ExternalRating`。官方 iframe 由 Letterboxd 渲染自带图表和标识，因此只作为调研验证，不进入产品方案。 [官方嵌入指南](https://letterboxd.com/about/embed-our-ratings/) · [API 准入说明](https://letterboxd.com/api-beta/access/)

## 已验证的官方嵌入能力

- 官方支持 Letterboxd slug、IMDb ID 和 TMDB ID，验证使用 `https://embed.letterboxd.com/imdb/{ttId}/embed-histogram/?noTitle=true`。组件内的图表、字号与排版由 Letterboxd 提供。 [官方嵌入指南](https://letterboxd.com/about/embed-our-ratings/)
- 在真实豆瓣《奥本海默》页，用 Magpie 临时将 `tt15398776` 的官方 iframe 附加到当前评分区下方。浏览器识别到评分分布、`4.2` 及 `Powered by Letterboxd`。验证后移除临时 DOM。这证明该豆瓣页面与该网络下可嵌入。剧集样本《绝命毒师》的直接组件请求遇到源站验证页，无法据此判断有无该作品或评分。 [豆瓣《奥本海默》](https://movie.douban.com/subject/35593344/) · [Letterboxd 官方组件样本](https://embed.letterboxd.com/imdb/tt15398776/embed-histogram/?noTitle=true)
- 官方组件受跨域 DOM 读取限制，iframe `load` 事件只能表示导航完成，无法分辨评分、无评分或验证页。 [同源政策](https://developer.mozilla.org/en-US/docs/Web/Security/Same-origin_policy)
- 两个真实样本的 IMDb 和 TMDB 路由各自重定向至相同 Letterboxd 影片；未命中也可能返回 HTTP 200。先由官方嵌入入口处理外部 ID。无需为了首版新增 TMDB 密钥、猜影片 slug 或后台批量探测 `/tmdb/`；Letterboxd 说明普通 TMDB 跳转可触发影片导入。官方明确指出 TMDB 跳转方式不支持限定剧和迷你剧，IMDb 路由对其它剧集/季的覆盖仍需单独核验。 [搏击俱乐部 IMDb 路由](https://letterboxd.com/imdb/tt0137523/) · [肖申克的救赎 IMDb 路由](https://letterboxd.com/imdb/tt0111161/) · [影片数据说明](https://letterboxd.com/about/film-data/) · [嵌入限制](https://letterboxd.com/about/embed-our-ratings/)

## 自绘评分卡：获得授权后接入

- 官方 API 按申请开放，指南排除私人或个人项目等用途。Douban Plus 是开源 userscript，是否接受这个公开集成需由 Letterboxd 确认。公开文档要求 OAuth，未授权请求返回 401。文档将旧 `GET /film/{id}` 和 `GET /film/{id}/statistics` 分别标为弃用并指向 production 和 statistics 接口。获准后以授权版本明确 IMDb ID 映射、稳定作品 ID、加权评分及评分人数的响应结构，再锁定调用契约。若官方要求保密客户端凭据，凭据只能留在服务端。 [API 准入说明](https://letterboxd.com/api-beta/access/) · [官方 API 文档](https://api-docs.letterboxd.com/)
- 公开影片 JSON-LD 可观察到 `aggregateRating.ratingValue`、`ratingCount` 和 `reviewCount`。帮助中心说明这些元数据用于搜索爬虫，并把自定义数据集成指向 API 指南。使用条款限制未经授权的自动提取。浏览器能读到数据、`GM_xmlhttpRequest` 能跨域请求，都不等于允许在扩展中自动获取并重新展示。差异化部署也应以授权为准。 [评分展示帮助](https://support.letterboxd.com/api/v2/help_center/articles/search.json?query=display%20or%20embed) · [Terms of Use](https://letterboxd.com/legal/terms-of-use/) · [公开影片样本](https://letterboxd.com/film/fight-club/)
- 获准后，增加一个来源适配器和 `RatingResultMap` 条目，复用 `buildContext`、`resolveAll`、`useExternalRatings` 的渐进发布、取消与切页保护。提取 IMDb 当前的单评分渲染分支供两个来源使用，共用卡片宽度、数字和计数排版、星级、来源链接交互、Skeleton、入退场。为保持同一阅读口径，建议把 Letterboxd 原始 5 分制乘以 2，仅在展示时按现有逻辑保留一位小数，来源说明保留原始 5 分制。新增的视觉资产仅为来源 Logo。评分人数用 rating count，避免和 reviews 混淆。快照与验证目标缓存已有通用实现，是否启用、保留时长以及使用 GM 请求还是普通 fetch，都按授权和实际访问方式决定。独立诊断未匹配、无评分、响应不合法和网络失败。 [结果模型](../../src/modules/subject/resolve/types.ts) · [评分编排](../../src/modules/subject/resolve/orchestrate.ts) · [运行时](../../src/modules/subject/runtime/use-external-ratings.ts) · [评分卡](../../src/modules/subject/ratings/external-rating.tsx) · [快照保存](../../src/modules/subject/api/external-ratings/shared/snapshot-store.ts) · [评分结果模型](../../src/modules/subject/api/external-ratings/outcome.ts)

## 实施验证

用等值输入并排验证 IMDb 与 Letterboxd 的尺寸、文字基线、星级、计数、Skeleton、链接焦点和窄屏布局。Logo、来源名称和实际分数与计数随数据变化。用固定样本覆盖同名改编、翻拍、重定向身份冲突、无评分、鉴权失败、取消以及切页，联网抽查单独记录。
