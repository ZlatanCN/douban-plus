import { render } from "preact";
import { describe, expect, it, vi } from "vitest";

import { fetchImdbSingleSeasonEpisodes } from "@/modules/subject/api/external-ratings/imdb";
import { fetchSerializdSeasonEpisodes } from "@/modules/subject/api/external-ratings/serializd";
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

  it("fills an unnumbered series from verified providers and ignores generic Douban headings", async () => {
    const { data, doc } = makeSubject();
    expect(buildContext(data)).toMatchObject({ kind: "series", season: null });
    const records = Array.from({ length: 8 }, (_, index) => ({
      episodeNumber: index + 1,
      stillUrl: null,
      title: `Original ${index + 1}`,
    }));
    vi.mocked(fetchImdbSingleSeasonEpisodes).mockResolvedValue(
      records.map((episode) => ({
        ...episode,
        rating: { count: 10, score: 7.9 },
        sourceUrl: `https://www.imdb.com/title/tt100000${episode.episodeNumber}/`,
        title:
          episode.episodeNumber <= 3
            ? `Episode #1.${episode.episodeNumber}`
            : episode.title,
      }))
    );
    vi.mocked(fetchSerializdSeasonEpisodes).mockResolvedValue(
      records.map((episode) => ({
        ...episode,
        episodeId: episode.episodeNumber,
        rating: { score: 3.88 },
        sourceUrl: `https://www.serializd.com/show/Dopesick-110695/season/164142/1/episode/${episode.episodeNumber}`,
        title: episode.episodeNumber === 1 ? "Episode 1" : episode.title,
      }))
    );
    mockNetwork((url) => {
      const number = Number(
        new URL(url).pathname.match(/\/episode\/(?<episode>\d+)\//u)?.groups
          ?.episode
      );
      return number
        ? {
            body: `<div id="content"><h1><span>第${number}集 ${episodeTitle(number)}</span></h1></div>`,
          }
        : { body: "", status: 404 };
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
  });
});
