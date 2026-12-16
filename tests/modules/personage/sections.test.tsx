import { readFileSync } from "node:fs";

import { describe, expect, it, vi } from "vitest";

import { mountPersonage } from "@/modules/personage";

import { createTestDoc } from "../../helpers/doc";

const readSections = (doc: Document) =>
  [...doc.querySelectorAll(".atv-personage > section[id]")].map((section) => [
    section.id,
    section.querySelector("h2")?.textContent,
  ]);

const readJumps = (doc: Document) =>
  [...doc.querySelectorAll<HTMLAnchorElement>(".atv-stickynav-jumps a")].map(
    (link) => [link.hash.slice(1), link.textContent]
  );

const expectSections = (doc: Document, expected: [string, string][]) => {
  expect(readSections(doc)).toStrictEqual(expected);
  expect(readJumps(doc)).toStrictEqual(expected);
};

const personageHeading = `
  <div class="subject-target"><div class="subject-name">张艺谋 Yimou Zhang</div></div>
`;

const upcomingWorks = `
  <ul class="unreleased">
    <li><a href="https://movie.douban.com/subject/123/">待上映电影</a><span>2028</span></li>
  </ul>
`;

const recentSection: [string, string] = ["atv-personage-recent-works", "近作"];
const awardsSection: [string, string] = ["atv-personage-awards", "荣誉"];

const emptySections = `
  <section class="subject-awards"><h2>荣誉</h2><ul></ul></section>
  <section class="subject-creations"><h2>最近的作品</h2><ul></ul></section>
  <section class="subject-creations"><h2>收藏人数最多的作品</h2><ul></ul></section>
  <section class="partners-mod-mod"><h2>合作过的人物</h2><ul></ul></section>
  <section class="subject-picture"><h2>图片</h2><ul></ul></section>
`;

describe(mountPersonage, () => {
  it("lists every rendered section by its heading and in page order", () => {
    const fixture = readFileSync("tests/fixtures/personage-full.html", "utf-8");
    const { cleanup, doc } = createTestDoc(fixture, "/personage/27224733/");
    try {
      mountPersonage(doc);

      expectSections(doc, [
        awardsSection,
        recentSection,
        ["atv-personage-representative-works", "作品选"],
        ["atv-personage-collaborators", "合作"],
        ["atv-personage-gallery", "图集"],
      ]);
      expect(
        doc.querySelectorAll(".atv-personage > section .atv-section-more")
      ).toHaveLength(5);
    } finally {
      cleanup();
    }
  });

  it("includes upcoming works even when all other native sections are empty", () => {
    const { cleanup, doc } = createTestDoc(
      `${personageHeading}${emptySections}${upcomingWorks}`,
      "/personage/27260166/"
    );
    try {
      mountPersonage(doc);

      expectSections(doc, [recentSection]);
      expect(
        doc.querySelector('[aria-label="待上映作品"] a')?.textContent
      ).toBe("待上映电影");
    } finally {
      cleanup();
    }
  });

  it("keeps the section list and jump links in sync as native content changes", async () => {
    const { cleanup, doc } = createTestDoc(
      `${personageHeading}<section class="subject-awards">
        <ul><li><span>2026年</span><span>电影节</span><span class="native-award-title"> </span></li></ul>
      </section>`,
      "/personage/27260166/"
    );
    try {
      const title = doc.querySelector(".native-award-title")?.firstChild;
      expect(title).toBeInstanceOf(Text);
      if (!(title instanceof Text)) {
        throw new TypeError("Expected a native award title");
      }

      mountPersonage(doc);
      expectSections(doc, []);

      doc.body.insertAdjacentHTML("beforeend", upcomingWorks);
      await vi.waitFor(() => expectSections(doc, [recentSection]));

      title.data = "最佳导演";
      await vi.waitFor(() =>
        expectSections(doc, [awardsSection, recentSection])
      );

      doc.querySelector(".unreleased")?.remove();
      await vi.waitFor(() => expectSections(doc, [awardsSection]));
    } finally {
      cleanup();
    }
  });
});
