import { beforeEach, describe, expect, it, vi } from "vitest";

import type { EntityCandidates } from "../../src/modules/subject/api/external-ratings/shared/wikidata-client";

type CandidateResult =
  | { entities: unknown[]; status: "matched" }
  | { status: "ambiguous" | "missing" };

const mocks = vi.hoisted(() => ({
  fetchEntities:
    vi.fn<
      (ids: string[], signal: AbortSignal) => Promise<Record<string, unknown>>
    >(),
  findEntityCandidates:
    vi.fn<
      (
        property: string,
        value: string,
        signal: AbortSignal
      ) => Promise<CandidateResult>
    >(),
}));

vi.mock(
  import("../../src/modules/subject/api/external-ratings/shared/wikidata-client"),
  () => ({
    entityReference: (value: unknown) => {
      if (!value || typeof value !== "object") {
        return null;
      }
      const id = Reflect.get(value, "id");
      return typeof id === "string" ? id : null;
    },
    fetchEntities: <T>(ids: string[], signal: AbortSignal) =>
      mocks.fetchEntities(ids, signal) as unknown as Promise<Record<string, T>>,
    findEntityCandidates: <T>(
      property: string,
      value: string,
      signal: AbortSignal
    ) =>
      mocks.findEntityCandidates(property, value, signal) as unknown as Promise<
        EntityCandidates<T>
      >,
  })
);

const { fetchWikidataImdbFallback } =
  await import("../../src/modules/subject/api/external-ratings/imdb/wikidata-fallback");

type Snak = { datavalue?: { value?: unknown }; snaktype?: string };
type Claim = {
  mainsnak?: Snak;
  qualifiers?: Record<string, Snak[]>;
  rank?: string;
  references?: { snaks?: Record<string, Snak[]> }[];
};
type Entity = { claims: Record<string, Claim[]>; id: string };

const itemSnak = (id: string) => ({
  datavalue: { value: { "entity-type": "item", id } },
  snaktype: "value",
});

const valueSnak = (value: unknown) => ({
  datavalue: { value },
  snaktype: "value",
});

const itemClaim = (id: string, qualifiers?: Record<string, Snak[]>): Claim => ({
  mainsnak: itemSnak(id),
  qualifiers,
  rank: "normal",
});

const stringClaim = (value: string): Claim => ({
  mainsnak: valueSnak(value),
  rank: "normal",
});

const imdbScoreClaim = (
  score = "7.5/10",
  count = 1234,
  extraQualifiers: Record<string, Snak[]> = {}
): Claim => ({
  mainsnak: { datavalue: { value: score }, snaktype: "value" },
  qualifiers: {
    P447: [itemSnak("Q37312")],
    P585: [valueSnak({ time: "+2026-10-06T00:00:00Z" })],
    P7887: [
      valueSnak({
        amount: `+${count}`,
        unit: "http://www.wikidata.org/entity/Q137041451",
      }),
    ],
    ...extraQualifiers,
  },
  rank: "normal",
  references: [
    {
      snaks: {
        P248: [itemSnak("Q37312")],
      },
    },
  ],
});

const movieEntity = (
  id: string,
  imdbId = "tt0111161",
  subjectId = "1292052",
  ratingClaim = imdbScoreClaim()
): Entity => ({
  claims: {
    P31: [itemClaim("Q11424")],
    P345: [stringClaim(imdbId)],
    P444: [ratingClaim],
    P4529: [stringClaim(subjectId)],
  },
  id,
});

const asCandidates = (entity: Entity) => ({
  entities: [entity],
  status: "matched" as const,
});

