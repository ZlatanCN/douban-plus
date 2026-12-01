import { afterEach, describe, expect, it, vi } from "vitest";

import { DiscussionCollections } from "@/modules/subject/discussions/discussion-collections";

import { renderIntoRoot } from "../../helpers/render";

const openCollections = async (payload: object) => {
  const request = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json(payload));
  vi.stubGlobal("fetch", request);
  const onChange = vi.fn<(collected: boolean) => void>();
  const root = renderIntoRoot(
    <DiscussionCollections
      apiPath="discussion/42"
      collected
      onChange={onChange}
    />
  );
  const details = root.querySelector("details");
  if (!details) {
    throw new Error("Expected a discussion collection disclosure");
  }
  details.open = true;
  details.dispatchEvent(new Event("toggle"));
  const selection = await vi.waitFor(() => {
    const button = [...root.querySelectorAll("button")].find((item) =>
      item.textContent?.includes("第一豆列")
    );
    expect(button).toBeDefined();
    return button;
  });
  selection?.click();
  const submit = await vi.waitFor(() => {
    const button = [...root.querySelectorAll("button")].find(
      (item) => item.textContent === "移出豆列"
    );
    expect(button).toBeDefined();
    return button;
  });
  return { onChange, request, root, submit };
};

const collectedList = { id: "1", is_collected: true, title: "第一豆列" };

describe("DiscussionCollections membership", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("keeps the optimistic bookmark when the list is paginated and Douban returns no aggregate", async () => {
    const { onChange, request, root, submit } = await openCollections({
      doulists: [collectedList],
      total: 2,
    });
    request.mockResolvedValueOnce(Response.json({}));
    submit?.click();

    await vi.waitFor(() =>
      expect(root.querySelector("details:not([open])")).not.toBeNull()
    );
    expect(onChange.mock.calls).toStrictEqual([[true]]);
  });

  it("clears the optimistic bookmark after removing the last known membership and restores it on failure", async () => {
    const { onChange, request, root, submit } = await openCollections({
      doulists: [
        collectedList,
        { id: "2", is_collected: false, title: "第二豆列" },
      ],
      total: 2,
    });
    request.mockResolvedValueOnce(Response.json({ code: 1 }));
    submit?.click();

    expect(onChange).toHaveBeenNthCalledWith(1, false);
    await vi.waitFor(() =>
      expect(root.textContent).toContain("保存失败，请重试")
    );
    expect(onChange).toHaveBeenNthCalledWith(2, true);
    expect(submit?.textContent).toBe("移出豆列");
  });

  it("keeps the optimistic bookmark when another list's membership is unknown, then accepts Douban's answer", async () => {
    const { onChange, request, submit } = await openCollections({
      doulists: [collectedList, { id: "2", title: "第二豆列" }],
      total: 2,
    });
    request.mockResolvedValueOnce(Response.json({ is_collected: false }));
    submit?.click();

    expect(onChange).toHaveBeenNthCalledWith(1, true);
    await vi.waitFor(() => expect(onChange).toHaveBeenNthCalledWith(2, false));
  });
});
