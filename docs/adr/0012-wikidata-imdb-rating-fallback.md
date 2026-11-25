---
status: accepted
---

# IMDb 页面与 Wikidata 评分 fallback

IMDb 官方 title/season 页面是当前评分的首选来源，用户脚本按页面内嵌的结构化数据读取。title 页、季页和单集父剧确认页遇到网络错误、超时、408、425 或 5xx 时重试一次；取消和明确的客户端错误（如 404）不重试。`graphql.imdb.com` 作为页面不可用或结构无法解析时的后备。它是网页侧 GraphQL 接入，而 IMDb 当前文档化的 GraphQL 产品通过 AWS Data Exchange 提供订阅和访问密钥，不能作为公开免费用户脚本的无凭证替换端点。[IMDb GraphQL API](https://developer.imdb.com/documentation/api-documentation/)

IMDb title/season 页面不可用、解析失败或身份数据不足时，才尝试从 Wikidata 读取 IMDb 评分声明。只接受唯一且类型匹配的作品映射、`P444` 评分、`P447=IMDb`、明确的用户评分人数 `P7887`、带日期的来源引用；评分卡不额外展示 Wikidata 名称或日期。P345 与豆瓣 P4529 冲突、候选不唯一、声明来源不明确、评分格式或人数单位无法解析时都不显示 Wikidata fallback。[P444](https://www.wikidata.org/wiki/Property:P444) · [P447](https://www.wikidata.org/wiki/Property:P447) · [P7887](https://www.wikidata.org/wiki/Property:P7887)

电影和整剧先读 IMDb title 页内嵌的结构化数据，核对 title ID 和作品类型；IMDb 链接若指向单集，只有在页面明确给出父剧集且父类型匹配时，才沿父剧集读取。单季评分优先读取 IMDb 的 `episodes/?season=N` 页面；核对剧集 ID、类型、季号、完整集数和每集 IMDb ID后，以每集评分人数加权计算季分，不能用整剧分替代单季分。季页可带一个 S1.E0 未播试播集；仅当它明确标记为 unaired pilot 且无评分、无投票时接纳，并排除在季均分之外。页面不可用或结构无法解析时，再尝试 GraphQL；季级 GraphQL 必须跟随 `pageInfo` cursor 读取到 `hasNextPage=false`，并核对累计条数等于 `total`，不能只使用前 50 集。身份冲突或有效页面明确无评分时停止，不以旧 Wikidata 快照覆盖。IMDb 页面与 GraphQL 都不可用、解析失败或身份信息不足时，才尝试 Wikidata 快照。评分卡保留 IMDb logo 链接和评分/人数，不额外显示 Wikidata 名称或日期；来源与日期仍保存在 fallback 元数据中。

IMDb title ID 按豆瓣详情中的真实 IMDb title 链接处理：电影必须映射到电影；整剧链接若指向单集，则通过已验证的父剧集解析；单季评分必须通过 `P4908`、`P527` / `P1545` 定位到当前季，整剧声明只有在 `P518` 明确指向该季时才可用。提取到多个不同 `tt` ID 时不取第一条，改由精确的豆瓣 subject ID 映射补查；仍无法唯一确认则留空。

Wikidata 的 IMDb 评分声明是社区维护、覆盖不全且可能滞后的快照。本次没有总体覆盖率数据，因此 Wikidata fallback 是尽力补充，不承诺每部作品都有值。IMDb 的页面结构也可能调整，因此页面解析失败时应留空并保留诊断，不能放宽作品或季的身份核验。IMDb 的公开数据集是批量文件且带个人/非商业使用限制，不适合作为每个客户端逐片查询的替代 API。[IMDb non-commercial datasets](https://www.imdb.com/interfaces/) · [IMDb data-use FAQ](https://origin-help.imdb.com/article/imdb/general-information/can-i-use-imdb-data-in-my-software/G5JTRESSHJBBHTGX)
