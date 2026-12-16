import { describe, expect, it } from "vitest";

import type { ReviewComposeDocument } from "@/domains/review-compose/domain";
import {
  computeReviewCharCount,
  isReviewDocumentBlank,
  serializeToDraftRaw,
  validateReviewDocument,
  validateVideoPageUrl,
} from "@/domains/review-compose/draft-serializer";

const makeDoc = (
  overrides: Partial<ReviewComposeDocument> = {}
): ReviewComposeDocument => ({
  aiGenerated: false,
  blocks: [{ html: "", id: "p1", type: "p" }],
  donate: false,
  intro: "",
  original: false,
  rating: 0,
  showIntro: false,
  spoiler: false,
  title: "",
  ...overrides,
});

describe("review compose draft-serializer", () => {
  it("serializes headings, quotes, inline bold/links, soft breaks, and all atomic entities to Draft.js Raw JSON", () => {
    const doc = makeDoc({
      blocks: [
        {
          html: '前情 <strong>重要转折</strong> 参见 <a href="https://book.douban.com/subject/1043815/">冰雨的风暴</a><br>第二行',
          id: "b1",
          type: "p",
        },
        { html: "一、结构分析", id: "b2", type: "h2" },
        { html: "“记住誓言。”", id: "b3", type: "quote" },
        {
          caption: "孪河城宴厅",
          id: "b4",
          layout: "full",
          photoId: "998811",
          progress: 100,
          src: "https://img3.doubanio.com/view/photo/l/public/p123.webp",
          status: "done",
          type: "image",
        },
        {
          caption: "官方预告",
          cover: "https://img3.doubanio.com/cover.jpg",
          flashHtml: null,
          html5VideoUrl: null,
          id: "b5",
          mp4VideoUrl: "https://vt1.doubanio.com/trailer.mp4",
          poster: "https://img3.doubanio.com/poster.jpg",
          siteNameCn: "豆瓣电影预告片",
          supportHttps: true,
          title: "预告片",
          type: "video",
          url: "https://movie.douban.com/trailer/130542/",
        },
        { id: "b6", type: "separator" },
        {
          cover: "https://img3.doubanio.com/book.jpg",
          id: "b7",
          ratingReason: "",
          ratingValue: 9.5,
          subjectId: "1043815",
          subjectType: "book",
          summary: "马丁 / 2007",
          title: "冰与火之歌",
          type: "subject",
          url: "https://book.douban.com/subject/1043815/",
        },
      ],
    });

    const raw = serializeToDraftRaw(doc);

    const linkKey = raw.blocks[0]?.entityRanges[0]?.key;
    const imageKey = raw.blocks[3]?.entityRanges[0]?.key;
    const videoKey = raw.blocks[4]?.entityRanges[0]?.key;
    const sepKey = raw.blocks[5]?.entityRanges[0]?.key;
    const subjKey = raw.blocks[6]?.entityRanges[0]?.key;

    expect(raw.blocks).toHaveLength(7);
    expect(raw.blocks[0]).toMatchObject({
      entityRanges: [{ key: linkKey, length: 5, offset: 11 }],
      inlineStyleRanges: [{ length: 4, offset: 3, style: "BOLD" }],
      text: "前情 重要转折 参见 冰雨的风暴\n第二行",
      type: "unstyled",
    });
    expect(raw.entityMap[String(linkKey)]).toStrictEqual({
      data: { url: "https://book.douban.com/subject/1043815/" },
      mutability: "MUTABLE",
      type: "LINK",
    });
    expect(raw.blocks.slice(1, 3).map((b) => b.type)).toStrictEqual([
      "header-two",
      "blockquote",
    ]);
    expect({
      atomicShape: { text: raw.blocks[3]?.text, type: raw.blocks[3]?.type },
      image: raw.entityMap[String(imageKey)],
      separator: raw.entityMap[String(sepKey)],
      subject: raw.entityMap[String(subjKey)],
      video: raw.entityMap[String(videoKey)],
    }).toMatchObject({
      atomicShape: { text: " ", type: "atomic" },
      image: {
        data: {
          caption: "孪河城宴厅",
          float: "center",
          id: "998811",
          src: "https://img3.doubanio.com/view/photo/l/public/p123.webp",
        },
        mutability: "IMMUTABLE",
        type: "IMAGE",
      },
      separator: {
        data: {},
        mutability: "IMMUTABLE",
        type: "SEPARATOR",
      },
      subject: {
        data: {
          cover: "https://img3.doubanio.com/book.jpg",
          id: "1043815",
          rating: { reason: "", value: 9.5 },
          summary: "马丁 / 2007",
          title: "冰与火之歌",
          type: "book",
          url: "https://book.douban.com/subject/1043815/",
        },
        mutability: "IMMUTABLE",
        type: "SUBJECT",
      },
      video: {
        data: {
          caption: "官方预告",
          mp4_video_url: "https://vt1.doubanio.com/trailer.mp4",
          site_name_cn: "豆瓣电影预告片",
          title: "预告片",
          url: "https://movie.douban.com/trailer/130542/",
        },
        mutability: "IMMUTABLE",
        type: "VIDEO",
      },
    });
  });

  it("counts whitespace-stripped characters plus atomic captions and enforces native validation order", () => {
    const uploadingDoc = makeDoc({
      blocks: [
        {
          caption: "",
          id: "img1",
          layout: "standard",
          progress: 40,
          src: "blob:preview",
          status: "uploading",
          type: "image",
        },
      ],
      title: "",
    });
    const shortWithCaption = makeDoc({
      blocks: [
        { html: "百字以内的正文 内容", id: "p1", type: "p" },
        {
          caption: "图注计入字数",
          id: "img1",
          layout: "standard",
          progress: 100,
          src: "https://img3.doubanio.com/a.jpg",
          status: "done",
          type: "image",
        },
      ],
      title: "有效标题",
    });
    const longDoc = makeDoc({
      blocks: [{ html: "字".repeat(140), id: "p1", type: "p" }],
      title: "够长的评论",
    });

    expect(computeReviewCharCount(shortWithCaption)).toBe(15);
    expect(isReviewDocumentBlank(shortWithCaption)).toBeFalsy();
    expect([
      validateReviewDocument(uploadingDoc, {
        captchaInput: "",
        requireCaptcha: false,
      }),
      validateReviewDocument(makeDoc({ title: "   " }), {
        captchaInput: "",
        requireCaptcha: false,
      }),
      validateReviewDocument(makeDoc({ title: "有标题但无正文" }), {
        captchaInput: "",
        requireCaptcha: false,
      }),
      validateReviewDocument(shortWithCaption, {
        captchaInput: "",
        requireCaptcha: false,
      }),
      validateReviewDocument(longDoc, {
        captchaInput: "",
        requireCaptcha: true,
      }),
      validateReviewDocument(longDoc, {
        captchaInput: "7k4m",
        requireCaptcha: true,
      }),
    ]).toStrictEqual([
      "还有图片没传完",
      "请填写标题",
      "还没写正文",
      "正文字数不能少于140字",
      "请输入安全验证码",
      "",
    ]);
  });

  it("validates video URLs with Douban native error messages", () => {
    expect(validateVideoPageUrl("")).toBe("请填写链接");
    expect(validateVideoPageUrl("not-a-url")).toBe("请填写完整且有效的链接");
    expect(validateVideoPageUrl("https://www.iqiyi.com/v_12345.html")).toBe(
      "不支持的视频网站"
    );
    expect(
      validateVideoPageUrl("https://movie.douban.com/trailer/130542/")
    ).toBe("");
  });
});
