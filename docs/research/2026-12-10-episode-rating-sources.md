# 现有评分来源的单集数据

以《风骚律师》第五季第 1 集《魔术师》（Magic Man）核对片名、评分和时长。实测数值会随来源更新。当前 subject 评分面板输出条目或单季评分。IMDb 的单季计算已经使用各集分数和票数，单集列表尚未输出给界面。

| 来源 | 片名 | 单集评分 | 单集时长 |
| --- | --- | --- | --- |
| IMDb | `Magic Man` | 8.7/10，23,613 票 | 54 分钟 |
| Serializd | `Magic Man` | 4.36/5 | 55 分钟 |
| Metacritic | `Magic Man` | 用户 9.0/10，22 票。该集页面未给出单集 Metascore | 54 分钟 |
| Rotten Tomatoes | `Magic Man` | Tomatometer 100%，13 篇影评。该集无 Popcornmeter | 样本未发现正片时长 |
| 豆瓣 | `魔术师`、`Magic Man` | 分集页提供讨论。样本未提供单集评分 | 样本分集页未提供。季条目的「单集片长」为 54 分钟 |
| Letterboxd | 可取得单独收录的条目名 | 单独收录条目可有评分 | 单独收录条目可有时长 |

## 数据位置与覆盖

- IMDb 的 [现有季查询](../../src/modules/subject/api/external-ratings/imdb/query.ts#L22) 分页返回各集 `id`、`ratingsSummary.aggregateRating` 和 `voteCount`，[当前解析](../../src/modules/subject/api/external-ratings/imdb/parsers.ts#L107) 用其生成整季评分。同一个 GraphQL 查询实测可增加 `titleText.text`、`runtime.seconds`、`series.episodeNumber { seasonNumber episodeNumber }`，一次查询页内的各集。[IMDb 单集](https://www.imdb.com/title/tt8772146/) · [IMDb 第五季](https://www.imdb.com/title/tt3032476/episodes/?season=5)
- Serializd 的单季公开 HTML 中，`__NEXT_DATA__.props.pageProps.data.seasonDetails.episodes` 有集号、片名、时长、日期和简介。浏览器渲染后的季页分集列表另外显示各集星级。单集公开 HTML 的 `__NEXT_DATA__.props.pageProps.data` 直接含 `name`、`runtime`、`seasonNumber`、`episodeNumber`、`averageRating` 和评分直方图。样本原始 `averageRating: 8.71` 为十分制，对应页面星级 4.36/5。直方图票数及页面 Ratings 计数属于待核对的不同口径，不能直接互换。[单季页](https://www.serializd.com/show/60059/season/136162/5) · [单集页](https://www.serializd.com/show/60059/season/136162/5/episode/1)
- Metacritic 的季页 `__NUXT_DATA__` 可定位分集链接和对应集的 `duration`，单集页的 `TVEpisode` JSON-LD 有用户分和人数，评论链接有明确的 `season` 与 `episode` 参数。另一个对照样本《绝命毒师》S1E1 的单集用户分为 8.7/10，53 票。现有整季接口需另行验证才能用于单集。[风骚律师 S5](https://www.metacritic.com/tv/better-call-saul/season-5/) · [风骚律师 S5E1](https://www.metacritic.com/tv/better-call-saul/season-5/episode-1-magic-man/) · [绝命毒师 S1E1](https://www.metacritic.com/tv/breaking-bad/season-1/episode-1-pilot/)
- Rotten Tomatoes 的单集页用 `TVEpisode` JSON-LD 和 `media-scorecard-json` 提供标题与分数。样本的 `hideAudienceScore: true`。对照的《绝命毒师》S1E1 有标题，公开页没有分数。百分值代表正面影评占比，Magic Man 的同源影评平均分另为 8.50/10。[风骚律师 S5E1](https://www.rottentomatoes.com/tv/better_call_saul/s05/e01) · [绝命毒师 S1E1](https://www.rottentomatoes.com/tv/breaking_bad/s01/e01)
- 豆瓣季条目链接到各集。实测分集页有中文名、原名、播出日期、剧情和讨论。双语名称覆盖取决于站内资料。[季条目](https://movie.douban.com/subject/30285826/) · [分集页](https://movie.douban.com/subject/30285826/episode/1/)
- Letterboxd 的公开资料说明会收录部分电视内容。独立条目可能是不同剪辑版，例如样本《双峰》是欧洲发行的 116 分钟独立版试播集，带改写结局。此类条目要验证版本身份，无法用季号和集号通用匹配。[Letterboxd 收录说明](https://letterboxd.com/about/film-data/) · [双峰独立版](https://letterboxd.com/film/twin-peaks/)

匹配一集时使用来源的剧集 ID、季号、集号和单集 ID。豆瓣季条目可用首集 IMDb ID 作为标识，本样本在季条目中给的是 `tt8772146`，对应整剧 `tt3032476`。片长保留来源，IMDb 与 Serializd 在样本中相差一分钟。
