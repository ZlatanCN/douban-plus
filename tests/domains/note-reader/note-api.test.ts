import { afterEach, describe, expect, it, vi } from "vitest";

import {
  extractNoteId,
  readNotePage,
  reshareNote,
} from "@/domains/note-reader";
import * as requestModule from "@/shared/utils/request";

const NOTE_URL = "https://www.douban.com/note/876325659/";

const SAMPLE_NOTE_HTML = `<!DOCTYPE html>
<html>
  <body>
    <div id="content">
      <div class="note-header">
        <h1>前几天去了釜山电影节</h1>
        <div>
          <a href="/people/BloodzBoi/"><img src="https://img3.doubanio.com/icon/up12345-1.jpg" /></a>
          <a class="note-author" href="/people/BloodzBoi/">BloodzBoi</a>
          <span class="pub-date">2025-10-02 23:36:59</span>
          已编辑 北京
        </div>
      </div>
      <div class="note-container">
        <div class="note" id="note_876325659_short"></div>
        <div id="link-report">
          <div class="note">
            <p>今年第一次去<a href="/location/busan/">釜山</a>。</p>
            <div class="image-container image-float-center">
              <div class="image-wrapper">
                <img src="https://img1.doubanio.com/view/note/l/public/p123.webp" alt="海云台" />
              </div>
            </div>
          </div>
        </div>
      </div>
      <div class="mod-tags">
        <a href="/tag/旅行">旅行</a>
        <a href="/tag/电影">电影</a>
      </div>
      <div class="copyright-claim">
        © 本文版权归作者所有 <a href="https://www.douban.com/about/copyright">了解版权计划</a>
      </div>
      <div class="react-btn" data-object_id="876325659" data-reaction_type="0">
        <span class="react-num">18</span>
      </div>
      <div class="lesta-trigger-root">
        <span class="lesta-trigger-count">9</span>
      </div>
      <a class="lnk-douban-sharing" href="https://www.douban.com/share/recommend?name=busan&object_kind=1015&object_id=876325659&sanity_key=abc">转发</a>
      <span class="rec-num">4</span>
      <script>
        var __LESTA_CONFIG__ = { contentKind: 'note', isCollected: true, collectCount: 9, disabled: false };
        var _COMMENTS_CONFIG = { "user": { "id": "998877" }, "author": { "id": "112233" } };
      </script>
    </div>
  </body>
</html>`;

describe("note-reader identity & api", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("extracts numeric note ids and rejects non-note or create paths", () => {
    expect(
      extractNoteId("https://www.douban.com/note/876325659/?_i=63749323UyI5QZ")
    ).toBe("876325659");
    expect(extractNoteId("https://www.douban.com/note/create")).toBeNull();
    expect(
      extractNoteId("https://www.douban.com/note/876325659/edit")
    ).toBeNull();
    expect(
      extractNoteId("https://movie.douban.com/note/876325659/")
    ).toBeNull();
  });

  it("parses header, publish metadata, body URLs, tags, and copyright from note HTML", async () => {
    vi.spyOn(requestModule, "gmGetResponse").mockResolvedValue({
      finalUrl: NOTE_URL,
      responseText: SAMPLE_NOTE_HTML,
      status: 200,
    });

    const detail = await readNotePage(`${NOTE_URL}?_i=abc`);

    expect({
      author: detail.author,
      authorHref: detail.authorHref,
      date: detail.date,
      edited: detail.edited,
      ipLocation: detail.ipLocation,
      title: detail.title,
    }).toStrictEqual({
      author: "BloodzBoi",
      authorHref: "https://www.douban.com/people/BloodzBoi/",
      date: "2025-10-02 23:36:59",
      edited: true,
      ipLocation: "北京",
      title: "前几天去了釜山电影节",
    });
    expect(detail.bodyHtml).toContain("https://www.douban.com/location/busan/");
    expect(detail.tags).toStrictEqual([
      { href: "https://www.douban.com/tag/%E6%97%85%E8%A1%8C", label: "旅行" },
      { href: "https://www.douban.com/tag/%E7%94%B5%E5%BD%B1", label: "电影" },
    ]);
    expect(detail.copyright).toBe("© 本文版权归作者所有");
  });

  it("parses social counts, comments config user ids, and reshare params", async () => {
    vi.spyOn(requestModule, "gmGetResponse").mockResolvedValue({
      finalUrl: NOTE_URL,
      responseText: SAMPLE_NOTE_HTML,
      status: 200,
    });

    const detail = await readNotePage(NOTE_URL);

    expect({
      apiPath: detail.apiPath,
      authorId: detail.authorId,
      canCollect: detail.canCollect,
      canLike: detail.canLike,
      canReshare: detail.canReshare,
      collected: detail.collected,
      collects: detail.collects,
      currentUserId: detail.currentUserId,
      liked: detail.liked,
      likes: detail.likes,
      reshares: detail.reshares,
    }).toStrictEqual({
      apiPath: "note/876325659",
      authorId: "112233",
      canCollect: true,
      canLike: true,
      canReshare: true,
      collected: true,
      collects: 9,
      currentUserId: "998877",
      liked: false,
      likes: 18,
      reshares: 4,
    });
    expect(detail.reshareParams).toStrictEqual({
      name: "busan",
      object_id: "876325659",
      object_kind: "1015",
      sanity_key: "abc",
    });
  });

  it("rejects when Douban redirects a note request to another page", async () => {
    vi.spyOn(requestModule, "gmGetResponse").mockResolvedValue({
      finalUrl: "https://www.douban.com/accounts/login",
      responseText: "<html></html>",
      status: 200,
    });

    await expect(readNotePage(NOTE_URL)).rejects.toThrow("转到了其他页面");
  });

  it("posts reshare payload with ck, comment text, and parsed recommend params", async () => {
    vi.spyOn(requestModule, "gmGetResponse").mockResolvedValue({
      finalUrl: NOTE_URL,
      responseText: SAMPLE_NOTE_HTML,
      status: 200,
    });
    vi.spyOn(requestModule, "getCk").mockReturnValue("ck99");
    const postSpy = vi
      .spyOn(requestModule, "gmPostResponse")
      .mockResolvedValue({
        finalUrl: "https://www.douban.com/share/recommend",
        responseText: "ok",
        status: 200,
      });

    const detail = await readNotePage(NOTE_URL);
    await reshareNote(detail, "  很棒的观影记录  ");

    expect(postSpy).toHaveBeenCalledOnce();
    const [url, body, referer] = postSpy.mock.calls[0] ?? [];
    expect(url).toBe("https://www.douban.com/share/recommend");
    expect(referer).toBe(NOTE_URL);
    const sent = new URLSearchParams(String(body));
    expect({
      ck: sent.get("ck"),
      comment: sent.get("comment"),
      object_id: sent.get("object_id"),
      sanity_key: sent.get("sanity_key"),
      text: sent.get("text"),
    }).toStrictEqual({
      ck: "ck99",
      comment: "很棒的观影记录",
      object_id: "876325659",
      sanity_key: "abc",
      text: "很棒的观影记录",
    });
  });
});
