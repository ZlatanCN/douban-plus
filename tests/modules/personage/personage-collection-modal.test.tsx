import { render } from "preact";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PersonageCollectionModal } from "@/modules/personage/presentation/personage-collection-modal";

import { renderIntoRoot } from "../../helpers/render";

const profile = {
  awards: null,
  biography: null,
  collaborators: null,
  facts: [],
  gallery: null,
  id: "42",
  name: "示例人物",
  portrait: null,
  recentWorks: null,
  representativeWorks: null,
  upcomingWorks: [],
};

let root: HTMLElement;

const openCollections = (request: typeof fetch) => {
  vi.stubGlobal("fetch", request);
  const onCollected = vi.fn<(collected: boolean) => void>();
  root = renderIntoRoot(
    <PersonageCollectionModal
      onClose={() => {}}
      onCollected={onCollected}
      profile={profile}
    />
  );
  document.body.append(root);
  return onCollected;
};

const removeMembership = async (name = "第一豆列") => {
  const choice = await vi.waitFor(
    () => {
      const label = [...document.querySelectorAll("label")].find((item) =>
        item.textContent?.includes(name)
      );
      const radio = label?.querySelector<HTMLInputElement>(
        'input[type="radio"]'
      );
      expect(radio).toBeDefined();
      return radio;
    },
    { interval: 5 }
  );
  choice?.click();
  const submit = await vi.waitFor(
    () => {
      const button = document.querySelector<HTMLButtonElement>(
        'button[type="submit"]'
      );
      expect(button?.textContent).toBe("移除收藏");
      return button;
    },
    { interval: 5 }
  );
  submit?.click();
  await vi.waitFor(
    () => expect(document.body.textContent).toContain(`已从「${name}」移除`),
    { interval: 5 }
  );
};

const collectedList = { id: "1", is_collected: true, name: "第一豆列" };

describe("PersonageCollectionModal membership", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  });

  afterEach(() => {
    vi.useRealTimers();
    render(null, root);
    root.remove();
    vi.unstubAllGlobals();
  });

  it.each([
    { total: 2, expected: false },
    { total: 3, expected: undefined },
  ])(
    "reports $expected after removal with explicit non-membership and $total lists",
    async ({ expected, total }) => {
      const request = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(
          Response.json({
            doulist: [
              collectedList,
              { id: "2", is_collected: false, name: "第二豆列" },
            ],
            r: 0,
            total,
          })
        )
        .mockResolvedValueOnce(Response.json({ r: 0 }));
      const onCollected = openCollections(request);
      await vi.waitFor(() => expect(onCollected).toHaveBeenCalledWith(true));
      onCollected.mockClear();
      await removeMembership();

      expect(onCollected.mock.calls).toStrictEqual(
        expected === undefined ? [] : [[expected]]
      );
    }
  );

  it("uses known membership to remove a search result without clearing collection status from search alone", async () => {
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        Response.json({ doulist: [collectedList], r: 0, total: 2 })
      )
      .mockResolvedValueOnce(
        Response.json({
          doulist: [
            { id: "1", name: "第一豆列" },
            { id: "2", name: "搜索结果" },
          ],
          r: 0,
          total: 2,
        })
      )
      .mockResolvedValueOnce(Response.json({ r: 0 }));
    const onCollected = openCollections(request);
    await vi.waitFor(() => expect(onCollected).toHaveBeenCalledWith(true));
    const search = document.querySelector<HTMLInputElement>(
      'input[aria-label="搜索豆列"]'
    );
    if (!search) {
      throw new Error("Expected a doulist search field");
    }
    search.value = "示例";
    search.dispatchEvent(new Event("input", { bubbles: true }));
    await vi.advanceTimersByTimeAsync(300);
    await vi.waitFor(
      () => expect(document.body.textContent).toContain("搜索结果"),
      { interval: 5 }
    );
    await removeMembership();

    expect(request.mock.calls[1]?.[0]).toContain("/search_user_doulists?");
    expect(request.mock.calls[2]?.[0]).toBe("/j/doulist/1/removeitem");
    expect(onCollected).not.toHaveBeenCalledWith(false);
  });

  it("returns to the first browse page when search clears and preserves earlier membership", async () => {
    const first = Response.json({ doulist: [collectedList], r: 0, total: 2 });
    const last = Response.json({
      doulist: [{ id: "2", name: "第二豆列", is_collected: true }],
      r: 0,
      total: 2,
    });
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(first.clone())
      .mockResolvedValueOnce(last.clone())
      .mockResolvedValueOnce(
        Response.json({
          doulist: [{ id: "3", name: "搜索结果" }],
          r: 0,
          total: 1,
        })
      )
      .mockResolvedValueOnce(first)
      .mockResolvedValueOnce(last)
      .mockResolvedValueOnce(Response.json({ r: 0 }));
    const onCollected = openCollections(request);
    const more = () =>
      [...root.querySelectorAll("button")].find(
        (button) => button.textContent?.trim() === "加载更多"
      );
    await vi.waitFor(() => expect(more()).toBeDefined());
    more()?.click();
    await vi.waitFor(() => expect(root.textContent).toContain("第二豆列"));
    const search = root.querySelector<HTMLInputElement>(
      'input[aria-label="搜索豆列"]'
    );
    if (!search) {
      throw new Error("Expected a doulist search field");
    }
    search.value = "搜索";
    search.dispatchEvent(new Event("input", { bubbles: true }));
    await vi.advanceTimersByTimeAsync(300);
    await vi.waitFor(() => expect(root.textContent).toContain("搜索结果"), {
      interval: 5,
    });
    search.value = "";
    search.dispatchEvent(new Event("input", { bubbles: true }));
    await vi.advanceTimersByTimeAsync(300);
    await vi.waitFor(() => expect(root.textContent).toContain("第一豆列"), {
      interval: 5,
    });
    expect(request.mock.calls[3]?.[0]).toContain("start=0");
    more()?.click();
    await removeMembership("第二豆列");
    expect(onCollected).not.toHaveBeenCalledWith(false);
  });

  it("does not clear collection status when the last page includes an unknown membership", async () => {
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        Response.json({
          doulist: [collectedList, { id: "2", name: "第二豆列" }],
          r: 0,
          total: 2,
        })
      )
      .mockResolvedValueOnce(Response.json({ r: 0 }));
    const onCollected = openCollections(request);
    await vi.waitFor(() => expect(onCollected).toHaveBeenCalledWith(true));
    await removeMembership();

    expect(onCollected).not.toHaveBeenCalledWith(false);
  });
});
