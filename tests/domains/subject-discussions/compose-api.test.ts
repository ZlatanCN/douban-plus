import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  createDiscussionTopic,
  createHobbitRecordWriter,
  DiscussionCaptchaError,
  verifyDiscussionCaptcha,
  loadDiscussionComposeSession,
  uploadDiscussionImage,
} from "@/domains/subject-discussions/compose-api";
import type { DiscussionComposeSession } from "@/domains/subject-discussions/compose-api";
import { discussionComposerUrl } from "@/domains/subject-discussions/compose-navigation";
import { getCk, gmGetResponse, gmPostResponse } from "@/shared/utils/request";

vi.mock(import("@/shared/utils/request"), () => ({
  getCk: vi.fn<typeof getCk>(),
  gmGetResponse: vi.fn<typeof gmGetResponse>(),
  gmPostResponse: vi.fn<typeof gmPostResponse>(),
}));

const forumUrl =
  "https://www.douban.com/topic/create?subject_id=3807886&subject_type=tv&subtype=subject_discussion&ep_num=3";
const groupUrl = "https://www.douban.com/group/629794/new_topic";
const publishUrl = "https://m.douban.com/rexxar/api/v2/topic/post";
const photoUrl = "https://img1.doubanio.com/view/group_topic/l/public/p345.jpg";
const session: DiscussionComposeSession = {
  ck: "csrf-test",
  episodes: [],
  href: forumUrl,
  id: "3807886",
  kind: "forum",
  tabs: [],
  title: "示例条目",
  uploadAuthToken: "upload-token",
};
const content = { blocks: [{ text: "正文" }], entityMap: {} };
const response = (responseText: string, finalUrl: string, status = 200) => ({
  finalUrl,
  responseText,
  status,
});
const editorPage = (group: object | null, topic: object | null = null) => `
  <div id="group-editor-root"></div>
  <script>
    var __INIT_STATE__ = {
      user: {"id": "42", "name": "括号 } { 和 \\"引号\\""},
      group: ${JSON.stringify(group)},
      topic: ${JSON.stringify(topic)},
      upload_auth_token: 'test\\'token',
      is_personal: ${group === null}
    };
    window.__INIT_STATE__.is_flash = false;
    globalThis.__discussionTestExecuted = true;
  </script>`;

