<h1>
  <img src="./assets/readme/hero.svg" width="100%" alt="Douban Plus · 把豆瓣，重映成一座暗色私人放映厅">
</h1>

<p align="center">
  <a href="https://greasyfork.org/zh-CN/scripts/585771-douban-plus"><img src="./assets/readme/greasy-fork.svg" width="192" alt="从 Greasy Fork 安装 Douban Plus"></a>
  &nbsp;
  <a href="https://scriptcat.org/zh-CN/script-show-page/6712"><picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/readme/scriptcat-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/readme/scriptcat-light.svg">
  <img src="./assets/readme/scriptcat-dark.svg" width="178" alt="从 ScriptCat 安装 Douban Plus">
</picture></a>
</p>

<p align="center">
  <sub>支持 <a href="https://www.tampermonkey.net/">Tampermonkey</a> · <a href="https://scriptcat.org/">ScriptCat</a> · Violentmonkey　 |　 <a href="#act-01">01 银幕初见</a>　 <a href="#act-02">02 口碑坐标</a>　 <a href="#act-03">03 实体藏馆</a>　 <a href="#act-04">04 边界与开发</a></sub>
</p>

<p align="center">
  <img src="./assets/readme/cinema.webp" alt="豆瓣电影首页选中《悲惨世界》，上方显示原名、评分和详情入口">
  <br>
  <sub>豆瓣电影首页 · 在热映海报间切换，片名、原名和评分随之更新</sub>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/readme/ethos-strip-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/readme/ethos-strip-light.svg">
  <img src="./assets/readme/ethos-strip-dark.svg" width="100%" alt="在豆瓣原网址使用，沿用账号和隐私设置。暗色界面适配桌面和移动端，遵循减少动态效果偏好。跨站权限公开，采用 MIT 协议。">
</picture>

<h2>
  <a id="act-01"></a>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/readme/act-01-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/readme/act-01-light.svg">
  <img src="./assets/readme/act-01-dark.svg" width="100%" alt="01　银幕初见 · 挑一部今晚想看的片">
</picture>
</h2>

