/* ── Info Extractor — Unit Tests ──────────────────────────────── */
/* Tests extractInfo — directors, writers, cast, genres, etc.      */

import { describe, it, expect } from "vitest";

import * as info from "@/modules/subject/extract/info";

import { buildDoc } from "../helpers/doc";

const { extractInfo } = info;

describe(extractInfo, () => {
  it("exposes only the InfoBlock extraction interface", () => {
    expect(Object.keys(info)).toStrictEqual(["extractInfo"]);
  });

  it("extracts crew info from #info block", () => {
    const doc = buildDoc(`<!DOCTYPE html>
<html><body>
<div id="info">
  <span class="pl">导演:</span> <a href="/celebrity/1047973/">弗兰克·德拉邦特</a><br/>
  <span class="pl">编剧:</span> <a href="/celebrity/1013799/">弗兰克·德拉邦特</a> / <a href="/celebrity/1000868/">斯蒂芬·金</a><br/>
  <span class="pl">主演:</span> <a href="/celebrity/1054534/">蒂姆·罗宾斯</a> / <a href="/celebrity/1054446/">摩根·弗里曼</a><br/>
  <span class="pl">类型:</span> <span property="v:genre">剧情</span> / <span property="v:genre">犯罪</span><br/>
  <span class="pl">制片国家/地区:</span> 美国<br/>
  <span class="pl">语言:</span> 英语<br/>
  <span class="pl">片长:</span> <span property="v:runtime">142</span>分钟<br/>
  <span class="pl">又名:</span> 月黑高飞(香港) / 刺激1995(台湾)<br/>
  <span class="pl">IMDb:</span> <a href="https://www.imdb.com/title/tt0111161/">tt0111161</a><br/>
</div>
</body></html>`);
    const result = extractInfo(doc);

    expect(result.director).toHaveLength(1);
    expect(result.director[0].text).toBe("弗兰克·德拉邦特");
  });

  it("extracts writers and cast from #info block", () => {
    const doc = buildDoc(`<!DOCTYPE html>
<html><body>
<div id="info">
  <span class="pl">导演:</span> <a href="/celebrity/1047973/">弗兰克·德拉邦特</a><br/>
  <span class="pl">编剧:</span> <a href="/celebrity/1013799/">弗兰克·德拉邦特</a> / <a href="/celebrity/1000868/">斯蒂芬·金</a><br/>
  <span class="pl">主演:</span> <a href="/celebrity/1054534/">蒂姆·罗宾斯</a> / <a href="/celebrity/1054446/">摩根·弗里曼</a><br/>
  <span class="pl">类型:</span> <span property="v:genre">剧情</span> / <span property="v:genre">犯罪</span><br/>
  <span class="pl">制片国家/地区:</span> 美国<br/>
  <span class="pl">语言:</span> 英语<br/>
  <span class="pl">片长:</span> <span property="v:runtime">142</span>分钟<br/>
  <span class="pl">又名:</span> 月黑高飞(香港) / 刺激1995(台湾)<br/>
  <span class="pl">IMDb:</span> <a href="https://www.imdb.com/title/tt0111161/">tt0111161</a><br/>
</div>
</body></html>`);
    const result = extractInfo(doc);

    expect(result.writers).toHaveLength(2);
    expect(result.writers[1].text).toBe("斯蒂芬·金");

    expect(result.cast).toHaveLength(2);
    expect(result.cast[0].text).toBe("蒂姆·罗宾斯");
  });

  it("includes every hidden person but never treats the native more control as a person", () => {
    const doc = buildDoc(`<!DOCTYPE html>
<html><body>
<div id="info">
  <span><span class="pl">导演</span>: <span class="attrs"><span><a href="/personage/1/">导演甲</a> / </span><span style="display: none"><a href="/personage/2/">导演乙</a></span><a class="more-attrs" href="javascript:;">更多...</a></span></span><br/>
  <span><span class="pl">主演</span>: <span class="attrs"><span><a href="/personage/3/" rel="v:starring">主演甲</a> / </span><span style="display: none"><a href="/personage/4/" rel="v:starring">主演乙</a></span><a class="more-attrs" href="javascript:;">更多...</a></span></span><br/>
</div>
</body></html>`);

    const result = extractInfo(doc);

    expect(result.director.map((person) => person.text)).toStrictEqual([
      "导演甲",
      "导演乙",
    ]);
    expect(result.cast.map((person) => person.text)).toStrictEqual([
      "主演甲",
      "主演乙",
    ]);
  });

  it("extracts media info from #info block", () => {
    const doc = buildDoc(`<!DOCTYPE html>
<html><body>
<div id="info">
  <span class="pl">导演:</span> <a href="/celebrity/1047973/">弗兰克·德拉邦特</a><br/>
  <span class="pl">编剧:</span> <a href="/celebrity/1013799/">弗兰克·德拉邦特</a> / <a href="/celebrity/1000868/">斯蒂芬·金</a><br/>
  <span class="pl">主演:</span> <a href="/celebrity/1054534/">蒂姆·罗宾斯</a> / <a href="/celebrity/1054446/">摩根·弗里曼</a><br/>
  <span class="pl">类型:</span> <span property="v:genre">剧情</span> / <span property="v:genre">犯罪</span><br/>
  <span class="pl">制片国家/地区:</span> 美国<br/>
  <span class="pl">语言:</span> 英语<br/>
  <span class="pl">片长:</span> <span property="v:runtime">142</span>分钟<br/>
  <span class="pl">又名:</span> 月黑高飞(香港) / 刺激1995(台湾)<br/>
  <span class="pl">IMDb:</span> <a href="https://www.imdb.com/title/tt0111161/">tt0111161</a><br/>
</div>
</body></html>`);
    const result = extractInfo(doc);

    expect(result.genres).toStrictEqual(["剧情", "犯罪"]);
    expect(result.country).toBe("美国");
    expect(result.language).toBe("英语");
    expect(result.runtime).toContain("142");
  });

  it("extracts identifiers from #info block", () => {
    const doc = buildDoc(`<!DOCTYPE html>
<html><body>
<div id="info">
  <span class="pl">导演:</span> <a href="/celebrity/1047973/">弗兰克·德拉邦特</a><br/>
  <span class="pl">编剧:</span> <a href="/celebrity/1013799/">弗兰克·德拉邦特</a> / <a href="/celebrity/1000868/">斯蒂芬·金</a><br/>
  <span class="pl">主演:</span> <a href="/celebrity/1054534/">蒂姆·罗宾斯</a> / <a href="/celebrity/1054446/">摩根·弗里曼</a><br/>
  <span class="pl">类型:</span> <span property="v:genre">剧情</span> / <span property="v:genre">犯罪</span><br/>
  <span class="pl">制片国家/地区:</span> 美国<br/>
  <span class="pl">语言:</span> 英语<br/>
  <span class="pl">片长:</span> <span property="v:runtime">142</span>分钟<br/>
  <span class="pl">又名:</span> 月黑高飞(香港) / 刺激1995(台湾)<br/>
  <span class="pl">IMDb:</span> <a href="https://www.imdb.com/title/tt0111161/">tt0111161</a><br/>
</div>
</body></html>`);
    const result = extractInfo(doc);

    expect(result.aliases).toContain("月黑高飞");
    expect(result.imdb).toBe("tt0111161");
  });

  it("extracts a title id from supported IMDb title URL variants", () => {
    const doc = buildDoc(`<!DOCTYPE html>
<html><body>
<div id="info">
  <span class="pl">IMDb:</span>
  <a href="//m.imdb.com/title/tt12345678/?ref_=tt_ov">IMDb</a><br/>
</div>
</body></html>`);

    expect(extractInfo(doc).imdb).toBe("tt12345678");
  });

  it("does not choose the first IMDb id when the native field is ambiguous", () => {
    const doc = buildDoc(`<!DOCTYPE html>
<html><body>
<div id="info">
  <span class="pl">IMDb:</span>
  <a href="https://www.imdb.com/title/tt1234567/">tt1234567</a> /
  <a href="https://www.imdb.com/title/tt7654321/">tt7654321</a><br/>
</div>
</body></html>`);

    expect(extractInfo(doc).imdb).toBe("");
  });

  it("ignores IMDb person ids and title-looking ids from other hosts", () => {
    const doc = buildDoc(`<!DOCTYPE html>
<html><body>
<div id="info">
  <span class="pl">IMDb:</span>
  <a href="https://www.imdb.com/name/nm0000123/">nm0000123</a> /
  <a href="https://example.com/title/tt1234567/">tt1234567</a><br/>
</div>
</body></html>`);

    expect(extractInfo(doc).imdb).toBe("");
  });

  it("extracts TV info with seasons and episodes", () => {
    const doc = buildDoc(`<!DOCTYPE html>
<html><body>
<div id="info">
  <span class="pl">导演:</span> <a href="/celebrity/1000868/">蒂莫西·范·帕腾</a><br/>
  <span class="pl">主演:</span> <a href="/celebrity/1000871/">肖恩·宾</a><br/>
  <span class="pl">类型:</span> <span property="v:genre">剧情</span> / <span property="v:genre">奇幻</span><br/>
  <span class="pl">制片国家/地区:</span> 美国<br/>
  <span class="pl">语言:</span> 英语<br/>
  <span class="pl">首播:</span> 2011-04-17<br/>
  <span class="pl">季数:</span> <select id="season"><option selected value="1">1</option></select><br/>
  <span class="pl">集数:</span> 10<br/>
  <span class="pl">单集片长:</span> 60分钟<br/>
</div>
</body></html>`);
    const result = extractInfo(doc);

    expect(result.firstAired).toBe("2011-04-17");
    expect(result.seasons).toBe("1");
    expect(result.episodes).toBe("10");
    expect(result.episodeRuntime).toBe("60分钟");
  });

  it("extracts plain-text movie runtime when Douban omits span[property='v:runtime']", () => {
    const doc = buildDoc(`<!DOCTYPE html>
<html><body>
<div id="info">
  <span class="pl">片长:</span> 156分钟<br/>
</div>
</body></html>`);

    expect(extractInfo(doc).runtime).toBe("156分钟");
  });

  it("returns default values when no #info block exists", () => {
    const doc = buildDoc("<html><body><p>No info</p></body></html>");
    const result = extractInfo(doc);
    expect(result.director).toStrictEqual([]);
    expect(result.genres).toStrictEqual([]);
    expect(result.country).toBe("");
    expect(result.imdb).toBe("");
  });
});
