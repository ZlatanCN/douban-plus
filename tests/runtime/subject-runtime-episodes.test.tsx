import { render } from "preact";
import { describe, expect, it, vi } from "vitest";

import {
  fetchImdbRating,
  fetchImdbSingleSeasonEpisodes,
} from "@/modules/subject/api/external-ratings/imdb";
import { createSeasonIdentity } from "@/modules/subject/api/external-ratings/imdb/season-identity";
import { fetchSerializdSeasonEpisodes } from "@/modules/subject/api/external-ratings/serializd";
import {
  episodeScope,
  writeEpisodeSnapshot,
} from "@/modules/subject/episodes/snapshot";
import { buildContext } from "@/modules/subject/resolve/context";
import { extractDoubanData } from "@/modules/subject/runtime/extract-data";
import { SubjectPageRuntime } from "@/modules/subject/runtime/page-runtime";

import { buildDoc } from "../helpers/doc";
import { renderIntoRoot } from "../helpers/render";
import {
  mockNetwork,
  setupSubjectRuntimeHooks,
} from "./subject-runtime-test-utils";

vi.hoisted(() => {
  globalThis.GM_xmlhttpRequest = vi.fn<
    NonNullable<typeof globalThis.GM_xmlhttpRequest>
  >() as never;
});

vi.mock(
  import("@/modules/subject/api/external-ratings/imdb"),
  async (original) => ({
    ...(await original()),
    fetchImdbSingleSeasonEpisodes:
      vi.fn<typeof fetchImdbSingleSeasonEpisodes>(),
  })
);
vi.mock(
  import("@/modules/subject/api/external-ratings/serializd"),
  async (original) => ({
    ...(await original()),
    fetchSerializdSeasonEpisodes: vi.fn<typeof fetchSerializdSeasonEpisodes>(),
  })
);

const subjectId = "35101436";
const episodeTitle = (number: number) => {
  if (number === 1) {
    return "Dopesick";
  }
  if (number === 2) {
    return "突破性疼痛";
  }
  return number === 6 ? "成瘾剂量 第六集" : "";
};

const makeSubject = (seasonInfo = "") => {
  const doc = buildDoc(`<!doctype html><html><body><div id="content">
    <h1><span property="v:itemreviewed">成瘾剂量 Dopesick</span></h1>
    <div id="info"><span class="pl">首播:</span> 2021-10-13<br>
    <span class="pl">集数:</span> 8<br>${seasonInfo}
    <span class="pl">IMDb:</span> tt9174558<br></div>
    <div class="episode_list">${Array.from({ length: 8 }, (_, index) => {
      const number = index + 1;
      return `<a href="/subject/${subjectId}/episode/${number}/">${number}集</a>`;
    }).join("")}</div></div></body></html>`);
  return { data: { ...extractDoubanData(doc), subjectId }, doc };
};

