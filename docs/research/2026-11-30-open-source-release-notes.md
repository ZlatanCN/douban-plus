# 开源项目怎么写 GitHub Release 更新说明

> 状态（2026-11-30）：已实现为 `scripts/release-notes.mjs` 与 `.github/workflows/release.yml`，模型为 `gemini-3.1-flash-lite`，读取仓库 secret `GEMINI_API_KEY`。本文保留为写法选择的对照依据。

抽样对照五个项目相邻的正式版本。前四个项目提供浏览器扩展或用户脚本的文案样本，Release Please 提供基于提交自动生成说明的样本。

| 项目 | 版本与写法 | 可借鉴的规则 |
| --- | --- | --- |
| Bilibili Evolved | `v2.12.0` 分为新增、修复和开发者相关。夜间模式一条写清楚新增的三种模式以及旧组件如何合并。`v2.11.4` 的修复条目会写明出问题的页面和症状。 | 大版本按改动性质分组。功能用界面上的名称，修复交代发生场景。[v2.12.0](https://github.com/the1812/Bilibili-Evolved/releases/tag/v2.12.0) · [v2.11.4](https://github.com/the1812/Bilibili-Evolved/releases/tag/v2.11.4) |
| Stylus | `v2.4.19` 用一组 `Notable changes`，具体到编辑器新增自动隐藏面板选项，以及分段编辑器新增导出并复制按钮。`v2.4.17` 只有一条编辑器搜索回归修复。两版均附完整对比链接。 | 一项修复可以只写一句。多个相关改动可以用同一个界面名称带出。[v2.4.19](https://github.com/openstyles/stylus/releases/tag/v2.4.19) · [v2.4.18](https://github.com/openstyles/stylus/releases/tag/v2.4.18) · [v2.4.17](https://github.com/openstyles/stylus/releases/tag/v2.4.17) |
| Violentmonkey | `v2.50.0` 列三个新能力，给较复杂的新功能附指南。`v2.49.0` 列五项修复，例如修复编辑脚本后执行顺序被重置的问题。两版都在末尾给出版本对比。 | 同一模板可以容纳功能版和修复版。每条先写行为，再在需要时附链接。[v2.50.0](https://github.com/violentmonkey/violentmonkey/releases/tag/v2.50.0) · [v2.49.0](https://github.com/violentmonkey/violentmonkey/releases/tag/v2.49.0) |
| SponsorBlock | `6.1.6` 写三条，分别是时间轴章节显示修复、隐藏创作者章节的选项和 Chrome 隐私改动。`6.1.7` 一句话交代 Firefox 禁用 Cookie 时扩展失效的问题。 | 说明受影响的浏览器、设置或页面，有多少值得写就写多少。[6.1.6](https://github.com/ajayyy/SponsorBlock/releases/tag/6.1.6) · [6.1.7](https://github.com/ajayyy/SponsorBlock/releases/tag/6.1.7) |
| Release Please | `v17.11.0` 有 Features 和 Bug Fixes，带提交及关联记录。`v17.11.1` 与 `v17.11.2` 各只有一条依赖更新。官方 README 说明其从 Conventional Commits 生成 changelog。 | 提交惯例能提供分组和引用，生成后的文案具体程度取决于提交描述。[官方 README](https://github.com/googleapis/release-please#readme) · [v17.11.0](https://github.com/googleapis/release-please/releases/tag/v17.11.0) · [v17.11.1](https://github.com/googleapis/release-please/releases/tag/v17.11.1) · [v17.11.2](https://github.com/googleapis/release-please/releases/tag/v17.11.2) |

## Douban Plus 的发布说明格式

- 普通版本用「本次更新」。只有在功能和修复都多、分组能帮助阅读时，再加「新增与改进」「修复」小节。小版本可以只列一条。
- 功能写「在哪个页面可以做什么」。例如「在播放器内切换同一作品的预告片，并查看当前视频的回应」。修复写「在什么情况下出现什么问题」。例如「修复登录后作品标记状态未更新的问题」。
- 同一个用户功能涉及的多个提交合成一条。纯测试、格式和构建项留在 PR 列表或完整对比中。涉及用户操作、兼容范围或安装方式变化时，单独交代受影响条件。
- 自动生成时，输入用上一个正式发布 tag 到当前发布 commit 的范围。用 PR 正文补充用户场景，用提交摘要补足合成一个 PR 的版本。摘要放在现有 GitHub 自动生成的 PR 列表和完整对比链接上方。[当前 Release workflow](../../.github/workflows/release.yml#L113) · [Douban Plus v1.8.5](https://github.com/ZlatanCN/douban-plus/releases/tag/v1.8.5)

浏览器扩展和用户脚本样本用于比较公开正文。Release Please 的生成方式有其官方 README 支持。
