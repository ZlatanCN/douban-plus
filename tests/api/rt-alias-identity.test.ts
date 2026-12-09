import { describe, expect, it, vi } from "vitest";

import { verifiesRtAlias } from "@/modules/subject/api/external-ratings/rotten-tomatoes/identity";
import { fetchEntityNames } from "@/modules/subject/api/external-ratings/shared/wikidata-client";

vi.mock(
  import("@/modules/subject/api/external-ratings/shared/wikidata-client")
);

describe(verifiesRtAlias, () => {
  it("uses the series schema date when the first release date is blank", async () => {
    vi.mocked(fetchEntityNames).mockResolvedValue({ Q42: ["Jane Smith"] });

    await expect(
      verifiesRtAlias(
        {
          evidence: { originalTitle: "Sample Series", releaseYear: "2020" },
          expectedStableIds: [],
          html: `<script type="application/ld+json">{"@type":"TVSeries","name":"Sample Series","startDate":"2020-04-01","creator":{"name":"Jane Smith"}}</script>
            <dl><dt>Release Date</dt><dd></dd><dt>Release Date</dt><dd>2021</dd></dl>`,
          imdbId: null,
          kind: "series",
          personIds: ["Q42"],
        },
        new AbortController().signal
      )
    ).resolves.toBe("matched");
  });
});
