import { afterEach, describe, expect, it, vi } from "vitest";

import {
  fetchReviewCaptcha,
  fetchReviewVideoInfo,
  fetchSubjectSuggestions,
  parseReviewComposeSession,
  readReviewComposeSession,
  submitReview,
  uploadReviewImage,
} from "@/domains/review-compose/compose-api";
import type {
  ReviewComposeDocument,
  ReviewComposeSession,
} from "@/domains/review-compose/domain";
import * as requestModule from "@/shared/utils/request";

const origin = "https://movie.douban.com";
const subjectId = "10590706";
const sessionUrl = `${origin}/subject/${subjectId}/new_review`;

const sampleSessionHtml = `<!DOCTYPE html>
<html>
  <body>
    <form id="review-editor-form" method="POST">
      <input type="hidden" name="ck" value="ck-token-1">
      <input type="hidden" name="review[subject_id]" value="10590706">
      <input type="hidden" name="review[rating]" value="5">
    </form>
    <script>
      _REVIEW_ID = null;
      _USER_INFO = {
        id: '184621143',
        avatar: 'https://img9.doubanio.com/icon/u184621143-6.webp',
        name: '窑山村霸'
      };
      _POST_PARAMS = {
        siteCookie: {
          name: 'upload_auth_token',
          value: '184621143:cookie-secret'
        }
      };
      _CAN_DONATE = 0;
      _NEED_CAPTCHA = 0;
      _NEED_SPOILER = 1;
      _SPOILER_LABEL = '这篇剧评可能有剧透';
      _SUBJECT_INFO = {"id": "10590706", "url": "https://movie.douban.com/subject/10590706/", "cover": "https://img3.doubanio.com/p1884199062.webp", "title": "权力的游戏 第三季", "subtype": "T", "summary": "导演 丹尼尔·米纳汉", "is_released": true};
    </script>
  </body>
</html>`;

const sampleSession: ReviewComposeSession = {
  canDonate: false,
  captchaId: "",
  captchaImage: "",
  ck: "ck-token-1",
  needCaptcha: false,
  needSpoiler: true,
  reviewId: null,
  siteCookieName: "upload_auth_token",
  siteCookieValue: "184621143:cookie-secret",
  spoilerLabel: "这篇剧评可能有剧透",
  subject: {
    cover: "https://img3.doubanio.com/p1884199062.webp",
    id: "10590706",
    isReleased: true,
    subtype: "T",
    summary: "导演 丹尼尔·米纳汉",
    title: "权力的游戏 第三季",
    url: "https://movie.douban.com/subject/10590706/",
  },
  user: {
    avatar: "https://img9.doubanio.com/icon/u184621143-6.webp",
    id: "184621143",
    name: "窑山村霸",
  },
};

const sampleDoc: ReviewComposeDocument = {
  aiGenerated: true,
  blocks: [{ html: "正文".repeat(80), id: "p1", type: "p" }],
  donate: false,
  intro: "导语一段",
  original: true,
  rating: 4,
  showIntro: true,
  spoiler: true,
  title: "卡斯特梅的雨季",
};

const makeResponse = (body: string, url: string, status = 200): Response => {
  const res = new Response(body, { status });
  Object.defineProperty(res, "url", { value: url });
  return res;
};

