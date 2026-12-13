import { render } from "preact";
import { useState } from "preact/hooks";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PhotoDetails } from "@/modules/people/album/pickers";
import { AlbumSettings } from "@/modules/people/album/settings";
import * as transport from "@/modules/people/album/transport";
import type {
  AlbumMetadata,
  AlbumPhoto,
  AlbumSession,
} from "@/modules/people/album/types";

const root = document.createElement("div");
const session: AlbumSession = {
  form: document.createElement("form"),
  photoTemplate: "",
  ck: "",
  uploadUrl: "",
  uploadToken: "",
  albumId: "",
  autosaveUrl: "",
  albums: [
    { id: "42", name: "春天" },
    { id: "43", name: "冬天" },
  ],
  declaration: "来自会话的声明正文",
};
const initial: AlbumMetadata = {
  albumId: "",
  name: "未完成",
  intro: "",
  channels: [],
  order: "desc",
  privacy: "0",
  replyLimit: "",
  watermark: false,
  original: false,
};
const photo: AlbumPhoto = {
  key: "a",
  file: new File([], "a.jpg"),
  url: "",
  status: "queued",
  progress: 0,
  description: "",
  tags: [],
};
const onChange = vi.fn<(patch: Partial<AlbumMetadata>) => void>();
const onPhoto = vi.fn<(patch: Partial<AlbumPhoto>) => void>();
const onLogin = vi.fn<() => void>();
const Editor = ({
  selected,
  disabled,
}: {
  selected: AlbumPhoto | undefined;
  disabled: boolean;
}) => {
  const [value, setValue] = useState(initial);
  return (
    <>
      {selected && (
        <PhotoDetails
          key={selected.key}
          photo={selected}
          onPhoto={onPhoto}
          disabled={disabled}
        />
      )}
      <AlbumSettings
        disabled={disabled}
        onChange={(patch) => {
          onChange(patch);
          setValue({ ...value, ...patch });
        }}
        onLogin={onLogin}
        session={session}
        value={value}
      />
    </>
  );
};
const mount = (selected?: AlbumPhoto, disabled = false) => {
  document.body.append(root);
  act(() => render(<Editor selected={selected} disabled={disabled} />, root));
};
const get = (label: string) => {
  const el = [
    ...root.querySelectorAll<HTMLElement>("button,input,textarea,select"),
  ].find(
    (node) =>
      node.getAttribute("aria-label") === label || node.textContent === label
  );
  if (!el) {
    throw new Error(`找不到 ${label}`);
  }
  return el;
};
const click = (label: string) => act(() => get(label).click());
const input = (label: string, value: string) =>
  act(() => {
    const el = get(label);
    if (
      !(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)
    ) {
      throw new TypeError(label);
    }
    el.value = value;
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
const keydown = (el: HTMLElement, key: string, isComposing = false) =>
  act(() => {
    el.dispatchEvent(
      new KeyboardEvent("keydown", {
        key,
        isComposing,
        bubbles: true,
        cancelable: true,
      })
    );
  });

const setupPicker = (selected = photo) => {
  Object.defineProperty(HTMLElement.prototype, "showPopover", {
    configurable: true,
    value: vi.fn<() => void>(),
  });
  mount(selected);
};

describe(AlbumSettings, () => {
  afterEach(() => {
    render(null, root);
    root.remove();
    vi.clearAllMocks();
    vi.restoreAllMocks();
    Reflect.deleteProperty(HTMLElement.prototype, "showPopover");
    session.form.replaceChildren();
  });

  it("expands the statement inline independently of consent", () => {
    mount();
    const label = "《豆瓣原创相册声明》";
    click(label);
    expect(get(label).getAttribute("aria-expanded")).toBe("true");
    expect(root.querySelector("dialog")).toBeNull();
    expect(root.textContent).toContain(session.declaration);
    click(label);
    expect(root.textContent).not.toContain(session.declaration);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("allows explicit consent and withdrawal", () => {
    mount();
    click("原创内容");
    expect(onChange).toHaveBeenLastCalledWith({ original: true });
    click("原创内容");
    expect(onChange).toHaveBeenLastCalledWith({ original: false });
  });

  it("reads submitted choice values from the form and keeps switches independent", () => {
    session.form.innerHTML =
      '<label><input type="radio" name="privacy" value="F">仅朋友可见</label><label><input type="radio" name="order" value="True">最新上传在前</label><input type="checkbox" name="reply_limit" value="on">';
    mount();
    expect(get("浏览权限").textContent).toContain("仅朋友可见");
    expect(get("显示顺序").textContent).toContain("最新上传在前");
    click("仅关注人可回应");
    expect(onChange).toHaveBeenLastCalledWith({ replyLimit: "on" });
    click("照片水印");
    expect(onChange).toHaveBeenLastCalledWith({ watermark: true });
  });

  it("refuses consent without a declaration", () => {
    const original = session.declaration;
    session.declaration = "";
    try {
      mount();
      click("原创内容");
      expect(get("原创内容").matches(":disabled")).toBeTruthy();
      expect(root.textContent).toContain("未能获取");
      expect(root.textContent).not.toContain("同意声明");
      expect(onChange).not.toHaveBeenCalled();
    } finally {
      session.declaration = original;
    }
  });

  it("ignores IME confirmation, validates weighted tag length and restores focus on Escape", () => {
    setupPicker();
    click("编辑照片标签");
    const field = get("输入标签");
    expect(document.activeElement).toBe(field);
    input("输入标签", "山");
    keydown(field, "Enter", true);
    expect(onPhoto).not.toHaveBeenCalled();
    input("输入标签", `${"山".repeat(20)}a`);
    keydown(field, "Enter");
    expect(root.textContent).toContain("40");
    expect(onPhoto).not.toHaveBeenCalled();
  });

  it("accepts 40 weighted units and discards an uncommitted draft on Escape", () => {
    setupPicker();
    click("编辑照片标签");
    const field = get("输入标签");
    const valid = `${"山".repeat(19)}ab`;
    input("输入标签", valid);
    keydown(field, " ");

    input("输入标签", "草稿");
    keydown(field, "Escape");
    expect(onPhoto).toHaveBeenCalledExactlyOnceWith({ tags: [valid] });
    expect(document.activeElement).toBe(get("编辑照片标签"));
    expect(root.querySelector("dialog")).toBeNull();
  });

  it("limits each photo to five tags and permits removal at the limit", () => {
    setupPicker({ ...photo, tags: ["一", "二", "三", "四", "五"] });
    click("编辑照片标签");
    input("输入标签", "六");
    keydown(get("输入标签"), "Enter");
    expect(onPhoto).not.toHaveBeenCalled();
    expect(root.textContent).toContain("最多添加 5");
    click("移除标签：一");
    expect(onPhoto).toHaveBeenCalledWith({ tags: ["二", "三", "四", "五"] });
  });

  it("applies recommended channels immediately and keeps them on outside dismissal", async () => {
    const channels = [{ id: "旅行", name: "旅行" }];
    vi.spyOn(transport, "searchChannels").mockResolvedValue(channels);
    setupPicker();
    click("投递频道");
    await vi.waitFor(() => get("旅行"));
    click("旅行");
    expect(onChange).toHaveBeenLastCalledWith({ channels });
    expect(onPhoto).not.toHaveBeenCalled();
    act(() => {
      document.body.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    });
    expect(root.querySelector("dialog")).toBeNull();
    expect(get("投递频道").textContent).toContain("旅行");
    click("投递频道");
    click("移除频道：旅行");
    expect(onChange).toHaveBeenLastCalledWith({ channels: [] });
  });

  it("keeps search results for consecutive choices and avoids adding a different channel on duplicate Enter", async () => {
    const channels = ["摄影", "摄影作品"].map((name) => ({ name, id: name }));
    vi.spyOn(transport, "searchChannels").mockResolvedValue(channels);
    setupPicker();
    click("投递频道");
    input("搜索频道", "摄影");
    await vi.waitFor(() => get("摄影"));
    click("摄影");
    expect(get("搜索频道")).toHaveProperty("value", "摄影");
    keydown(get("搜索频道"), "Enter");
    expect(onChange).toHaveBeenCalledOnce();
    click("摄影作品");
    expect(onChange).toHaveBeenLastCalledWith({ channels });
    expect(root.textContent).toContain("该频道已添加");
  });

  it("limits album channels to five", async () => {
    const channels = ["旅行", "摄影", "设计", "时尚", "绘画", "美食"].map(
      (name) => ({ name, id: name })
    );
    vi.spyOn(transport, "searchChannels").mockResolvedValue(channels);
    setupPicker();
    click("投递频道");
    await vi.waitFor(() => get("旅行"));
    for (const item of channels.slice(0, 5)) {
      click(item.name);
    }
    expect(get("美食").hasAttribute("disabled")).toBeTruthy();
    expect(root.textContent).toContain("已选满 5 个频道");
    expect(onChange).toHaveBeenLastCalledWith({
      channels: channels.slice(0, 5),
    });
  });

  it("clears the picker and draft when the photo changes", () => {
    setupPicker();
    click("编辑照片标签");
    input("输入标签", "春天");
    mount({ ...photo, key: "b" });
    expect(root.querySelector("dialog")).toBeNull();
    expect(onPhoto).not.toHaveBeenCalled();
  });

  it("drops an open popover when the album locks", () => {
    setupPicker();
    click("投递频道");
    mount(photo, true);
    expect(root.querySelector("dialog")).toBeNull();
    expect(root.querySelector("fieldset")?.disabled).toBeTruthy();
  });

  it("accepts custom channels on Enter but ignores IME confirmation and duplicates", () => {
    vi.spyOn(transport, "searchChannels").mockResolvedValue([]);
    setupPicker();
    click("投递频道");
    const field = get("搜索频道");
    input("搜索频道", "山野");
    keydown(field, "Enter", true);
    expect(onChange).not.toHaveBeenCalled();
    keydown(field, "Enter");
    input("搜索频道", "山野");
    keydown(field, "Enter");
    expect(onChange).toHaveBeenCalledExactlyOnceWith({
      channels: [{ id: "山野", name: "山野" }],
    });
  });

  it("retries failed channel searches and accepts a single match on Enter", async () => {
    const found = { id: "9", name: "山野" };
    vi.spyOn(transport, "searchChannels")
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce([found]);
    setupPicker();
    click("投递频道");
    input("搜索频道", "山");
    await vi.waitFor(() =>
      expect(root.textContent).toContain("搜索失败，重试")
    );
    click("搜索失败，重试");
    await vi.waitFor(() => expect(root.textContent).toContain("山野"));
    keydown(get("搜索频道"), "Enter");
    expect(onChange).toHaveBeenCalledWith({ channels: [found] });
  });

  it("aborts superseded searches and forwards only current login failures", async () => {
    const search = vi.spyOn(transport, "searchChannels").mockResolvedValue([]);
    setupPicker();
    click("投递频道");
    input("搜索频道", "山");
    await vi.waitFor(() => expect(search).toHaveBeenCalledOnce());
    search.mockRejectedValueOnce(new transport.AlbumLoginError());
    input("搜索频道", "山野");
    await vi.waitFor(() => expect(onLogin).toHaveBeenCalledOnce());
    expect(search.mock.calls[0][1].aborted).toBeTruthy();
  });

  it("limits metadata length and edits only the selected photo", () => {
    mount(photo);
    expect(get("相册名称").getAttribute("maxlength")).toBe("20");
    expect(get("相册描述").getAttribute("maxlength")).toBe("128");

    input("照片描述", "晨光");
    expect(onPhoto).toHaveBeenCalledWith({ description: "晨光" });
  });

  it("hides the new-album watermark switch when the form omits it for existing albums", () => {
    session.form.innerHTML =
      '<div id="new_album"><input type="checkbox" name="need_watermark"></div>';
    mount();
    click("已有相册");
    expect(root.textContent).not.toContain("照片水印");
  });

  it("keeps new album fields across album search", () => {
    mount();
    input("相册名称", "山间");
    click("已有相册");
    input("搜索相册", "冬");
    expect(root.querySelector(".atv-album-options")?.textContent).not.toContain(
      "春天"
    );
    expect(root.querySelector("output")?.textContent).toContain("春天");
    click("冬天");
    expect(onChange).toHaveBeenLastCalledWith({ albumId: "43" });
    click("新建相册");
    expect(onChange).toHaveBeenLastCalledWith({ albumId: "" });
    expect(get("相册名称")).toHaveProperty("value", "山间");
  });
});