describe("Wikidata IMDb rating fallback", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.fetchEntities.mockResolvedValue({});
  });

  it("accepts a current IMDb-issued score with a user-rating count and date", async () => {
    const entity = movieEntity("Q1");
    mocks.findEntityCandidates.mockResolvedValue(asCandidates(entity));

    const result = await fetchWikidataImdbFallback(
      {
        imdbId: "tt0111161",
        kind: "movie",
        season: null,
        subjectId: "1292052",
      },
      new AbortController().signal
    );

    expect(result).toStrictEqual({
      fallback: {
        asOf: "2026-10-06",
        entityId: "Q1",
        imdbId: "tt0111161",
        wikidataUrl: "https://www.wikidata.org/wiki/Q1",
      },
      rating: { count: 1234, score: 7.5 },
      sourceUrl: "https://www.imdb.com/title/tt0111161/",
      status: "matched",
    });
    expect(mocks.findEntityCandidates).toHaveBeenCalledTimes(2);
  });

  it("uses the Douban subject mapping when the IMDb link is missing", async () => {
    const entity = movieEntity("Q1");
    mocks.findEntityCandidates.mockImplementation((property: string) =>
      Promise.resolve(
        property === "P4529" ? asCandidates(entity) : { status: "missing" }
      )
    );

    const result = await fetchWikidataImdbFallback(
      {
        imdbId: null,
        kind: "movie",
        season: null,
        subjectId: "1292052",
      },
      new AbortController().signal
    );

    expect(result).toMatchObject({
      fallback: { entityId: "Q1", imdbId: "tt0111161" },
      rating: { count: 1234, score: 7.5 },
      status: "matched",
    });
  });

  it("rejects a score issued by another rating site", async () => {
    const otherIssuer = imdbScoreClaim();
    otherIssuer.qualifiers = {
      ...otherIssuer.qualifiers,
      P447: [itemSnak("Q105584")],
    };
    const entity = movieEntity("Q1", "tt0111161", "1292052", otherIssuer);
    mocks.findEntityCandidates.mockResolvedValue(asCandidates(entity));

    const result = await fetchWikidataImdbFallback(
      {
        imdbId: "tt0111161",
        kind: "movie",
        season: null,
        subjectId: "1292052",
      },
      new AbortController().signal
    );

    expect(result).toStrictEqual({ reason: "missing", status: "unavailable" });
  });

  it("rejects ambiguous IMDb-to-Wikidata identity matches", async () => {
    const first = movieEntity("Q1");
    const second = movieEntity("Q2");
    mocks.findEntityCandidates.mockImplementation((property: string) =>
      Promise.resolve(
        property === "P345"
          ? { entities: [first, second], status: "matched" }
          : asCandidates(first)
      )
    );

    const result = await fetchWikidataImdbFallback(
      {
        imdbId: "tt0111161",
        kind: "movie",
        season: null,
        subjectId: "1292052",
      },
      new AbortController().signal
    );

    expect(result).toStrictEqual({
      reason: "ambiguous",
      status: "unavailable",
    });
  });

  it("rejects conflicting IMDb and Douban entity targets", async () => {
    const imdbEntity = movieEntity("Q1");
    const doubanEntity = movieEntity("Q2");
    mocks.findEntityCandidates.mockImplementation((property: string) =>
      Promise.resolve(
        property === "P345"
          ? asCandidates(imdbEntity)
          : asCandidates(doubanEntity)
      )
    );

    const result = await fetchWikidataImdbFallback(
      {
        imdbId: "tt0111161",
        kind: "movie",
        season: null,
        subjectId: "1292052",
      },
      new AbortController().signal
    );

    expect(result).toStrictEqual({
      reason: "ambiguous",
      status: "unavailable",
    });
  });

  it("reconciles an episode IMDb id with its exact Douban series parent", async () => {
    const series: Entity = {
      claims: {
        P31: [itemClaim("Q5398426")],
        P345: [stringClaim("tt-series")],
        P444: [imdbScoreClaim("8.7/10", 12_000)],
        P4529: [stringClaim("1292052")],
      },
      id: "QSeries",
    };
    const episode: Entity = {
      claims: {
        P31: [itemClaim("Q21191270")],
        P179: [itemClaim("QSeries")],
        P345: [stringClaim("tt-episode")],
      },
      id: "QEpisode",
    };
    mocks.findEntityCandidates.mockImplementation((property: string) =>
      Promise.resolve(
        property === "P345" ? asCandidates(episode) : asCandidates(series)
      )
    );
    mocks.fetchEntities.mockResolvedValue({ QSeries: series });

    const result = await fetchWikidataImdbFallback(
      {
        imdbId: "tt-episode",
        kind: "series",
        season: null,
        subjectId: "1292052",
      },
      new AbortController().signal
    );

    expect(result).toMatchObject({
      fallback: {
        entityId: "QSeries",
        imdbId: "tt-series",
      },
      rating: { count: 12_000, score: 8.7 },
      status: "matched",
    });
  });

  it("resolves an episode IMDb id through its verified parent series and selected season", async () => {
    const series: Entity = {
      claims: {
        P31: [itemClaim("Q5398426")],
        P345: [stringClaim("tt-series")],
        P4529: [stringClaim("1292052")],
        P527: [
          itemClaim("QSeason2", {
            P1545: [valueSnak("2")],
          }),
        ],
      },
      id: "QSeries",
    };
    const season: Entity = {
      claims: {
        P1545: [stringClaim("2")],
        P179: [itemClaim("QSeries")],
        P31: [itemClaim("Q3464665")],
        P444: [imdbScoreClaim("8.1/10", 4567)],
      },
      id: "QSeason2",
    };
    const episode: Entity = {
      claims: {
        P179: [itemClaim("QSeries")],
        P345: [stringClaim("tt-episode")],
        P4908: [itemClaim("QSeason2")],
        P31: [itemClaim("Q21191270")],
      },
      id: "QEpisode",
    };
    mocks.findEntityCandidates.mockImplementation((property: string) =>
      Promise.resolve(
        property === "P345" ? asCandidates(episode) : asCandidates(series)
      )
    );
    mocks.fetchEntities.mockImplementation((ids: string[]) =>
      Promise.resolve(
        ids.includes("QSeason2") ? { QSeason2: season } : { QSeries: series }
      )
    );

    const result = await fetchWikidataImdbFallback(
      {
        imdbId: "tt-episode",
        kind: "season",
        season: 2,
        subjectId: "1292052",
      },
      new AbortController().signal
    );

    expect(result).toMatchObject({
      fallback: { entityId: "QSeason2", asOf: "2026-10-06" },
      rating: { count: 4567, score: 8.1 },
      status: "matched",
    });
  });

  it("does not let an episode link override Douban's selected season", async () => {
    const series: Entity = {
      claims: {
        P31: [itemClaim("Q5398426")],
        P345: [stringClaim("tt-series")],
        P4529: [stringClaim("1292052")],
        P527: [
          itemClaim("QSeason1", { P1545: [valueSnak("1")] }),
          itemClaim("QSeason2", { P1545: [valueSnak("2")] }),
        ],
      },
      id: "QSeries",
    };
    const episode: Entity = {
      claims: {
        P179: [itemClaim("QSeries")],
        P345: [stringClaim("tt-season-one-episode")],
        P4908: [itemClaim("QSeason1")],
        P31: [itemClaim("Q21191270")],
      },
      id: "QEpisode",
    };
    const seasonOne: Entity = {
      claims: {
        P1545: [stringClaim("1")],
        P179: [itemClaim("QSeries")],
        P31: [itemClaim("Q3464665")],
      },
      id: "QSeason1",
    };
    const seasonTwo: Entity = {
      claims: {
        P1545: [stringClaim("2")],
        P179: [itemClaim("QSeries")],
        P31: [itemClaim("Q3464665")],
        P444: [imdbScoreClaim("8.1/10", 4567)],
      },
      id: "QSeason2",
    };
    mocks.findEntityCandidates.mockImplementation((property: string) =>
      Promise.resolve(
        property === "P345" ? asCandidates(episode) : asCandidates(series)
      )
    );
    mocks.fetchEntities.mockImplementation((ids: string[]) => {
      if (ids.includes("QSeason1")) {
        return Promise.resolve({ QSeason1: seasonOne });
      }
      if (ids.includes("QSeason2")) {
        return Promise.resolve({ QSeason2: seasonTwo });
      }
      return Promise.resolve({ QSeries: series });
    });

    const result = await fetchWikidataImdbFallback(
      {
        imdbId: "tt-season-one-episode",
        kind: "season",
        season: 2,
        subjectId: "1292052",
      },
      new AbortController().signal
    );

    expect(result).toMatchObject({
      fallback: { entityId: "QSeason2" },
      rating: { count: 4567, score: 8.1 },
      status: "matched",
    });
  });

  it("does not substitute a series rating for a season without a season-scoped claim", async () => {
    const series = movieEntity("QSeries", "tt-series", "1292052");
    series.claims.P31 = [itemClaim("Q5398426")];
    series.claims.P527 = [itemClaim("QSeason2", { P1545: [valueSnak("2")] })];
    const season: Entity = {
      claims: {
        P1545: [stringClaim("2")],
        P179: [itemClaim("QSeries")],
        P31: [itemClaim("Q3464665")],
      },
      id: "QSeason2",
    };
    mocks.findEntityCandidates.mockResolvedValue(asCandidates(series));
    mocks.fetchEntities.mockResolvedValue({ QSeason2: season });

    const result = await fetchWikidataImdbFallback(
      {
        imdbId: "tt-series",
        kind: "season",
        season: 2,
        subjectId: "1292052",
      },
      new AbortController().signal
    );

    expect(result).toStrictEqual({ reason: "missing", status: "unavailable" });
  });

  it("accepts a series score only when its applies-to-part qualifier is the selected season", async () => {
    const series: Entity = {
      claims: {
        P31: [itemClaim("Q5398426")],
        P345: [stringClaim("tt-series")],
        P4529: [stringClaim("1292052")],
        P444: [
          imdbScoreClaim("8.1/10", 4567, {
            P518: [itemSnak("QSeason2")],
          }),
        ],
        P527: [
          itemClaim("QSeason2", {
            P1545: [valueSnak("2")],
          }),
        ],
      },
      id: "QSeries",
    };
    const season: Entity = {
      claims: {
        P1545: [stringClaim("2")],
        P179: [itemClaim("QSeries")],
        P31: [itemClaim("Q3464665")],
      },
      id: "QSeason2",
    };
    mocks.findEntityCandidates.mockResolvedValue(asCandidates(series));
    mocks.fetchEntities.mockResolvedValue({ QSeason2: season });

    const result = await fetchWikidataImdbFallback(
      {
        imdbId: "tt-series",
        kind: "season",
        season: 2,
        subjectId: "1292052",
      },
      new AbortController().signal
    );

    expect(result).toMatchObject({
      fallback: { entityId: "QSeries", asOf: "2026-10-06" },
      rating: { count: 4567, score: 8.1 },
      status: "matched",
    });
  });
});
