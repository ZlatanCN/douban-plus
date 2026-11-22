import { access, readFile } from "node:fs/promises";
import path from "node:path";

import { describe, expect, it } from "vitest";

const presentationRoot = path.resolve(
  process.cwd(),
  "src/modules/movie-home/presentation"
);

describe("movie homepage presentation ownership", () => {
  it("keeps page composition separate from each page-owned content section", async () => {
    const pageSource = await readFile(
      path.join(presentationRoot, "page.tsx"),
      "utf-8"
    );
    const sectionSources = await Promise.all(
      ["hot-movies", "ranking", "lists", "recommendations", "reviews"].map(
        (name) => readFile(path.join(presentationRoot, `${name}.tsx`), "utf-8")
      )
    );

    expect(pageSource).not.toContain("<Section");
    expect(
      sectionSources.every((source) => source.includes("<Section"))
    ).toBeTruthy();
  });

  it("owns search types, request lifecycle, rendering, and styles inside movie-home", async () => {
    const [searchForm, requestHook, suggestionApi, stylesManifest] =
      await Promise.all([
        readFile(path.join(presentationRoot, "search-form.tsx"), "utf-8"),
        readFile(
          path.join(presentationRoot, "use-movie-home-suggestion-request.ts"),
          "utf-8"
        ),
        readFile(
          path.join(
            path.dirname(presentationRoot),
            "api/search-suggestions.ts"
          ),
          "utf-8"
        ),
        readFile(path.resolve(process.cwd(), "src/styles.css"), "utf-8"),
      ]);

    expect({
      apiImport: searchForm.includes(
        "@/modules/movie-home/api/search-suggestions"
      ),
      requestImport: searchForm.includes("./use-movie-home-suggestion-request"),
      styleManifest: stylesManifest.includes(
        "./modules/movie-home/styles/search.css"
      ),
      subjectDeepImport: [searchForm, requestHook, suggestionApi].some(
        (source) => source.includes("@/modules/subject")
      ),
    }).toStrictEqual({
      apiImport: true,
      requestImport: true,
      styleManifest: true,
      subjectDeepImport: false,
    });
    await Promise.all([
      access(path.join(path.dirname(presentationRoot), "domain.ts")),
      access(path.join(path.dirname(presentationRoot), "styles/search.css")),
    ]);
  });
});