describe("review compose api", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("parses new_review session HTML and detects unauthenticated login redirects/forms", async () => {
    const parsed = parseReviewComposeSession(
      new DOMParser().parseFromString(sampleSessionHtml, "text/html"),
      sessionUrl
    );
    expect(parsed).toStrictEqual(sampleSession);

    const loginFormHtml = `<form action="https://accounts.douban.com/passport/login" method="post"></form>`;
    expect(
      parseReviewComposeSession(
        new DOMParser().parseFromString(loginFormHtml, "text/html"),
        sessionUrl
      )
    ).toBeNull();

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        makeResponse(
          "<html></html>",
          "https://accounts.douban.com/passport/login"
        )
      )
      .mockResolvedValueOnce(makeResponse(sampleSessionHtml, sessionUrl));
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      readReviewComposeSession(subjectId, new AbortController().signal)
    ).resolves.toBeNull();
    await expect(
      readReviewComposeSession(subjectId, new AbortController().signal)
    ).resolves.toStrictEqual(sampleSession);
  });

  it("uploads review inline images with siteCookie, ck, and picfile progress", async () => {
    const listeners = new Map<string, ((event?: unknown) => void)[]>();
    const uploadListeners = new Map<string, ((event: unknown) => void)[]>();
    const sentForms: FormData[] = [];
    const xhrStub = {
      abort: vi.fn<() => void>(),
      addEventListener: vi.fn<
        (type: string, handler: (event?: unknown) => void) => void
      >((type, handler) => {
        listeners.set(type, [...(listeners.get(type) ?? []), handler]);
      }),
      open: vi.fn<(method: string, url: string) => void>(),
      responseText: JSON.stringify({
        photo: {
          id: "556677",
          thumb: "https://img3.doubanio.com/view/photo/small/public/p99.jpg",
          url: "https://img3.doubanio.com/view/photo/l/public/p99.webp",
        },
        r: 0,
      }),
      send: vi.fn<(body: FormData) => void>((body) => {
        sentForms.push(body);
      }),
      status: 200,
      timeout: 0,
      upload: {
        addEventListener: vi.fn<
          (type: string, handler: (event: unknown) => void) => void
        >((type, handler) => {
          uploadListeners.set(type, [
            ...(uploadListeners.get(type) ?? []),
            handler,
          ]);
        }),
      },
    };
    class MockXmlHttpRequest {
      abort = xhrStub.abort;
      addEventListener = xhrStub.addEventListener;
      open = xhrStub.open;
      responseText = xhrStub.responseText;
      send = xhrStub.send;
      status = 200;
      timeout = 0;
      upload = xhrStub.upload;
    }
    vi.stubGlobal("XMLHttpRequest", MockXmlHttpRequest);

    const onProgress = vi.fn<(pct: number) => void>();
    const file = new File(["img-bytes"], "still.png", { type: "image/png" });
    const pending = uploadReviewImage(
      sampleSession,
      file,
      new AbortController().signal,
      onProgress
    );

    expect(xhrStub.open).toHaveBeenCalledWith(
      "POST",
      "https://movie.douban.com/j/review/upload_image"
    );
    expect({
      ck: sentForms[0]?.get("ck"),
      picfile: sentForms[0]?.get("picfile"),
      token: sentForms[0]?.get("upload_auth_token"),
    }).toStrictEqual({
      ck: "ck-token-1",
      picfile: file,
      token: "184621143:cookie-secret",
    });

    for (const handler of uploadListeners.get("progress") ?? []) {
      handler({ lengthComputable: true, loaded: 50, total: 100 });
    }
    expect(onProgress).toHaveBeenCalledWith(50);

    for (const handler of listeners.get("load") ?? []) {
      handler();
    }
    const result = await pending;
    expect(result).toStrictEqual({
      photoId: "556677",
      src: "https://img3.doubanio.com/view/photo/l/public/p99.webp",
    });
  });

  it("fetches video info, subject suggestions, and captcha through cross-origin request helper", async () => {
    const gmPostSpy = vi
      .spyOn(requestModule, "gmPostResponse")
      .mockResolvedValueOnce({
        finalUrl: "https://www.douban.com/j/note/get_video_info",
        responseText: JSON.stringify({
          cover: "https://img3.doubanio.com/cov.jpg",
          mp4_video_url: "https://vt1.doubanio.com/a.mp4",
          poster_cover: "https://img3.doubanio.com/post.jpg",
          site_name_cn: "豆瓣电影预告片",
          support_https: true,
          title: "权力的游戏预告",
          url: "https://movie.douban.com/trailer/130542/",
        }),
        status: 200,
      });

    const video = await fetchReviewVideoInfo(
      "ck-token-1",
      "https://movie.douban.com/trailer/130542/",
      new AbortController().signal,
      subjectId
    );
    expect(gmPostSpy).toHaveBeenCalledWith(
      "https://www.douban.com/j/note/get_video_info",
      expect.stringContaining("ck=ck-token-1"),
      sessionUrl,
      undefined,
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    );
    expect(video.siteNameCn).toBe("豆瓣电影预告片");

    const gmGetSpy = vi
      .spyOn(requestModule, "gmGetResponse")
      .mockResolvedValueOnce({
        finalUrl: "https://www.douban.com/j/note/get_subject_suggest",
        responseText: JSON.stringify({
          items: [
            {
              cover: "https://img3.doubanio.com/s.jpg",
              id: "1043815",
              rating: { reason: "", value: 9.5 },
              summary: "马丁 / 2007",
              title: "冰雨的风暴",
              type: "book",
              url: "https://book.douban.com/subject/1043815/",
            },
          ],
        }),
        status: 200,
      })
      .mockResolvedValueOnce({
        finalUrl: "https://www.douban.com/j/misc/captcha",
        responseText: JSON.stringify({
          r: 0,
          token: "cap-tok-9",
          url: "https://www.douban.com/misc/captcha?id=cap-tok-9",
        }),
        status: 200,
      });

    const subjects = await fetchSubjectSuggestions(
      "冰雨",
      "book",
      new AbortController().signal,
      subjectId
    );
    expect(gmGetSpy).toHaveBeenNthCalledWith(
      1,
      "https://www.douban.com/j/note/get_subject_suggest?q=%E5%86%B0%E9%9B%A8&type=book",
      sessionUrl,
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    );
    expect(subjects[0]?.title).toBe("冰雨的风暴");

    const captcha = await fetchReviewCaptcha(new AbortController().signal);
    expect(captcha).toStrictEqual({
      token: "cap-tok-9",
      url: "https://www.douban.com/misc/captcha?id=cap-tok-9",
    });
  });

  it("submits review payload matching Douban native fields and handles captcha or created URL", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        makeResponse(
          JSON.stringify({
            captcha_id: "cap-id-2",
            captcha_img: "https://www.douban.com/misc/captcha?id=cap-id-2",
            errors: { captcha: "验证码不正确" },
          }),
          `${origin}/j/review/create`
        )
      )
      .mockResolvedValueOnce(
        makeResponse(
          JSON.stringify({ url: "https://movie.douban.com/review/16400222/" }),
          `${origin}/j/review/create`
        )
      );
    vi.stubGlobal("fetch", fetchMock);

    const captchaRes = await submitReview(
      sampleSession,
      sampleDoc,
      null,
      new AbortController().signal
    );
    expect(captchaRes).toStrictEqual({
      captchaId: "cap-id-2",
      captchaImage: "https://www.douban.com/misc/captcha?id=cap-id-2",
      message: "验证码不正确",
      status: "captcha",
    });

    const firstCallInit = fetchMock.mock.calls[0]?.[1];
    const sent = firstCallInit?.body as FormData;
    expect({
      ai: sent.get("review[explanation_types]"),
      donate: sent.get("review[donate]"),
      intro: sent.get("review[introduction]"),
      isRich: sent.get("is_rich"),
      original: sent.get("review[original]"),
      rating: sent.get("review[rating]"),
      spoiler: sent.get("review[spoiler]"),
      subjectId: sent.get("review[subject_id]"),
      title: sent.get("review[title]"),
    }).toStrictEqual({
      ai: "A",
      donate: "",
      intro: "导语一段",
      isRich: "1",
      original: "on",
      rating: "4",
      spoiler: "on",
      subjectId: "10590706",
      title: "卡斯特梅的雨季",
    });

    const okRes = await submitReview(
      sampleSession,
      sampleDoc,
      { id: "cap-id-2", solution: "7k4m" },
      new AbortController().signal
    );
    expect(okRes).toStrictEqual({
      reviewId: "16400222",
      status: "ok",
      url: "https://movie.douban.com/review/16400222/",
    });
  });
});
