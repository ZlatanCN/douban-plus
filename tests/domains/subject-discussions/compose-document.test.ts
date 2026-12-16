import { describe, expect, it } from "vitest";

import {
  readDiscussionBlocks,
  serializeDiscussionBlocks,
} from "@/domains/subject-discussions/compose-document";
import type { DiscussionComposeBlock } from "@/domains/subject-discussions/compose-document";

describe("discussion native documents", () => {
  it("keeps style offsets, link titles, line breaks and centered list entries", () => {
    const raw = serializeDiscussionBlocks([
      {
        type: "p",
        format: "ordered",
        alignment: "center",
        id: "first",
        html: '  🎞<a href="https://douban.com/" data-link-title="豆瓣"><mark>一</mark><br><s>二</s></a>',
      },
    ]);
    expect(raw).toMatchObject({
      blocks: [
        {
          text: "  🎞一\n二",
          type: "ordered-list-item",
          data: { align: "center" },
          entityRanges: [{ offset: 4, length: 3 }],
          inlineStyleRanges: [
            { offset: 4, length: 1, style: "MARK" },
            { offset: 6, length: 1, style: "STRIKETHROUGH" },
          ],
        },
      ],
      entityMap: { 1: { type: "LINK", data: { title: "豆瓣" } } },
    });
    expect(
      serializeDiscussionBlocks(readDiscussionBlocks(JSON.stringify(raw)) ?? [])
    ).toStrictEqual(raw);
  });

  it("retains image dimensions and card metadata alongside separators", () => {
    const blocks: DiscussionComposeBlock[] = [
      {
        id: "img",
        type: "image",
        src: "https://img.doubanio.com/photo.jpg",
        photoId: "51",
        layout: "standard",
        caption: "配图",
        status: "done",
        progress: 100,
        nativeData: { width: 1200, height: 800, primary_color: "#abcdef" },
      },
      { id: "line", type: "separator" },
      {
        type: "subject",
        id: "movie",
        subjectId: "42",
        subjectType: "movie",
        title: "电影",
        url: "https://movie.douban.com/subject/42/",
        cover: "",
        summary: "摘要",
        ratingValue: 8.4,
        ratingReason: "推荐",
        nativeData: { year: 2025 },
      },
    ];
    const raw = serializeDiscussionBlocks(blocks);
    expect(raw).toMatchObject({
      entityMap: {
        1: { type: "IMAGE", data: { width: 1200, height: 800 } },
        2: { type: "SEPARATOR" },
        3: {
          type: "SUBJECT",
          data: { display: "atomic", id: "42", year: 2025 },
        },
      },
    });
    expect(
      serializeDiscussionBlocks(readDiscussionBlocks(raw) ?? [])
    ).toStrictEqual(raw);
  });

  it("rejects detached galleries and unsafe link destinations", () => {
    expect(
      readDiscussionBlocks({
        blocks: [],
        entityMap: {
          1: {
            mutability: "IMMUTABLE",
            type: "IMAGE",
            data: { src: "https://img.doubanio.com/photo.jpg" },
          },
        },
      })
    ).toBeNull();
    expect(
      serializeDiscussionBlocks([
        {
          id: "text",
          type: "p",
          html: '<a href="javascript:alert(1)">文字</a>',
        },
      ])
    ).toMatchObject({
      blocks: [{ text: "文字", entityRanges: [] }],
      entityMap: {},
    });
  });
});
