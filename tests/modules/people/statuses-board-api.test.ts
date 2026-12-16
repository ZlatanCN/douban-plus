import { beforeEach, describe, expect, it, vi } from "vitest";

import { PeopleAuthRequiredError } from "@/modules/people/api/hero-actions";
import {
  deletePeopleBoardMessage,
  deletePeopleStatus,
  fetchPeopleStatusComments,
  postPeopleBoardMessage,
  postPeopleStatusComment,
  resharePeopleStatus,
  togglePeopleStatusLike,
} from "@/modules/people/api/statuses-board";
import * as requestModule from "@/shared/utils/request";

const UNSAFE_SCRIPT_URL = ["javascript", "alert(1)"].join(":");

describe("statuses and board API actions", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(requestModule, "getCk").mockReturnValue("");
  });

  it("toggles status like/unlike with ck, CSRF header, and XHR header", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(Response.json({ r: 0 }))
      .mockResolvedValueOnce(Response.json({ r: "0" }));

    await togglePeopleStatusLike({ ck: "1LbU", liked: false, sid: "501" });
    await togglePeopleStatusLike({ ck: "1LbU", liked: true, sid: "501" });

    expect(fetchSpy).toHaveBeenNthCalledWith(
      1,
      "/j/status/like",
      expect.objectContaining({
        body: new URLSearchParams({ ck: "1LbU", sid: "501" }),
        credentials: "include",
        headers: expect.objectContaining({
          "X-CSRF-TOKEN": "1LbU",
          "X-Requested-With": "XMLHttpRequest",
        }),
        method: "POST",
      })
    );
    expect(fetchSpy).toHaveBeenNthCalledWith(
      2,
      "/j/status/unlike",
      expect.objectContaining({
        body: new URLSearchParams({ ck: "1LbU", sid: "501" }),
        method: "POST",
      })
    );
  });

  it("fetches and normalizes live status comments and rejects login HTML", async () => {
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        Response.json({
          can_add_comment: true,
          comments: [
            {
              author: {
                avatar: "https://img9.doubanio.com/icon/u123-1.jpg",
                name: "朋友A",
                url: "https://www.douban.com/people/friend_a/",
              },
              create_time: "2026-12-03 10:15:00",
              id: 9001,
              text: "真不错！",
            },
            {
              author: {
                avatar: "https://img9.doubanio.com/icon/user_normal.jpg",
                name: "默认头像",
                url: UNSAFE_SCRIPT_URL,
              },
              created_at: "刚刚",
              id: "9002",
              text: "打卡",
            },
          ],
          count: 2,
        })
      )
      .mockResolvedValueOnce(
        new Response(
          "<html><title>登录豆瓣</title><form name='form_email'></form></html>",
          { status: 200 }
        )
      );

    const loaded = await fetchPeopleStatusComments({ sid: "501" });
    expect(loaded).toStrictEqual({
      canAddComment: true,
      comments: [
        {
          author: "朋友A",
          authorHref: "https://www.douban.com/people/friend_a/",
          avatar: "https://img9.doubanio.com/icon/u123-1.jpg",
          id: "9001",
          text: "真不错！",
          time: "2026-12-03 10:15:00",
        },
        {
          author: "默认头像",
          authorHref: null,
          avatar: null,
          id: "9002",
          text: "打卡",
          time: "刚刚",
        },
      ],
      count: 2,
    });

    await expect(fetchPeopleStatusComments({ sid: "501" })).rejects.toThrow(
      PeopleAuthRequiredError
    );
  });

  it("posts a status comment with c_dict payload and maps code != 0 errors", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockImplementationOnce((_url, init) => {
        if (
          init?.body instanceof URLSearchParams &&
          init.body.get("rv_comment") === "好听"
        ) {
          return Promise.resolve(
            Response.json({
              code: 0,
              data: {
                author: {
                  avatar: "https://img3.doubanio.com/icon/u9-1.jpg",
                  name: "我自己",
                  url: "https://www.douban.com/people/184621143/",
                },
                create_time: "2026-12-03 18:00",
                id: "7788",
                text: "好听",
              },
            })
          );
        }
        return Promise.resolve(
          new Response("<h1>此应用出错了</h1>", { status: 500 })
        );
      })
      .mockResolvedValueOnce(
        Response.json({ code: 1002, msg: "不能回复该广播" })
      );

    const created = await postPeopleStatusComment({
      ck: "1LbU",
      sid: "501",
      text: "  好听  ",
    });

    expect(created).toStrictEqual({
      comment: {
        author: "我自己",
        authorHref: "https://www.douban.com/people/184621143/",
        avatar: "https://img3.doubanio.com/icon/u9-1.jpg",
        id: "7788",
        text: "好听",
        time: "2026-12-03 18:00",
      },
      count: null,
    });
    expect(fetchSpy).toHaveBeenNthCalledWith(
      1,
      "/j/status/501/add_comment",
      expect.objectContaining({
        body: new URLSearchParams({
          ck: "1LbU",
          resp_type: "c_dict",
          rv_comment: "好听",
          sync_to_mb: "false",
        }),
        method: "POST",
      })
    );

    await expect(
      postPeopleStatusComment({ ck: "1LbU", sid: "501", text: "test" })
    ).rejects.toThrow("不能回复该广播");
  });

  it("reshares and deletes statuses and requires auth when ck is missing", async () => {
    await expect(
      resharePeopleStatus({ ck: null, sid: "501", text: "转" })
    ).rejects.toThrow(PeopleAuthRequiredError);

    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(Response.json({ r: 0, reshare_id: 66_001 }))
      .mockResolvedValueOnce(Response.json({ r: 0 }))
      .mockResolvedValueOnce(new Response("{}", { status: 403 }));

    await expect(
      resharePeopleStatus({ ck: "1LbU", sid: "501", text: "推荐" })
    ).resolves.toStrictEqual({ reshareId: "66001" });
    await expect(
      deletePeopleStatus({ ck: "1LbU", sid: "501" })
    ).resolves.toBeUndefined();
    await expect(
      deletePeopleStatus({ ck: "1LbU", sid: "501" })
    ).rejects.toThrow(PeopleAuthRequiredError);

    expect(fetchSpy).toHaveBeenNthCalledWith(
      1,
      "/j/status/reshare",
      expect.objectContaining({
        body: new URLSearchParams({ ck: "1LbU", sid: "501", text: "推荐" }),
      })
    );
  });

  it("posts board message and calibrates items from HTML response", async () => {
    const boardHtml = `
      <div id="board">
        <form name="bpform" method="post"><textarea name="bp_text"></textarea></form>
        <ul class="mbt" id="comments">
          <li class="mbtl"><a href="https://www.douban.com/people/184621143/"><img src="https://img9.doubanio.com/icon/u18-1.jpg" /></a></li>
          <li class="mbtrdot comment-item" data-cid="9901">
            <a href="https://www.douban.com/people/184621143/">窑山村霸</a>
            <span class="pl">刚刚</span>
            留言校准
            <div class="delete"><a href="https://www.douban.com/people/54654285/?del_comment=9901&ck=1LbU">删除</a></div>
          </li>
        </ul>
      </div>
    `;
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(boardHtml, { status: 200 }));

    const result = await postPeopleBoardMessage({
      ck: "1LbU",
      id: "54654285",
      postAction: "https://www.douban.com/people/54654285/",
      slug: "BloodzBoi",
      text: " 留言校准 ",
    });

    expect(result.items).toHaveLength(1);
    expect(result.items?.[0]).toMatchObject({
      canDelete: true,
      cid: "9901",
      text: "留言校准",
    });
    expect(fetchSpy).toHaveBeenCalledWith(
      "https://www.douban.com/people/54654285/",
      expect.objectContaining({
        body: new URLSearchParams({
          bp_submit: " 留言 ",
          bp_text: "留言校准",
          ck: "1LbU",
        }),
        method: "POST",
      })
    );
  });

  it("deletes board message via deleteHref", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response("<html>ok</html>", { status: 200 }));

    await deletePeopleBoardMessage({
      cid: "9901",
      ck: "1LbU",
      deleteHref:
        "https://www.douban.com/people/54654285/?del_comment=9901&ck=1LbU",
      id: "54654285",
      slug: "BloodzBoi",
    });

    expect(fetchSpy).toHaveBeenCalledWith(
      "https://www.douban.com/people/54654285/?del_comment=9901&ck=1LbU",
      expect.objectContaining({
        credentials: "include",
        method: "GET",
      })
    );
  });
});