打开[豆瓣电影首页](https://movie.douban.com/)，看看正在热映的电影。想找部剧慢慢追，就翻到 **最近热门电视剧**。排在最前面的两张卡片会列出集数、单集时长和主创，再摘一条短评，帮你决定今晚从哪一集开始。

<p align="center">
  <img src="./assets/readme/television.webp" alt="最近热门电视剧的欧美剧分类，两张精选卡片并排展示海报、剧集信息和短评">
  <br>
  <sub>最近热门电视剧 · 换个分类，看看这周有什么新面孔</sub>
</p>

已经有了片名？按下 `/`，输入「花样年华」。用方向键选中一条结果，先读简介、看评分和演职员。按回车进入详情，或按 `Esc` 回到刚才的位置。

<p align="center">
  <img src="./assets/readme/search.webp" alt="全站搜索中选中《花样年华》，原位展开海报、评分、剧情和主创">
  <br>
  <sub>全站搜索直达 · 在增强页面按 <kbd>/</kbd> 唤起搜索，用 <kbd>↑</kbd> <kbd>↓</kbd> 预览条目</sub>
</p>

<h2>
  <a id="act-02"></a>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/readme/act-02-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/readme/act-02-light.svg">
  <img src="./assets/readme/act-02-dark.svg" width="100%" alt="02　全球口碑坐标 · 从一季的声誉，细看每一集">
</picture>
</h2>

[《风骚律师》第二季](https://movie.douban.com/subject/25976733/)在豆瓣之外的口碑如何？作品页支持豆瓣和五个海外平台，保留各自的分制，分开展示影评人和观众的评价。Letterboxd 用于电影，Serializd 用于剧集。每部作品只展示匹配到的评分。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/readme/ratings-ledger-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/readme/ratings-ledger-light.svg">
  <img src="./assets/readme/ratings-ledger-dark.svg" width="100%" alt="六个评分来源：豆瓣、IMDb、Letterboxd、Serializd、Metacritic 和 Rotten Tomatoes。IMDb 与 Serializd 支持单集评分。">
</picture>

<p align="center">
  <img src="./assets/readme/better-call-saul.webp" alt="《风骚律师》第二季的评分、参与人数、看过标记与短评">
  <br>
  <sub>作品详情 · 六个评分来源中，《风骚律师》第二季匹配到五个。往下翻还可以看剧照、播放预告片。</sub>
</p>

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="./assets/readme/episodes.webp" width="880" alt="《风骚律师》第二季分集剧照右下角的 IMDb 和 Serializd 评分">
      <br>
      <sub><strong>单集评分与分集讨论</strong> · 沿着剧照和集名查 IMDb、Serializd 的单集评分。想聊剧情，可以按集筛选讨论，直接回复。</sub>
    </td>
    <td width="50%" valign="top">
      <img src="./assets/readme/rhea-seehorn.webp" width="880" alt="蕾亚·塞洪的影人页，包含肖像、简介和作品资料">
      <br>
      <sub><strong>演职员档案</strong> · 想知道金的扮演者还演过什么？点开<a href="https://www.douban.com/personage/27565361/">蕾亚·塞洪</a>的名字，翻阅代表作、合作影人和获奖记录。</sub>
    </td>
  </tr>
</table>

<h2>
  <a id="act-03"></a>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/readme/act-03-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/readme/act-03-light.svg">
  <img src="./assets/readme/act-03-dark.svg" width="100%" alt="03　私人实体藏馆 · 把看过的书影音，摆上暗色金属搁板">
</picture>
</h2>

点顶部头像回到自己的主页。电影装进半透明的蓝光碟盒，书架上露出一排精装书脊，黑胶唱片从封套里探出半个盘面。去朋友的主页逛逛，还能在「共同的喜好」里，找到你们都看过的电影。

<p align="center">
  <img src="./assets/readme/shelves-disc.webp" alt="共同的喜好中，电影以半透明蓝光碟盒的形式陈列在金属搁板上">
  <br>
  <sub>共同的喜好 · 半透明的蓝光碟盒里，能看到银色碟片的边缘</sub>
</p>

<p align="center">
  <img src="./assets/readme/shelves-book-music.webp" alt="个人主页的书籍与音乐收藏，精装书脊斜靠在一起，黑胶唱片从封套中露出">
  <br>
  <sub>书籍与音乐 · 编号书脊和黑胶唱片分层陈列</sub>
</p>

<details>
<summary>展开查看个人主页的「＋」菜单 · 写日记、发照片、创建豆列</summary>

<p align="center">
  <img src="./assets/readme/profile.webp" alt="个人主页右上角的新建菜单，包含写日记、发照片和创建豆列">
  <br>
  <sub>日记支持保存草稿和设置可见范围，整理相册时可以拖动照片排序</sub>
</p>

</details>

<p align="center">
  <sub>截图取自实际页面，个人资料、标记日期和短评已替换为示例内容。作品信息与评分以来源站点为准。</sub>
</p>

<h2>
  <a id="act-04"></a>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/readme/act-04-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/readme/act-04-light.svg">
  <img src="./assets/readme/act-04-dark.svg" width="100%" alt="04　边界与工程 · 克制的运行方式，透明的本地开发">
</picture>
</h2>

<details>
<summary>如何安装？哪些页面会启用 Douban Plus？</summary>

先安装脚本管理器，再从页首任选一个平台安装 Douban Plus。打开或刷新以下八类页面，脚本会在豆瓣原网址运行。

| 入口 | 支持的页面 |
| --- | --- |
| 豆瓣电影 | [首页](https://movie.douban.com/)、[作品详情](https://movie.douban.com/subject/25976733/) |
| 作品的更多内容 | [短评](https://movie.douban.com/subject/25976733/comments)、[剧评](https://movie.douban.com/subject/25976733/reviews)、[图集](https://movie.douban.com/subject/25976733/all_photos)、[演职员](https://movie.douban.com/subject/25976733/celebrities) |
| 豆瓣主站 | [影人页](https://www.douban.com/personage/27565361/)、个人主页（`/people/<id>/`） |

脚本在原网址上运行，支持桌面和移动端布局，并遵循系统的「减少动态效果」偏好。遇到暂不支持的页面，可以继续使用豆瓣原界面。

</details>

<details>
<summary>为什么脚本管理器会请求访问其他网站？</summary>

外部评分需要用作品标识匹配 Wikidata 和各评分网站，再读取对应条目。脚本管理器可能会询问是否允许跨站请求，授权范围可在[脚本元数据](./dist/douban-plus.meta.js)的 `@connect` 中查看。没有匹配到条目、来源暂无数据或请求受限时，部分评分会缺席。

登录、标记、评论和上传仍使用豆瓣账号与豆瓣的权限设置。切换界面不会改变内容的可见范围。

</details>

<details>
<summary>安装后仍看到原页面？</summary>

确认脚本管理器和 Douban Plus 都已启用，浏览器也允许扩展访问当前站点。刷新页面后仍有问题，请到 [Issues](https://github.com/ZlatanCN/douban-plus/issues) 附上页面地址、脚本版本、浏览器、脚本管理器和复现步骤。截图请先遮住账号信息。

</details>

使用 [`.node-version`](./.node-version) 指定的 Node.js 版本和 [`package.json`](./package.json) 中的 pnpm 版本。

```bash
git clone https://github.com/ZlatanCN/douban-plus.git
cd douban-plus
pnpm install --frozen-lockfile
pnpm dev
```

`pnpm dev` 启动 Vite 和 `vite-plugin-monkey` 开发注入。如果页面的内容安全策略阻止注入，可以运行 `pnpm build`，将生成的 [`dist/douban-plus.user.js`](./dist/douban-plus.user.js) 安装到脚本管理器中验证。

<details>
<summary>检查、测试与构建命令 · <code>pnpm run ci</code></summary>

| 命令 | 用途 |
| --- | --- |
| `pnpm lint` / `pnpm fix` | 运行 Ultracite、Stylelint 和 CSS 审计，或自动修复可处理的问题 |
| `pnpm typecheck` | 检查源码与测试的 TypeScript 类型 |
| `pnpm test` | 运行 Vitest 单元、集成与属性测试，可加 `--coverage` |
| `pnpm test:e2e` | 运行 Playwright 离线端到端测试，加 `-- --live` 可运行线上烟雾测试 |
| `pnpm test:visual` | 检查电影首页的视觉基线和浏览历史恢复 |
| `pnpm build` | 生成 `.user.js` 脚本和 `.meta.js` 更新元数据 |
| `pnpm run ci` | 运行静态检查、类型检查、Vitest 和构建，再运行端到端测试与富文本夹具 |

</details>

<details>
<summary>源码导航与发布流程</summary>

- [`src/main.ts`](./src/main.ts) 负责根据网址选择页面。
- [`src/modules/`](./src/modules/) 按页面组织代码，包括电影首页、作品页、影人页和个人主页。
- [`src/domains/`](./src/domains/) 收纳跨页面复用的阅读、创作、讨论、豆列与照片功能。
- [`src/shared/`](./src/shared/) 提供导航、弹窗、登录、运行时和[设计变量](./src/shared/styles/tokens.css)。
- [领域说明](./CONTEXT.md) 和 [架构决策](./docs/adr/) 记录关键术语与设计取舍。

当 `master` 上的 `package.json` 版本号变化时，[发布工作流](./.github/workflows/release.yml) 会重新构建并核对 `dist` 下的两个产物。发布时需将版本号和两个产物一起提交。检查通过后，工作流创建标签和 [GitHub Release](https://github.com/ZlatanCN/douban-plus/releases)。

可在 Actions secrets 中配置 `GEMINI_API_KEY`，让[摘要脚本](./scripts/release-notes.mjs) 根据上个正式版本以来筛选出的 PR 标题、正文和提交标题生成中文更新摘要。未配置密钥、无适用改动或生成失败时，使用 GitHub 默认发布说明。

</details>

---

<p align="center">
  <picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/readme/footer-mark-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/readme/footer-mark-light.svg">
  <img src="./assets/readme/footer-mark-dark.svg" width="24" alt="Douban Plus · 推开放映门">
</picture>
  <br>
  <sub><a href="./LICENSE">MIT License</a>　·　<a href="https://github.com/ZlatanCN/douban-plus/releases">版本记录</a>　·　<a href="https://github.com/ZlatanCN/douban-plus/issues">反馈问题</a></sub>
</p>
