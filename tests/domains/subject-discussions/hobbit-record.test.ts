import { afterEach, describe, expect, it, vi } from "vitest";

import {
  getHobbitFields,
  searchHobbitChoices,
  serializeHobbitValues,
} from "@/domains/subject-discussions/hobbit-record";
import * as request from "@/shared/utils/request";

const root = "https://m.douban.com/rexxar/api/v2";
const hobbit = { ck: "ck+1", id: "42" };
const search = { ...hobbit, q: " 山 & 海 ", city: "深圳" };
const field = {
  name: "work",
  label: "作品",
  type: "subject_book",
  keyword: "book",
};
const config = {
  field_name: "work",
  display_name: "作品",
  field_type: "subject_book",
  type_keyword: "book",
  is_multiple: true,
  min_value: 0,
  max_value: 3,
  unit: "",
};
const respond = (payload: unknown) =>
  vi.spyOn(request, "gmGetResponse").mockResolvedValue({
    finalUrl: "",
    responseText: JSON.stringify(payload),
    status: 200,
  });

const expectRequest = (
  path: string,
  query: Record<string, string>,
  signal: AbortSignal
) => {
  const [[url, , options]] = vi.mocked(request.gmGetResponse).mock.calls;
  const parsed = new URL(url);
  expect(parsed.origin + parsed.pathname).toBe(root + path);
  expect(Object.fromEntries(parsed.searchParams)).toStrictEqual({
    ck: hobbit.ck,
    ...query,
  });
  expect(options?.signal).toBe(signal);
};

