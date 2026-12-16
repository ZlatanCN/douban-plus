import { access, readdir, readFile } from "node:fs/promises";
import path from "node:path";

import { describe, expect, it } from "vitest";

const sourceRoot = path.join(process.cwd(), "src");
const moduleNames = [
  "movie-home",
  "people",
  "personage",
  "subject",
  "subject-celebrities",
  "subject-all-photos",
  "subject-comments",
  "subject-reviews",
] as const;
const exportedNamesOf = (source: string): string[] =>
  [...source.matchAll(/\bexport\s*\{(?<names>[^}]+)\}/gu)].flatMap((match) =>
    (match.groups?.names ?? "")
      .split(",")
      .map((name) =>
        name
          .trim()
          .split(/\s+as\s+/u)
          .at(-1)
      )
      .filter((name): name is string => Boolean(name))
  );

describe("page module boundaries", () => {
  it("exposes only the agreed public API for each page module", async () => {
    const entries = await Promise.all(
      moduleNames.map((moduleName) =>
        readFile(
          path.join(sourceRoot, "modules", moduleName, "index.ts"),
          "utf-8"
        )
      )
    );
    expect(
      entries.map(exportedNamesOf).map((names) => names.toSorted())
    ).toStrictEqual([
      ["isMovieHome", "mountMovieHome", "movieHomePage"],
      ["isPeopleHomepage", "mountPeople", "peoplePage"],
      ["mountPersonage", "personagePage"],
      ["mountSubject", "publishSerializdSeasonRating", "subjectPage"],
      [
        "isSubjectCelebritiesPage",
        "mountSubjectCelebrities",
        "subjectCelebritiesPage",
      ],
      [
        "isSubjectAllPhotosPage",
        "mountSubjectAllPhotos",
        "subjectAllPhotosPage",
      ],
      ["isSubjectCommentsPage", "mountSubjectComments", "subjectCommentsPage"],
      ["isSubjectReviewsPage", "mountSubjectReviews", "subjectReviewsPage"],
    ]);
  });

  it("groups shared runtime and style primitives by capability", async () => {
    const sharedRoot = path.join(sourceRoot, "shared");
    const entries = await readdir(sharedRoot);

    expect(
      [...entries].filter((entry) => entry.endsWith(".css"))
    ).toStrictEqual([]);
    await Promise.all(
      [
        "runtime/enhanced-document.ts",
        "runtime/page-mount.ts",
        "styles/base.css",
        "styles/layout.css",
        "styles/modals.css",
        "styles/tokens.css",
      ].map((sharedPath) => access(path.join(sharedRoot, sharedPath)))
    );
  });

  it("does not retain the retired horizontal page layers", async () => {
    await Promise.all(
      ["api", "extract", "resolve", "runtime", "types.ts"].map((legacyPath) =>
        expect(access(path.join(sourceRoot, legacyPath))).rejects.toMatchObject(
          {
            code: "ENOENT",
          }
        )
      )
    );
  });
});
