# Wikidata as an IMDb rating fallback

> Status (2026-11-30): implemented as the final fallback in `src/modules/subject/api/external-ratings/imdb/wikidata-fallback.ts`. Kept as the evidence trail for the acceptance rules below.

Checked 2026-11-24.

## Findings

Wikidata can hold an IMDb score and rating count; its IMDb support is not limited to the IMDb identifier. The relevant claims are:

| Need | Wikidata representation | Notes |
| --- | --- | --- |
| Match an IMDb title | IMDb ID (`P345`) | An external identifier for IMDb entities. Wikidata marks this property as always incomplete, so a missing mapping is expected. [P345](https://www.wikidata.org/wiki/Property:P345) |
| Aggregate score | Review score (`P444`) | A string value; the property lists `schema:aggregateRating` as an equivalent property. Use `review score by` (`P447`) = IMDb (`Q37312`) to identify the issuer. [P444](https://www.wikidata.org/wiki/Property:P444) · [P447](https://www.wikidata.org/wiki/Property:P447) |
| Vote count | Number of reviews/ratings (`P7887`) qualifier on the P444 statement | Quantity with units that distinguish user ratings from reviews, including “global user rating.” [P7887](https://www.wikidata.org/wiki/Property:P7887) |
| Freshness and provenance | Point in time (`P585`) and statement references | Preserve these when reading a score; Wikidata statements can be queried with their qualifiers and references. [SPARQL API](https://www.wikidata.org/wiki/Wikidata:SPARQL_query_service/API) |

This schema is used on real items. For example, Wikidata’s [Wiplala item](https://www.wikidata.org/wiki/Q85879378) shows an IMDb score of `6.0/10`, 988 global user ratings, and a point-in-time value of 6 October 2026, with IMDb as the issuer and source. This demonstrates that `P444` and `P7887` can carry the needed values; it does not establish broad coverage.

The score is not a typed numeric `aggregateRating` object: P444 stores a string such as `6.0/10`, and P7887 stores the count as a qualified quantity. An implementation must parse the score representation and preserve the count’s unit, date, and reference. Exact IMDb-ID lookup can also be non-unique; Wikidata’s GraphQL documentation says `itemByExternalId` returns `ExternalIdNonUnique` when an identifier is attached to multiple items. [Wikibase GraphQL](https://www.wikidata.org/wiki/Wikidata:Wikibase_GraphQL)

## Practical limits

- Wikidata is community-maintained and its P345 property is explicitly incomplete. I did not measure the coverage of IMDb-issued P444 scores across the titles relevant to this app. Treat missing claims as unavailable and present any returned score with its source and date.
- IMDb’s official non-commercial datasets include `title.ratings.tsv.gz` with `averageRating` and `numVotes`, refreshed daily. IMDb permits limited personal, non-commercial dataset use under stated conditions; it prohibits scraping and using the data to create or republish a movie-information database. IMDb points commercial users to its licensing channel. [IMDb non-commercial datasets](https://www.imdb.com/interfaces/) · [IMDb data-use FAQ](https://origin-help.imdb.com/article/imdb/general-information/can-i-use-imdb-data-in-my-software/G5JTRESSHJBBHTGX) · [IMDb Developer](https://developer.imdb.com/)
- WDQS supports GET and POST SPARQL requests. Its current external-client limits are about 4 requests/second, at most 240 requests/minute and about 18 concurrent queries; Wikimedia says limits can change. Follow the User-Agent/access guidance and back off on HTTP 429. Cache or batch lookups instead of querying on every view. [WDQS API and limits](https://www.wikidata.org/wiki/Wikidata:SPARQL_query_service/API) · [Wikidata data-access guidance](https://www.wikidata.org/wiki/Wikidata:Data_access)

## Original recommendation (2026-11-24)

> [ADR 0012](../adr/0012-wikidata-imdb-rating-fallback.md) supersedes the source order below. The userscript now tries web GraphQL before IMDb pages. The Wikidata evidence requirements still apply.

Use the exact IMDb title or season page first, after verifying title/series/season identity and completeness. Use the site GraphQL path only when page retrieval or parsing is unavailable; use Wikidata only when both IMDb paths cannot provide a verifiable result and the exact, unique mapping has an IMDb-issued P444 statement with a usable P7887 count. Preserve its point-in-time date and provenance in fallback metadata without adding a source/date label to the score card. Treat absent or ambiguous data as unavailable. Do not rely on Wikidata for complete or current IMDb coverage. If the product needs authoritative daily values, evaluate IMDb’s licensed data product. **Inference:** obtaining IMDb-derived values through Wikidata does not, by itself, establish that the underlying data use meets IMDb’s terms; confirm the applicable license for the product’s use case.

## Follow-up: Douban season pages with an IMDb series ID

Checked 2026-11-24 in the Magpie Browser and through Wikidata's Action API.

| Douban entry | IMDb link | Wikidata mapping | Season rating claim | IMDb season page |
| --- | --- | --- | --- | --- |
| [黄石 第一季](https://movie.douban.com/subject/27036727/) | `tt4236770` (the series) | Series [`Q47452423`](https://www.wikidata.org/wiki/Q47452423); season 1 [`Q56327696`](https://www.wikidata.org/wiki/Q56327696) | Neither entity has a usable `P444` IMDb rating | [Season 1](https://www.imdb.com/title/tt4236770/episodes/?season=1): 9 complete episodes; 45,283 episode votes; vote-weighted average `8.1` |
| [纸牌屋 第一季](https://movie.douban.com/subject/6037429/) | `tt1856010` (the series) | Series [`Q3330940`](https://www.wikidata.org/wiki/Q3330940); season 1 [`Q8628625`](https://www.wikidata.org/wiki/Q8628625) | Neither entity has a usable `P444` IMDb rating | [Season 1](https://www.imdb.com/title/tt1856010/episodes/?season=1): 13 complete episodes; 83,554 episode votes; vote-weighted average `8.4` |

The IMDb title pages currently show the overall series score `8.6` for both series. That is not the correct score for a Douban page explicitly representing season 1. Their IMDb season pages expose complete episode lists and per-episode rating counts in the server-rendered `__NEXT_DATA__` payload. The userscript reads the exact season page first, verifies the series and selected season plus the full episode count, and computes the vote-weighted season score. GraphQL is the fallback if the page route is unavailable; Wikidata is considered only after both IMDb routes fail, and these two examples cannot be filled from Wikidata because neither mapped season nor series carries an IMDb-issued season rating statement.

This covers these two live examples, not every IMDb page variant. The IMDb page parser deliberately rejects partial pagination, ID/type/season mismatches, malformed scores, duplicate episodes, and incomplete episode lists rather than showing an unverified aggregate.

## Follow-up: 1883 limited-series title page

The [Douban 1883 page](https://movie.douban.com/subject/35358449/) has IMDb ID `tt13991232` and no explicit season in its title. IMDb identifies that exact ID as a `tvMiniSeries` and its title page currently reports `8.6/10` from 174,125 votes ([IMDb title page](https://www.imdb.com/title/tt13991232/)). It also has a ten-episode season page, but the Douban page describes the full limited series, so the correct fallback is the title-level 8.6 rating, not the season's episode-weighted 8.5 average. The direct IMDb title-page fallback now validates the exact tconst and `tvMiniSeries` type before accepting its aggregate rating.

## Follow-up: Game of Thrones season 1 and an unaired episode

The [Douban season 1 page](https://movie.douban.com/subject/3016187/) links IMDb series `tt0944947`. Its IMDb season page lists 11 rows: an unrated `S1.E0` titled “Unaired Original Pilot” plus the ten scored episodes. The original parser rejected the complete page because it required every episode number to be positive. It now accepts only a zero-number row explicitly labeled as an unaired pilot with no score and zero votes, and excludes it from the average. The validated result is `9.0` from 651,275 votes ([IMDb season page](https://www.imdb.com/title/tt0944947/episodes/?season=1)). The GraphQL fallback also paginates by cursor and verifies the cumulative edge count against IMDb's season total, so it cannot silently average a truncated first page.
