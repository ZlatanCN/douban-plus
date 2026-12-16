// @vitest-environment node

import { describe, expect, it } from "vitest";

import { isPeopleHomepage } from "@/modules/people/runtime/mount";

describe(isPeopleHomepage, () => {
  it("accepts canonical numeric ID and custom slug user homepages with optional trailing slash", () => {
    expect(
      isPeopleHomepage({
        hostname: "www.douban.com",
        pathname: "/people/184621143/",
      })
    ).toBeTruthy();
    expect(
      isPeopleHomepage({
        hostname: "www.douban.com",
        pathname: "/people/184621143",
      })
    ).toBeTruthy();
    expect(
      isPeopleHomepage({
        hostname: "www.douban.com",
        pathname: "/people/BloodzBoi/",
      })
    ).toBeTruthy();
    expect(
      isPeopleHomepage({
        hostname: "www.douban.com",
        pathname: "/people/BloodzBoi",
      })
    ).toBeTruthy();
  });

  it("rejects root /people/, reserved non-profile paths, and all user subpaths", () => {
    const rejectedPaths = [
      "/people/",
      "/people",
      "/people/settings",
      "/people/settings/",
      "/people/Settings/",
      "/people/MINE/",
      "/people/New",
      "/people/184621143/statuses",
      "/people/184621143/photos",
      "/people/BloodzBoi/notes",
      "/people/184621143/doulists",
      "/people/184621143/doulists/all",
      "/people/184621143/subject_doulists/movie",
      "/people/184621143/collect",
      "/people/184621143/wish",
      "/people/184621143/do",
      "/people/184621143/contacts",
      "/people/184621143/rev_contacts",
      "/people/184621143/board",
      "/people/184621143/reviews",
      "/people/184621143/settings",
    ];

    for (const pathname of rejectedPaths) {
      expect(
        isPeopleHomepage({ hostname: "www.douban.com", pathname })
      ).toBeFalsy();
    }
  });

  it("rejects non-www hosts and non-people paths", () => {
    expect(
      isPeopleHomepage({
        hostname: "movie.douban.com",
        pathname: "/people/184621143/",
      })
    ).toBeFalsy();
    expect(
      isPeopleHomepage({
        hostname: "book.douban.com",
        pathname: "/people/BloodzBoi/",
      })
    ).toBeFalsy();
    expect(
      isPeopleHomepage({
        hostname: "www.douban.com",
        pathname: "/personage/27224733/",
      })
    ).toBeFalsy();
    expect(
      isPeopleHomepage({
        hostname: "www.douban.com",
        pathname: "/mine/",
      })
    ).toBeFalsy();
  });
});
