---
status: accepted
---

# IMDb 评分优先走网页 GraphQL，页面与 Wikidata 依次补查

IMDb 的作品页有时会被拦截，同一作品的网页 GraphQL 仍能返回可核验的评分。自 提交 `4b74bc98` 起，用户脚本优先请求 `graphql.imdb.com`，取代原来的页面优先顺序。这里用的是 IMDb 网站自己的请求方式。[IMDb 订阅版 GraphQL](https://developer.imdb.com/documentation/api-documentation/) 需要 AWS Data Exchange 订阅和访问密钥，不适用于免配置安装。

## 取数与停止条件

1. 命中有效评分缓存时直接复用。需要联网且有唯一 IMDb ID 时，先用网页 GraphQL 核对作品并取分。电影和整剧须核对作品 ID 和类型。整剧链接指向单集时，沿已核验的父剧 ID 读取整剧评分。单季使用对应季的分集数据。
2. GraphQL 未取得评分时，按作品范围读取 IMDb 作品页或 `episodes/?season=N` 的内嵌数据。作品页、季页和单集父剧确认页遇到网络错误、超时、408、425 或 5xx 时重试一次。404 等明确的客户端错误不重试。取消后停止后续请求。
3. 页面核验发现身份冲突或明确无评分时停止。即使页面不可用，GraphQL 已明确无评分时也不使用旧快照。其余无法取得可核验评分的情况才尝试 Wikidata。没有唯一 IMDb ID 时，可直接用豆瓣条目 ID 精确映射，不能从多个 `tt` 候选中取第一项。

## 单季身份与计分

同一次解析中的单季评分、分集列表和其他评分源的父剧重试共享 IMDb 身份查询。剧集 ID 可直接用于查季。链接指向单集时，先核验 GraphQL 返回的单集 ID 和父剧 ID，证据不足时再读单集页。只有确认单集归属后，其他评分源才可用父剧 ID 重试各自的映射。返回的条目 ID 不符时禁止追查父剧，两处父剧 ID 不同也禁止重试。各来源仍须独立核验所选季。

确认父剧和季号后，可复用同一范围内仍有效的 IMDb 分集快照中的季分。否则 GraphQL 必须沿 `pageInfo` 游标读到 `hasNextPage=false`，累计条数须等于 `total`。页面路径也要核对剧集 ID、类型、季号、完整集数和每集 ID。只有明确标作未播试播集且无评分、零投票的 `S1.E0` 才可作为例外接纳。按有评分的各集投票人数加权，排除该试播集，禁止用整剧分或某一集的评分代替季分。

## Wikidata 快照

通过 IMDb `P345` 或豆瓣 `P4529` 唯一定位类型匹配的作品。两种标识冲突或候选不唯一时留空。单季须通过 `P4908`、`P527` 和 `P1545` 定位到当前季，整剧上的声明只有在 `P518` 明确限定该季时才可用。

[评分 P444](https://www.wikidata.org/wiki/Property:P444) 必须注明[评分方 P447](https://www.wikidata.org/wiki/Property:P447) 为 IMDb，包含[用户评分人数 P7887](https://www.wikidata.org/wiki/Property:P7887) 和带日期的 IMDb 来源证据。评分格式或人数单位无法核实时留空。来源和日期保留在快照元数据中，评分卡沿用 IMDb 链接、评分与人数，不另加 Wikidata 日期标签。

Wikidata 的社区快照覆盖有限且可能滞后。[IMDb 公开数据集](https://www.imdb.com/interfaces/) 需要批量下载并受[使用条款](https://origin-help.imdb.com/article/imdb/general-information/can-i-use-imdb-data-in-my-software/G5JTRESSHJBBHTGX)限制，不适合用户脚本逐片查询。
