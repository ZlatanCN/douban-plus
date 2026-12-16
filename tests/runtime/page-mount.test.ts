import { describe, expect, it, vi } from "vitest";

import { subjectCelebritiesPage } from "@/modules/subject-celebrities";
import { findMatchingPage } from "@/shared/runtime/page-mount";
import type { PageMount } from "@/shared/runtime/page-mount";

const locationFor = (
  pathname: string
): Pick<Location, "hostname" | "pathname"> => ({
  hostname: "movie.douban.com",
  pathname,
});

describe(findMatchingPage, () => {
  it("selects the first matching route", () => {
    const first = { matches: () => true, mount: vi.fn<() => void>() };
    const later = { matches: () => true, mount: vi.fn<() => void>() };
    expect(findMatchingPage([first, later], locationFor("/"))).toBe(first);
  });

  it("accepts only the subject celebrities secondary page", () => {
    expect(
      subjectCelebritiesPage.matches(
        locationFor("/subject/1291841/celebrities")
      )
    ).toBeTruthy();
    expect(
      subjectCelebritiesPage.matches(
        locationFor("/subject/1291841/celebrities/")
      )
    ).toBeTruthy();
    expect(
      subjectCelebritiesPage.matches(locationFor("/subject/1291841/photos"))
    ).toBeFalsy();
    expect(
      subjectCelebritiesPage.matches(locationFor("/subject/1291841/"))
    ).toBeFalsy();
  });

  it("rejects a subject secondary page before shared styles can affect it", () => {
    const pages: PageMount[] = [
      {
        matches: (location) =>
          location.hostname === "movie.douban.com" &&
          /^\/subject\/[^/]+\/?$/u.test(location.pathname),
        mount: vi.fn<(doc: Document) => void>(),
      },
    ];

    expect(
      findMatchingPage(pages, locationFor("/subject/1291841/celebrities"))
    ).toBeFalsy();
    expect(
      findMatchingPage(
        pages,
        locationFor("/subject/1291841/discussion/617999326/")
      )
    ).toBeFalsy();
  });
});
