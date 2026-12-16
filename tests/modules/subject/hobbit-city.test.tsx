import { setTimeout as delay } from "node:timers/promises";

import { render } from "preact";
import { describe, afterEach, expect, it, vi } from "vitest";

import { getOptions } from "@/domains/subject-discussions/compose-options";
import {
  fetchRegions,
  resolveCity,
  searchRegions,
} from "@/domains/subject-discussions/hobbit-city";
import { HobbitCity } from "@/domains/subject-discussions/studio/hobbit-city";

vi.mock(import("@/domains/subject-discussions/compose-options"), () => ({
  getOptions: vi.fn<typeof getOptions>(),
}));
const root = document.createElement("div");
const request = vi.mocked(getOptions);
const country = {
  id: "1",
  name: "United States",
  cn_name: "美国",
  uid: "usa",
  child_cnt: 51,
};
const state = {
  id: "2",
  name: "California",
  cn_name: "加利福尼亚州",
  child_cnt: 1132,
  children: [],
};
const town = { id: "3", name: "Cupertino", cn_name: "库比蒂诺" };
const china = {
  locations: [
    {
      id: "4",
      name: "广东",
      letter: "guangdong",
      children: [{ id: "5", name: "深圳", letter: "shenzhen" }],
    },
  ],
};
const abroad = {
  hot_locations: [country],
  continents: { 北美洲: { locations: [country] } },
};
const button = (label: string) => {
  const found = [...root.querySelectorAll("button")].find((el) =>
    el.textContent?.includes(label)
  );
  if (!found) {
    throw new Error(label);
  }
  return found;
};
const choose = async (label: string) => {
  await vi.waitFor(() => expect(button(label)).toBeTruthy());
  button(label).click();
};
const pick = vi.fn<(name: string) => void>();
const mount = (inferCity = true) => {
  document.body.append(root);
  render(
    <HobbitCity
      ck="test"
      userId="42"
      value=""
      inferCity={inferCity}
      onPick={pick}
    />,
    root
  );
};
describe("Hobbit city picker", () => {
  afterEach(() => {
    render(null, root);
    root.remove();
    localStorage.clear();
    vi.resetAllMocks();
  });

  it("matches profile against IP region, handles pinyin paths and keeps an explicit fallback", async () => {
    request.mockResolvedValueOnce(china);
    const { roots } = await fetchRegions(
      "test",
      "province_city",
      "",
      new AbortController().signal
    );
    expect(searchRegions(roots, "GuangDongShenZhen")[0]?.at(-1)?.name).toBe(
      "深圳"
    );
    expect(
      resolveCity(
        { loc: { id: "5", name: "深圳" }, ip_location: "广东" },
        roots
      )
    ).toBe("深圳");
    expect(
      resolveCity(
        { loc: { id: "7", name: "北京" }, ip_location: "广东" },
        roots
      )
    ).toBe("广东");
    expect(
      resolveCity(
        { loc: { id: "7", name: "北京" }, ip_location: "unknown" },
        roots
      )
    ).toBe("北京");
    expect(resolveCity({}, roots)).toBe("");
  });

  it("loads overseas ancestors on demand, retries a failed level and searches real city names", async () => {
    let fail = true;
    request.mockImplementation((url, q) => {
      if (url.endsWith("/hot_cities")) {
        return Promise.reject(new Error("hot cities unavailable"));
      }
      if (q.parent_loc_id === "1" && fail) {
        fail = false;
        return Promise.reject(new Error("offline"));
      }
      if (q.parent_loc_id) {
        return Promise.resolve({
          locations: [q.parent_loc_id === "1" ? state : town],
        });
      }
      return Promise.resolve(q.scope === "abroad" ? abroad : china);
    });
    mount(false);
    await choose("选择城市");
    await choose("海外");
    await choose("美国");
    await choose("获取地区失败");
    await choose("加利福尼亚州");
    await vi.waitFor(() => expect(button("库比蒂诺")).toBeTruthy());
    const input = root.querySelector("input");
    if (!input) {
      throw new Error("missing search");
    }
    input.value = "cupertino";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await Promise.resolve();
    await choose("库比蒂诺");
    expect(pick).toHaveBeenCalledExactlyOnceWith("Cupertino");
    expect(localStorage.getItem("douban-plus:discussion-city:42")).toBe(
      "Cupertino"
    );
    expect(request).toHaveBeenCalledWith(
      expect.stringContaining("/cities"),
      expect.objectContaining({
        scope: "abroad",
        is_new: "1",
        parent_loc_id: "2",
      }),
      expect.any(String),
      expect.any(AbortSignal)
    );
  });

  it("does not apply a late profile after choosing a place", async () => {
    const deferred = Promise.withResolvers<Record<string, unknown>>();
    request.mockReturnValueOnce(deferred.promise);
    mount();
    await vi.waitFor(() => expect(request).toHaveBeenCalledOnce());
    mount(false);
    deferred.resolve({ loc: { id: "5", name: "深圳" } });
    await delay(60);
    expect(pick).not.toHaveBeenCalled();
  });

  it("uses a saved city before requesting profile data", async () => {
    localStorage.setItem("douban-plus:discussion-city:42", "杭州");
    mount();
    await vi.waitFor(() => expect(pick).toHaveBeenCalledWith("杭州"));
    expect(request).not.toHaveBeenCalled();
  });
});