describe("hobbit record fields", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("keeps native field order, units, zero bounds and selection metadata", async () => {
    const { signal } = new AbortController();
    respond({
      record_fields: [
        {
          field_name: "checkin_day",
          display_name: "日期",
          field_type: "date",
          min_value: null,
          max_value: null,
        },
        {
          field_name: "duration",
          display_name: "用时",
          field_type: "int",
          unit: "min",
          min_value: 0,
        },
        {
          field_name: "distance",
          display_name: "距离",
          field_type: "number",
          unit: "km",
          max_value: 12.5,
        },
        { field_name: "note", display_name: "备注", field_type: "str" },
        config,
        {
          field_name: "location",
          display_name: "地点",
          field_type: "poi",
          is_multiple: false,
        },
      ],
    });
    await expect(getHobbitFields(hobbit, signal)).resolves.toStrictEqual([
      { name: "checkin_day", label: "日期", type: "date" },
      { name: "duration", label: "用时", type: "int", unit: "min", min: 0 },
      {
        name: "distance",
        label: "距离",
        type: "number",
        unit: "km",
        max: 12.5,
      },
      { name: "note", label: "备注", type: "str" },
      { ...field, multiple: true, min: 0, max: 3 },
      { name: "location", label: "地点", type: "poi", multiple: false },
    ]);
    expectRequest("/hobbit/42/checkin_config", {}, signal);
  });

  it.each([
    {},
    { id: 43, record_fields: [] },
    { record_fields: [null] },
    { record_fields: [{ ...config, field_name: "" }] },
    { record_fields: [{ ...config, is_multiple: 1 }] },
    { record_fields: [{ ...config, max_value: "2" }] },
  ])("rejects malformed or mismatched configurations %j", async (payload) => {
    respond(payload);
    await expect(getHobbitFields(hobbit)).rejects.toThrow(
      "获取小事记录信息失败"
    );
  });

  it.each(["book", "movie", "tv", "music", "game", "drama"])(
    "looks up %s through mixed subjects",
    async (keyword) => {
      const { signal } = new AbortController();
      const image = "https://img3.doubanio.com/view/photo/s.jpg";
      respond({
        items: [
          { id: 123, title: "山海", card_subtitle: "副标题", cover_url: image },
        ],
      });
      await expect(
        searchHobbitChoices({ ...search, field: { ...field, keyword } }, signal)
      ).resolves.toStrictEqual([
        { id: "123", value: "123", title: "山海", subtitle: "副标题", image },
      ]);
      expectRequest(
        "/search/mix_suggest_subjects",
        {
          type: keyword === "tv" ? "movie" : keyword,
          q: "山 & 海",
          start: "0",
          count: "10",
        },
        signal
      );
    }
  );

  it.each(["place", "bird", "museum", "custom_item", "monument", "knitting"])(
    "passes %s to the hobbit-specific endpoint",
    async (keyword) => {
      const { signal } = new AbortController();
      respond({ items: [] });
      await expect(
        searchHobbitChoices(
          { ...search, field: { ...field, type: keyword, keyword } },
          signal
        )
      ).resolves.toStrictEqual([]);
      expectRequest(
        "/hobbit/42/search_checkin_subjects",
        { type_keyword: keyword, q: "山 & 海", start: "0", count: "10" },
        signal
      );
    }
  );

  it.each([
    ["game", "/search/mix_suggest_subjects", 10],
    ["monument", "/hobbit/42/search_checkin_subjects", 10],
    ["poi", "/thing_place/search_gd_pois", 20],
  ] as const)("uses server pagination for %s", async (keyword, path, count) => {
    const items = [{ id: 1, title: "山海" }];
    const spy = respond({ start: 10, count: 5, total: 16, items });
    const input = { ...search, field: { ...field, type: keyword, keyword } };
    const page = await searchHobbitChoices({ ...input, start: 10 });
    expect(page.nextStart).toBe(15);
    const url = new URL(spy.mock.calls[0][0]);
    expect(url.pathname).toMatch(path);
    expect(url.searchParams.get("start")).toBe("10");
    expect(url.searchParams.get("count")).toBe(String(count));
    respond({ start: 15, count: 5, total: 16, items });
    const end = await searchHobbitChoices({ ...input, start: 15 });
    expect(end.nextStart).toBeUndefined();
  });

  it.each([
    { start: 0, count: 10, items: [{ id: 1, title: "重复" }] },
    { start: 10, count: 0, items: [{ id: 1, title: "停滞" }] },
    { start: 10, count: 10, items: [] },
  ])("stops on a stalled or empty page %j", async (payload) => {
    respond({ ...payload, total: 100 });
    const page = await searchHobbitChoices({ ...search, field, start: 10 });
    expect(page.nextStart).toBeUndefined();
  });

  it("uses the city name and keeps opaque POI ids", async () => {
    const { signal } = new AbortController();
    respond({
      items: [
        {
          id: "B0123",
          title: "南山",
          card_subtitle: "深圳市南山区",
          cover_url: "https://example.org/b.jpg",
        },
      ],
    });
    await expect(
      searchHobbitChoices(
        { ...search, field: { ...field, type: "poi" } },
        signal
      )
    ).resolves.toStrictEqual([
      { id: "B0123", value: "B0123", title: "南山", subtitle: "深圳市南山区" },
    ]);
    expectRequest(
      "/thing_place/search_gd_pois",
      { keywords: "山 & 海", city: "深圳", start: "0", count: "20" },
      signal
    );
  });

  it.each([
    {},
    { items: [{ id: {}, title: "错误" }] },
    { items: [{ id: 1, title: "" }] },
  ])("rejects malformed choices %j", async (payload) => {
    respond(payload);
    await expect(searchHobbitChoices({ ...search, field })).rejects.toThrow(
      "搜索小事记录候选失败"
    );
  });

  it("rejects invalid paths, missing search keywords and canceled requests before fetching", async () => {
    const get = respond({});
    await expect(getHobbitFields({ ...hobbit, id: "../" })).rejects.toThrow(
      "获取小事记录信息失败"
    );
    await expect(
      searchHobbitChoices({ ...search, field: { ...field, keyword: "" } })
    ).rejects.toThrow("搜索小事记录候选失败");
    await expect(
      searchHobbitChoices({ ...search, field }, AbortSignal.abort())
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(get).not.toHaveBeenCalled();
  });

  it("serializes compact dates and ordered ids, preserving zero and omitting empty fields", () => {
    expect(
      serializeHobbitValues({
        checkin_day: "2024-02-29",
        duration: "0",
        distance: "1.50",
        note: " ",
        empty: [],
        work: [
          { id: "7", title: "七", value: "7" },
          { id: "2", title: "二", value: "2" },
        ],
        location: [{ id: "B0123", title: "南山", value: "B0123" }],
      })
    ).toStrictEqual({
      checkin_day: "20240229",
      duration: "0",
      distance: "1.50",
      work: "7,2",
      location: "B0123",
    });
  });
});
