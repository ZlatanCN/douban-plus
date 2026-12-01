import { render } from "preact";
import { afterEach, describe, expect, it, vi } from "vitest";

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

const removeFirstMembership = async () => {
  const choice = await vi.waitFor(() => {
    const label = [...document.querySelectorAll("label")].find((item) =>
      item.textContent?.includes("第一豆列")
    );
    const radio = label?.querySelector<HTMLInputElement>('input[type="radio"]');
    expect(radio).toBeDefined();
    return radio;
  });
  choice?.click();
  const submit = await vi.waitFor(() => {
    const button = document.querySelector<HTMLButtonElement>(
      'button[type="submit"]'
    );
    expect(button?.textContent).toBe("移除收藏");
    return button;
  });
  submit?.click();
  await vi.waitFor(() =>
    expect(document.body.textContent).toContain("已从「第一豆列」移除")
  );
};

const collectedList = { id: "1", is_collected: true, name: "第一豆列" };

describe("PersonageCollectionModal membership", () => {
  afterEach(() => {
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
      await removeFirstMembership();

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
    await vi.waitFor(() =>
      expect(document.body.textContent).toContain("搜索结果")
    );
    await removeFirstMembership();

    expect(request.mock.calls[1]?.[0]).toContain("/search_user_doulists?");
    expect(request.mock.calls[2]?.[0]).toBe("/j/doulist/1/removeitem");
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
    await removeFirstMembership();

    expect(onCollected).not.toHaveBeenCalledWith(false);
  });
});