describe("SubjectPageRuntime episode resolution", () => {
  setupSubjectRuntimeHooks();

  it("keeps an unnumbered multi-season overview out of episode resolution", async () => {
    const { data, doc } = makeSubject('<span class="pl">季数:</span> 2<br>');
    mockNetwork(() => ({ body: "", status: 404 }));
    const root = renderIntoRoot(<SubjectPageRuntime data={data} doc={doc} />);
    await vi.waitFor(() =>
      expect(root.querySelector("#atv-info")).toBeTruthy()
    );
    expect(root.querySelector("#atv-episodes")).toBeNull();
    expect(fetchImdbSingleSeasonEpisodes).not.toHaveBeenCalled();
    expect(fetchSerializdSeasonEpisodes).not.toHaveBeenCalled();
    render(null, root);
  });

  it("uses a fresh verified episode batch for the IMDb season aggregate", async () => {
    const { data } = makeSubject();
    const context = {
      ...buildContext(data),
      kind: "season" as const,
      season: 1,
    };
    const scope = episodeScope(context, [1]);
    const rating = { score: 7.9, count: 10 };
    const controller = new AbortController();
    await writeEpisodeSnapshot(
      scope,
      "imdb",
      {
        identity: { seriesId: "tt9174558", season: 1 },
        seasonRating: rating,
        episodes: [
          {
            episodeId: "tt1000001",
            episodeNumber: 1,
            rating,
            sourceUrl: "https://www.imdb.com/title/tt1000001/",
            stillUrl: null,
            title: "Original 1",
          },
        ],
      },
      Date.now(),
      controller.signal
    );
    const requests = vi.fn<(url: string) => void>();
    mockNetwork((url) => {
      requests(url);
      return {
        body: JSON.stringify({
          data: {
            title: {
              id: "tt9174558",
              titleText: { text: "Dopesick" },
              titleType: { id: "tvMiniSeries" },
            },
          },
        }),
        status: 200,
      };
    });
    const identity = createSeasonIdentity("tt9174558", controller.signal);
    const result = await fetchImdbRating(
      { ...context, episodeScope: scope },
      controller.signal,
      undefined,
      identity
    );
    expect(result).toMatchObject({
      rating,
      sourceUrl: "https://www.imdb.com/title/tt9174558/episodes/?season=1",
    });
    await expect(identity.getEpisodeParent()).resolves.toStrictEqual({
      reason: "parse-error",
      status: "unavailable",
    });
    expect(requests).toHaveBeenCalledExactlyOnceWith(
      expect.stringContaining("graphql.imdb.com")
    );
  });

  it("keeps a stale score on screen when only the other provider can refresh", async () => {
    const { data, doc } = makeSubject();
    const now = Date.now();
    const imdbEpisode = {
      episodeId: "tt1000001",
      episodeNumber: 1,
      rating: { count: 10, score: 7.9 },
      sourceUrl: "https://www.imdb.com/title/tt1000001/",
      stillUrl: null,
      title: "Original 1",
    };
    await writeEpisodeSnapshot(
      episodeScope(buildContext(data), [1]),
      "imdb",
      {
        identity: { seriesId: "tt9174558", season: 1 },
        episodes: [imdbEpisode],
      },
      now - 2 * 86_400_000,
      new AbortController().signal
    );
    vi.mocked(fetchImdbSingleSeasonEpisodes).mockRejectedValue(
      new Error("Request timed out")
    );
    vi.mocked(fetchSerializdSeasonEpisodes).mockResolvedValue({
      identity: { seriesId: "110695", season: 1, seasonId: "164142" },
      episodes: [
        {
          ...imdbEpisode,
          episodeId: 1,
          rating: { score: 3.88 },
          sourceUrl:
            "https://www.serializd.com/show/Dopesick-110695/season/164142/1/episode/1",
        },
      ],
    });
    const root = renderIntoRoot(<SubjectPageRuntime data={data} doc={doc} />);
    const links = () =>
      [...root.querySelectorAll<HTMLAnchorElement>("#atv-episodes li a")].map(
        ({ href }) => href
      );
    expect(links()).toStrictEqual([imdbEpisode.sourceUrl]);
    await vi.waitFor(() =>
      expect(links()).toStrictEqual([
        imdbEpisode.sourceUrl,
        "https://www.serializd.com/show/Dopesick-110695/season/164142/1/episode/1",
      ])
    );
    expect(fetchImdbSingleSeasonEpisodes).toHaveBeenCalledOnce();
    render(null, root);
  });

  it("fills an unnumbered series from verified providers and ignores generic Douban headings", async () => {
    const { data, doc } = makeSubject();
    expect(buildContext(data)).toMatchObject({ kind: "series", season: null });
    const records = Array.from({ length: 8 }, (_, index) => ({
      episodeNumber: index + 1,
      stillUrl: null,
      title: `Original ${index + 1}`,
    }));
    vi.mocked(fetchImdbSingleSeasonEpisodes).mockResolvedValue({
      identity: { seriesId: "tt9174558", season: 1 },
      episodes: records.map((episode) => ({
        ...episode,
        episodeId: `tt100000${episode.episodeNumber}`,
        rating: { count: 10, score: 7.9 },
        sourceUrl: `https://www.imdb.com/title/tt100000${episode.episodeNumber}/`,
        title:
          episode.episodeNumber <= 3
            ? `Episode #1.${episode.episodeNumber}`
            : episode.title,
      })),
    });
    vi.mocked(fetchSerializdSeasonEpisodes).mockResolvedValue({
      identity: { seriesId: "110695", season: 1, seasonId: "164142" },
      episodes: records.map((episode) => ({
        ...episode,
        episodeId: episode.episodeNumber,
        rating: { score: 3.88 },
        sourceUrl: `https://www.serializd.com/show/Dopesick-110695/season/164142/1/episode/${episode.episodeNumber}`,
        title: episode.episodeNumber === 1 ? "Episode 1" : episode.title,
      })),
    });
    const titleRequests = vi.fn<(number: number) => void>();
    mockNetwork((url) => {
      const number = Number(
        new URL(url).pathname.match(/\/episode\/(?<episode>\d+)\//u)?.groups
          ?.episode
      );
      if (!number) {
        return { body: "", status: 404 };
      }
      titleRequests(number);
      return {
        body: `<div id="content"><h1><span>第${number}集 ${episodeTitle(number)}</span></h1></div>`,
      };
    });
    const root = renderIntoRoot(<SubjectPageRuntime data={data} doc={doc} />);
    const getCards = () => [...root.querySelectorAll("#atv-episodes li")];
    await vi.waitFor(() =>
      expect(
        getCards().map((card) => card.querySelector("h3")?.textContent)
      ).toStrictEqual([
        "第1集",
        "突破性疼痛",
        "Original 3",
        "Original 4",
        "Original 5",
        "Original 6",
        "Original 7",
        "Original 8",
      ])
    );
    expect(
      getCards().map((card) => card.querySelectorAll("a").length)
    ).toStrictEqual(Array.from({ length: 8 }, () => 2));
    render(null, root);

    vi.mocked(fetchImdbSingleSeasonEpisodes).mockClear();
    vi.mocked(fetchSerializdSeasonEpisodes).mockClear();
    titleRequests.mockClear();
    render(<SubjectPageRuntime data={data} doc={doc} />, root);
    expect({
      cards: getCards().length,
      firstCardLinks: getCards()[0]?.querySelectorAll("a").length,
      secondCardTitle: getCards()[1]?.querySelector("h3")?.textContent,
    }).toStrictEqual({
      cards: 8,
      firstCardLinks: 2,
      secondCardTitle: "突破性疼痛",
    });
    await vi.waitFor(() => expect(titleRequests).toHaveBeenCalledTimes(7));
    expect({
      imdbRequests: vi.mocked(fetchImdbSingleSeasonEpisodes).mock.calls.length,
      serializdRequests: vi.mocked(fetchSerializdSeasonEpisodes).mock.calls
        .length,
      titles: titleRequests.mock.calls.flat().toSorted((a, b) => a - b),
    }).toStrictEqual({
      imdbRequests: 0,
      serializdRequests: 0,
      titles: [1, 3, 4, 5, 6, 7, 8],
    });
    render(null, root);
  });
});
