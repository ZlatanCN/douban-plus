import { describe, expect, it, vi } from "vitest";

import {
  classifyDiscussions,
  discussionListHref,
  fetchDiscussionsPage,
} from "@/domains/subject-discussions";

type Request = {
  url: string;
  onload: (response: {
    finalUrl: string;
    responseText: string;
    status: number;
  }) => void;
};

const request = vi.hoisted(() => {
  const mock = vi.fn<(options: Request) => { abort: () => void }>();
  vi.stubGlobal("GM_xmlhttpRequest", mock);
  return mock;
});

const groupHref = "https://www.douban.com/group/653616/";

const respondWith = (responseText: string, finalUrl?: string): void => {
  request.mockImplementationOnce(({ onload, url }) => {
    onload({ finalUrl: finalUrl ?? url, responseText, status: 200 });
    return { abort: vi.fn<() => void>() };
  });
};

describe("discussion list", () => {
  it("classifies both collection shapes and resets pagination when switching views", () => {
    const group = classifyDiscussions(
      "https://www.douban.com/group/653616/discussion?start=50&type=elite#topics"
    );
    const forum = classifyDiscussions(
      "https://www.douban.com/subject/1292052/discussion/?start=20"
    );
    expect(group).toStrictEqual({
      href: "https://www.douban.com/group/653616/",
      id: "653616",
      kind: "group",
    });
    expect(forum).toStrictEqual({
      href: "https://movie.douban.com/subject/1292052/discussion/",
      id: "1292052",
      kind: "forum",
    });
    expect(group && discussionListHref(group, "hot")).toBe(
      "https://www.douban.com/group/653616/?type=essence"
    );
    expect(forum && discussionListHref(forum, "vote")).toBe(
      "https://movie.douban.com/subject/1292052/discussion/?sort_by=vote"
    );
    expect(
      classifyDiscussions("https://www.douban.com/group/topic/123/")
    ).toBeUndefined();
  });

  it("reads pinned group topics and group membership context", async () => {
    respondWith(`
    <div id="group-info"><h1>测试小组</h1><div class="group-icon">
      <img class="groupicon" src="https://img2.doubanio.com/icon/g653616.jpg">
      <span class="icon-official"></span>
    </div></div>
    <a href="/group/653616/members">浏览所有成员 (90,825)</a>
    <div class="group-board"><div class="group-info-item">小组类型：影视</div>
      <p class="group-intro">讨论影视作品</p><div class="group-rules">友善讨论</div>
    </div>
    <div id="group-new-topic-bar">只有小组成员才能发言，请先加入小组</div>
    <table class="olt"><tr class="th"><td>讨论</td></tr><tr>
      <td class="title"><span title="置顶"></span><span class="elite_topic_lable"></span>
        <span class="event_topic_lable"></span>
        <a href="/group/topic/123/?_spm_id=abc" title="完整标题">S2E8｜短标题</a></td>
      <td><a href="/people/ash/">阿灰</a></td><td></td><td>12-05 14:30</td>
    </tr></table>
    <div class="group-topics-more"><a href="discussion?start=50&amp;type=essence">更多热门讨论</a></div>
  `);
    const page = await fetchDiscussionsPage(
      `${groupHref}?type=essence`,
      new AbortController().signal
    );
    expect(page).toStrictEqual({
      group: {
        category: "影视",
        iconHref: "https://img2.doubanio.com/icon/g653616.jpg",
        intro: "讨论影视作品",
        memberCount: 90_825,
        name: "测试小组",
        official: true,
        rules: "友善讨论",
      },
      next: `${groupHref}discussion?start=50&type=essence`,
      postingStatus: "join",
      source: { href: groupHref, id: "653616", kind: "group" },
      topics: [
        {
          author: { href: "https://www.douban.com/people/ash/", name: "阿灰" },
          elite: true,
          episode: "S2E8",
          event: true,
          href: "https://www.douban.com/group/topic/123/",
          id: "group:123",
          lastReplyTime: "12-05 14:30",
          pinned: true,
          replyCount: 0,
          title: "完整标题",
        },
      ],
    });
  });

  it("reads both forum topic routes and keeps the native sort in the next link", async () => {
    const href =
      "https://www.douban.com/subject/1292052/discussion/?sort_by=vote";
    const forumHref = "https://movie.douban.com/subject/1292052/discussion/";
    const composeHref =
      "https://www.douban.com/topic/create?subject_id=1292052&subject_type=movie&subtype=subject_discussion";
    respondWith(
      `
    <a class="lnk-douban-sharing" data-desc="3793个话题，17,738人参与"></a>
    <a class="bn-new-post" href="${composeHref}">发起讨论</a>
    <table class="olt">
      <tr><th>讨论</th><th>作者</th><th>回应</th><th>最后回应</th></tr>
      <tr><td><a href="123/">电影论坛</a></td><td>来自 阿灰</td><td>120</td><td>12-05 15:00</td></tr>
      <tr><td><a href="https://www.douban.com/topic/123/">新版话题</a></td><td></td><td>3 回应</td><td></td></tr>
      <tr><td><a href="https://example.com/topic/3/">站外链接</a></td></tr>
    </table>
    <div class="paginator">
      <span class="count">(共3,794条)</span>
      <a href="?start=40&amp;sort_by=vote">3</a>
      <a href="?start=20&amp;sort_by=vote">2</a>
    </div>
  `,
      `${forumHref}?sort_by=vote`
    );
    const page = await fetchDiscussionsPage(href, new AbortController().signal);
    expect(
      page.topics.map(({ href: topicHref, id, replyCount }) => [
        topicHref,
        id,
        replyCount,
      ])
    ).toStrictEqual([
      [`${forumHref}123/`, "forum:123", 120],
      ["https://www.douban.com/topic/123/", "topic:123", 3],
    ]);
    expect(page).toMatchObject({
      next: `${forumHref}?start=20&sort_by=vote`,
      participantCount: 17_738,
      startDiscussionHref: composeHref,
      total: 3794,
    });
  });

  it("ignores an elite pager link that drops the active group type", async () => {
    respondWith(`
      <table class="olt"></table>
      <div class="paginator">
        <a rel="next" href="?start=25">2</a>
        <a href="?start=50&amp;type=elite">3</a>
      </div>
    `);
    await expect(
      fetchDiscussionsPage(
        `${groupHref}?type=elite`,
        new AbortController().signal
      )
    ).resolves.toMatchObject({ next: `${groupHref}?start=50&type=elite` });
  });

  it("rejects a vote-sorted page redirected to the default forum sort", async () => {
    const href = "https://movie.douban.com/subject/1292052/discussion/";
    respondWith('<table class="olt"></table>', `${href}?start=20&sort_by=time`);
    await expect(
      fetchDiscussionsPage(
        `${href}?start=20&sort_by=vote`,
        new AbortController().signal
      )
    ).rejects.toThrow("豆瓣将讨论列表转到了其他页面");
  });

  it("accepts the omitted forum default in redirects and cursors", async () => {
    const href = "https://movie.douban.com/subject/1292052/discussion/";
    respondWith(
      `
      <table class="olt"></table>
      <div class="paginator"><a rel="next" href="?start=20">2</a></div>
    `,
      href
    );
    await expect(
      fetchDiscussionsPage(`${href}?sort_by=time`, new AbortController().signal)
    ).resolves.toMatchObject({ next: `${href}?start=20` });
  });

  it("returns an empty list when a valid page only has the table header", async () => {
    respondWith('<table class="olt"><tr><th>讨论</th></tr></table>');
    await expect(
      fetchDiscussionsPage(groupHref, new AbortController().signal)
    ).resolves.toMatchObject({ next: null, topics: [] });
  });

  it("rejects a redirect away from the requested collection", async () => {
    respondWith(
      '<table class="olt"></table>',
      "https://www.douban.com/group/42/"
    );
    await expect(
      fetchDiscussionsPage(groupHref, new AbortController().signal)
    ).rejects.toThrow("豆瓣将讨论列表转到了其他页面");
  });

  it("cancels an in-flight page load", async () => {
    const abort = vi.fn<() => void>();
    request.mockReturnValueOnce({ abort });
    const controller = new AbortController();
    const result = fetchDiscussionsPage(groupHref, controller.signal);
    controller.abort();
    await expect(result).rejects.toHaveProperty("name", "AbortError");
    expect(abort).toHaveBeenCalledOnce();
  });
});