describe("discussion compose API", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(getCk).mockReturnValue("csrf-test");
  });

  it("uses the note editor without a subject and keeps private notes out of the feed", async () => {
    const href = "https://www.douban.com/topic/create?subtype=note";
    vi.mocked(gmGetResponse).mockResolvedValueOnce(
      response(editorPage(null), href)
    );
    const note = await loadDiscussionComposeSession(href, "note", "42");
    expect(note).toMatchObject({
      kind: "note",
      userId: "42",
      episodes: [],
      tabs: [],
    });
    expect(gmGetResponse).toHaveBeenCalledOnce();
  });

  it("publishes private notes without group or subject metadata", async () => {
    const note = {
      ...session,
      kind: "note" as const,
      href: "https://www.douban.com/topic/create?subtype=note",
    };
    const url = "https://www.douban.com/note/987/";
    vi.mocked(gmPostResponse).mockResolvedValue(
      response(JSON.stringify({ url }), publishUrl)
    );
    await expect(
      createDiscussionTopic(note, {
        title: "日记",
        content,
        visibility: "private",
        sendStatus: true,
      })
    ).resolves.toStrictEqual({ url });
    const body = JSON.parse(
      String(vi.mocked(gmPostResponse).mock.calls[0]?.[1])
    );
    expect(body).toMatchObject({
      subtype: "note",
      accessible: "private",
      reply_limit: "N",
      send_status: false,
    });
    expect(body).not.toHaveProperty("subject_id");
    expect(body).not.toHaveProperty("group_id");
  });

  it("sends followers-only reply settings and rejects unrelated success URLs", async () => {
    const note = {
      ...session,
      kind: "note" as const,
      href: "https://www.douban.com/topic/create?subtype=note",
    };
    vi.mocked(gmPostResponse).mockResolvedValue(
      response(
        JSON.stringify({ url: "https://www.douban.com/group/topic/999/" }),
        publishUrl
      )
    );
    await expect(
      createDiscussionTopic(note, {
        title: "日记",
        content,
        visibility: "following",
      })
    ).rejects.toThrow("豆瓣未确认");
    expect(
      JSON.parse(String(vi.mocked(gmPostResponse).mock.calls[0]?.[1]))
    ).toMatchObject({
      accessible: "public",
      reply_limit: "F",
      send_status: true,
    });
  });

  it("reads the literal without running the script and loads forum episodes from the subject type", async () => {
    vi.mocked(gmGetResponse)
      .mockResolvedValueOnce(response(editorPage(null), forumUrl))
      .mockResolvedValueOnce(
        response('{"title":"示例条目","episodes_count":3}', forumUrl)
      );

    await expect(
      loadDiscussionComposeSession(forumUrl, "forum", "3807886")
    ).resolves.toStrictEqual({
      ...session,
      initialEpisode: 3,
      userId: "42",
      uploadAuthToken: "test'token",
      episodes: [
        { id: "1", label: "第1集" },
        { id: "2", label: "第2集" },
        { id: "3", label: "第3集" },
      ],
    });
    expect(gmGetResponse).toHaveBeenNthCalledWith(
      2,
      "https://m.douban.com/rexxar/api/v2/tv/3807886?ck=csrf-test",
      forumUrl,
      { acceptErrorStatus: true }
    );
    expect(globalThis).not.toHaveProperty("__discussionTestExecuted");
  });

  it.each([
    [2, 2],
    [null, undefined],
  ] as const)(
    "honors native episode %s and ignores out-of-range query prefill",
    async (episode, expected) => {
      vi.mocked(gmGetResponse)
        .mockResolvedValueOnce(
          response(editorPage(null, { episode_num: episode }), forumUrl)
        )
        .mockResolvedValueOnce(response('{"episodes_count":2}', forumUrl));
      const loaded = await loadDiscussionComposeSession(
        forumUrl,
        "forum",
        session.id
      );
      expect(loaded.initialEpisode).toBe(expected);
    }
  );

  it("rejects ambiguous or credentialed compose links and unrelated publish results", async () => {
    for (const href of [
      `${forumUrl}&subject_id=2`,
      forumUrl.replace("www.", "user@www."),
      forumUrl.replace("www.", "evil."),
    ]) {
      expect(discussionComposerUrl(href, "forum", session.id)).toBeUndefined();
    }
    await Promise.all(
      [
        "https://example.org/topic/1/",
        "/link2/?url=x",
        "https://movie.douban.com/subject/2/discussion/3/",
        "https://a@www.douban.com/topic/1/",
      ].map(async (url) => {
        vi.mocked(gmPostResponse).mockResolvedValueOnce(
          response(JSON.stringify({ url }), publishUrl)
        );
        await expect(
          createDiscussionTopic(session, { title: "标题", content })
        ).rejects.toThrow("豆瓣未确认发布结果");
      })
    );
  });

  it("stops after cancelled bootstrap and rejects stale credentials before posting", async () => {
    const controller = new AbortController();
    vi.mocked(gmGetResponse).mockImplementationOnce(() => {
      controller.abort();
      return Promise.resolve(response(editorPage(null), forumUrl));
    });
    await expect(
      loadDiscussionComposeSession(
        forumUrl,
        "forum",
        session.id,
        controller.signal
      )
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(gmGetResponse).toHaveBeenCalledOnce();
    await expect(
      createDiscussionTopic(
        session,
        { content, title: "标题" },
        controller.signal
      )
    ).rejects.toMatchObject({ name: "AbortError" });
    vi.mocked(getCk).mockReturnValue("changed");
    await expect(
      createDiscussionTopic(session, { content, title: "标题" })
    ).rejects.toThrow("登录");
    expect(gmPostResponse).not.toHaveBeenCalled();
  });

  it("rejects expired sessions and never hands an untrusted script to the captcha frame", async () => {
    vi.mocked(gmPostResponse)
      .mockResolvedValueOnce(response("", publishUrl, 401))
      .mockResolvedValueOnce(
        response(
          JSON.stringify({
            code: 1078,
            localized_message: "验证受限",
            extra: {
              tc_app_id: 123,
              tencent_captcha_js_url:
                "https://captcha.qq.com.example.org/script.js",
            },
          }),
          publishUrl,
          403
        )
      );
    const input = { content, title: "标题" };
    await expect(createDiscussionTopic(session, input)).rejects.toThrow("登录");
    await expect(createDiscussionTopic(session, input)).rejects.toThrow(
      "验证受限"
    );
    expect(gmPostResponse).toHaveBeenCalledTimes(2);
  });

  it("exposes native challenge details and verifies only the supplied proof", async () => {
    const scriptUrl = "https://turing.captcha.qcloud.com/TCaptcha.js";
    const proof = { ticket: "ticket", randstr: "rand", tc_app_id: "123" };
    const { signal } = new AbortController();
    vi.mocked(gmPostResponse)
      .mockResolvedValueOnce(
        response(
          JSON.stringify({
            code: 1078,
            extra: { tc_app_id: 123, tencent_captcha_js_url: scriptUrl },
          }),
          publishUrl,
          403
        )
      )
      .mockResolvedValueOnce(response('{"r":0}', groupUrl))
      .mockResolvedValueOnce(response('{"r":1,"msg":"验证过期"}', groupUrl));
    const publish = createDiscussionTopic(session, { content, title: "标题" });
    await expect(publish).rejects.toBeInstanceOf(DiscussionCaptchaError);
    await expect(publish).rejects.toMatchObject({ appId: "123", scriptUrl });
    await verifyDiscussionCaptcha(session, proof, signal);
    expect(gmPostResponse).toHaveBeenCalledTimes(2);
    expect(gmPostResponse).toHaveBeenLastCalledWith(
      "https://www.douban.com/j/group/verify_captcha",
      JSON.stringify(proof),
      forumUrl,
      { "Content-Type": "application/json", "X-CSRF-TOKEN": session.ck },
      { acceptErrorStatus: true, signal }
    );
    await expect(verifyDiscussionCaptcha(session, proof)).rejects.toThrow(
      "验证过期"
    );
  });

  it("reads the separately assigned group for Better Call Saul without running page code", async () => {
    const url = "https://www.douban.com/group/665065/new_topic";
    const group = {
      id: "665065",
      name: "风骚律师",
      group_tabs: [{ id: "17", name: "人物分析" }],
      topic_tags_episode: [
        [
          { season: true, episode: { id: "90", name: "第二季" } },
          { episode: { id: "91", name: "第1集" } },
        ],
      ],
    };
    const page = editorPage(null).replace(
      "window.__INIT_STATE__.is_flash",
      `__INIT_STATE__.group = ${JSON.stringify(group)}\n window.__INIT_STATE__.is_flash`
    );
    vi.mocked(gmGetResponse).mockResolvedValue(response(page, url));
    await expect(
      loadDiscussionComposeSession(url, "group", "665065")
    ).resolves.toMatchObject({
      title: "风骚律师",
      tabs: [{ id: "17", label: "人物分析" }],
      episodes: [
        { id: "90", label: "整季", season: "第二季" },
        { id: "91", label: "第1集", season: "第二季" },
      ],
    });
  });

  it.each(['{"id":"123"}', "makeGroup()", '{"id":"665065"}; doSomething()'])(
    "rejects unverified group assignments %s",
    async (value) => {
      const page = editorPage(null).replace(
        "window.__INIT_STATE__.is_flash",
        `__INIT_STATE__.group = ${value}\n window.__INIT_STATE__.is_flash`
      );
      vi.mocked(gmGetResponse).mockResolvedValue(response(page, groupUrl));
      await expect(
        loadDiscussionComposeSession(groupUrl, "group", "629794")
      ).rejects.toThrow("无法读取");
    }
  );

  it("reads group sections, rules and season tags from native bootstrap", async () => {
    const group = {
      id: "629794",
      name: "示例小组",
      group_tabs: [
        { id: "11", name: "追剧", rule: { text: "分区规则 { 内容 }" } },
      ],
      topic_tags_episode: [
        [
          { season: true, episode: { id: "21", name: "第一季" } },
          { episode: { id: "22", name: "第1集" } },
        ],
        [{ episode: { id: "30", name: "特别篇" } }],
      ],
    };
    vi.mocked(gmGetResponse).mockResolvedValue(
      response(
        editorPage(group, {
          topic_tags: [{ id: "11" }, { id: "22" }],
        }),
        groupUrl
      )
    );
    await expect(
      loadDiscussionComposeSession(groupUrl, "group", "629794")
    ).resolves.toMatchObject({
      title: "示例小组",
      tabs: [{ id: "11", label: "追剧", rule: "分区规则 { 内容 }" }],
      episodes: [
        { id: "21", label: "整季", season: "第一季" },
        { id: "22", label: "第1集", season: "第一季" },
        { id: "30", label: "特别篇" },
      ],
      initialTabId: "11",
      initialEpisodeTagId: "22",
    });
    expect(gmGetResponse).toHaveBeenCalledOnce();
  });

  it("rejects login redirects and executable values", async () => {
    vi.mocked(gmGetResponse)
      .mockResolvedValueOnce(
        response("", "https://accounts.douban.com/passport/login?redir=forum")
      )
      .mockResolvedValueOnce(
        response(
          "<script>var __INIT_STATE__ = {user: makeUser()};</script>",
          forumUrl
        )
      );
    await expect(
      loadDiscussionComposeSession(forumUrl, "forum", "3807886")
    ).rejects.toThrow("请先登录豆瓣");
    await expect(
      loadDiscussionComposeSession(forumUrl, "forum", "3807886")
    ).rejects.toThrow("无法读取豆瓣发讨论页面");
  });

  it("serializes forum content once, posts the episode as a tag and sends native defaults", async () => {
    vi.mocked(gmPostResponse).mockResolvedValue(
      response('{"url":"/group/topic/321/"}', publishUrl)
    );
    await expect(
      createDiscussionTopic(session, {
        title: "剧集讨论",
        content,
        episode: 3,
        imageIds: ["42", "53", "42"],
      })
    ).resolves.toStrictEqual({
      url: "https://www.douban.com/group/topic/321/",
    });

    expect(gmPostResponse).toHaveBeenCalledWith(
      publishUrl,
      expect.any(String),
      forumUrl,
      {
        "Content-Type": "application/json",
        "X-CSRF-TOKEN": "csrf-test",
      },
      { acceptErrorStatus: true }
    );
    const body = vi.mocked(gmPostResponse).mock.calls[0]?.[1];
    expect(JSON.parse(String(body))).toStrictEqual({
      accessible: "public",
      content: JSON.stringify(content),
      enable_item_tag: false,
      explanation_types: "",
      image_ids: "1_42,2_53",
      image_layout: "vertical",
      interest_tags: "",
      is_activity_rule: false,
      is_event: false,
      original: false,
      send_status: true,
      subject_id: "3807886",
      subtype: "subject_discussion",
      title: "剧集讨论",
      topic_tag_ids: "3",
    });
  });

  it("keeps a single native record across publication retries and edits", async () => {
    const group = {
      ...session,
      href: groupUrl,
      id: "629794",
      kind: "group" as const,
    };
    const save = createHobbitRecordWriter(group);
    const url = "https://m.douban.com/rexxar/api/v2/hobbit/50310/record";
    const post = vi.mocked(gmPostResponse);
    post
      .mockResolvedValueOnce(response('{"id":42}', url))
      .mockResolvedValueOnce(response("{}", `${url}/42/edit`));
    await expect(save("50310", { duration: "30" })).resolves.toBe("42");
    await save("50310", { duration: "30" });
    await save("50310", { duration: "40" });
    expect(post.mock.calls.map((c) => c.slice(0, 2))).toStrictEqual([
      [url, "duration=30"],
      [`${url}/42/edit`, "duration=40"],
    ]);
  });

  it("clears only the pending record on an explicit retry without record values", async () => {
    const save = createHobbitRecordWriter({
      ...session,
      href: groupUrl,
      id: "629794",
      kind: "group",
    });
    const url = "https://m.douban.com/rexxar/api/v2/hobbit/50310/record";
    const post = vi.mocked(gmPostResponse);
    post
      .mockResolvedValueOnce(response('{"id":42}', url))
      .mockResolvedValueOnce(response('{"deleted":false}', `${url}/42/delete`))
      .mockResolvedValueOnce(response('{"deleted":true}', `${url}/42/delete`));
    await save("50310", { duration: "1" });
    await expect(save(undefined, {})).rejects.toThrow("保存小事记录失败");
    await save(undefined, {});
    await save(undefined, {});
    expect(post.mock.calls.map((c) => c[0])).toStrictEqual([
      url,
      `${url}/42/delete`,
      `${url}/42/delete`,
    ]);
  });

  it("rejects missing record ids without attaching an unrelated record", async () => {
    const save = createHobbitRecordWriter({
      ...session,
      kind: "group",
      href: groupUrl,
      id: "629794",
    });
    vi.mocked(gmPostResponse).mockResolvedValue(response("{}", groupUrl));
    await expect(save("50310", {})).resolves.toBeUndefined();
    await expect(save("50310", { duration: "1" })).rejects.toThrow(
      "保存小事记录失败"
    );
  });

  it("sends group episode and tab tags in native order and surfaces native errors without retrying", async () => {
    vi.mocked(gmPostResponse).mockResolvedValue(
      response('{"code":1078,"localized_message":"请先验证"}', publishUrl, 403)
    );
    await expect(
      createDiscussionTopic(
        { ...session, href: groupUrl, id: "629794", kind: "group" },
        {
          content,
          title: "小组发言",
          episodeTagId: "22",
          tabId: "11",
          interestTags: ["剧集", "讨论"],
          anthologyId: "65",
          hobbit: { title: "看电影", sectionId: "1159", recordId: "42" },
          original: true,
          sendStatus: false,
          explanationTypes: ["example"],
        }
      )
    ).rejects.toThrow("请先验证");
    expect(gmPostResponse).toHaveBeenCalledOnce();
    const body = JSON.parse(
      String(vi.mocked(gmPostResponse).mock.calls[0]?.[1])
    );
    expect(body).toMatchObject({
      explanation_types: "example",
      group_id: "629794",
      interest_tags: "剧集#讨论",
      anthology_id: "65",
      hobbit_tag: "看电影",
      hobbit_section_id: 1159,
      hobbit_record_id: "42",
      image_ids: "",
      original: true,
      send_status: false,
      subtype: "group",
      topic_tag_ids: "22,11",
    });
    expect(body).not.toHaveProperty("episode_num");
    expect(body).not.toHaveProperty("subject_id");
  });

  it("requires upload credentials and rejects untrusted image links", async () => {
    const file = new File(["pixels"], "poster.png", { type: "image/png" });
    await expect(
      uploadDiscussionImage({ ...session, uploadAuthToken: "" }, file)
    ).rejects.toThrow("凭证");
    expect(gmPostResponse).not.toHaveBeenCalled();
    vi.mocked(gmPostResponse).mockResolvedValueOnce(
      response(
        '{"r":0,"photo":{"id":1,"url":"https://example.org/a.jpg"}}',
        groupUrl
      )
    );
    await expect(uploadDiscussionImage(session, file)).rejects.toThrow(
      "图片上传失败"
    );
  });

  it("uploads multipart image data with both native credentials and preserves photo metadata", async () => {
    const endpoint = "https://upload.douban.com/j/group/topic/add_photo";
    const file = new File(["pixels"], "poster.png", { type: "image/png" });
    vi.mocked(gmPostResponse).mockResolvedValue(
      response(
        JSON.stringify({
          r: 0,
          photo: { id: 345, url: photoUrl, width: 640, height: 480 },
        }),
        endpoint
      )
    );
    await expect(uploadDiscussionImage(session, file)).resolves.toStrictEqual({
      id: "345",
      url: photoUrl,
      src: photoUrl,
      raw_src: photoUrl,
      width: 640,
      height: 480,
    });
    expect(gmPostResponse).toHaveBeenCalledWith(
      endpoint,
      expect.any(FormData),
      forumUrl,
      undefined,
      {
        acceptErrorStatus: true,
      }
    );
    const form = vi.mocked(gmPostResponse).mock.calls[0]?.[1];
    if (!(form instanceof FormData)) {
      throw new TypeError("Expected multipart photo data");
    }
    expect(Object.fromEntries(form)).toStrictEqual({
      ck: "csrf-test",
      upload_auth_token: session.uploadAuthToken,
      primary_color: "",
      image_file: file,
    });
  });
});
