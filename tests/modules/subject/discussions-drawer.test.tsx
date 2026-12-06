import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { classifyDiscussions } from "@/domains/subject-discussions";
import { useDiscussionDrawerSession } from "@/modules/subject/discussions/subject-discussions-drawer";
import { ModalCloseButton, ModalShell } from "@/shared/components/modal";
import { useModalClose } from "@/shared/components/modal/modal-close-context";

vi.mock(import("@/modules/subject/discussions/discussion-modal"), () => ({
  DiscussionModal: ({ onClose }: { onClose: () => void }) => (
    <ModalShell
      ariaLabel="话题测试"
      className=""
      id="mock-topic"
      onClose={onClose}
      surfaceClassName=""
      surfaceMotion="drawer"
    >
      <MockTopicClose />
    </ModalShell>
  ),
}));

const MockTopicClose = () => (
  <ModalCloseButton ariaLabel="关闭话题" onClick={useModalClose()} size={18} />
);

type Request = {
  url: string;
  onload: (response: {
    finalUrl: string;
    responseText: string;
    status: number;
  }) => void;
};

const groupHref = "https://www.douban.com/group/653616/";
const forumHref = "https://movie.douban.com/subject/1292052/discussion/";
const groupInfo = '<div id="group-info"><h1>测试小组</h1></div>';
const needsJoin = '<div id="group-new-topic-bar">请先加入小组</div>';
const canPost =
  '<div id="group-new-topic-bar"><a href="new_topic">发起讨论</a></div>';
const page = (id: number, next?: number) => `
  <table class="olt"><tr><td><a href="https://www.douban.com/group/topic/${id}/">话题 ${id}</a></td></tr></table>
  ${next ? `<div class="paginator"><a rel="next" href="?start=${next}">下一页</a></div>` : ""}
`;

const abort = () => ({ abort: vi.fn<() => void>() });
const request = vi.hoisted(() => {
  const mock = vi.fn<(options: Request) => { abort: () => void }>();
  vi.stubGlobal("GM_xmlhttpRequest", mock);
  return mock;
});
const send = ({ onload, url }: Request, responseText: string) =>
  onload({ finalUrl: url, responseText, status: 200 });
const respond = (html: string) => {
  request.mockImplementationOnce((options) => {
    send(options, html);
    return abort();
  });
};

const onLoginRequired = vi.fn<(action: string) => void>();

const Harness = ({
  href,
  authRevision,
}: {
  href: string;
  authRevision: number;
}) => {
  const drawer = useDiscussionDrawerSession();
  const source = classifyDiscussions(href);
  return (
    <>
      <a
        href={href}
        onClick={(event) => {
          event.preventDefault();
          if (source) {
            drawer.open({ source, trigger: event.currentTarget });
          }
        }}
      >
        查看全部
      </a>
      {drawer.render({
        authRevision,
        doc: document,
        loggedIn: authRevision > 0,
        loginModal: null,
        onLoginRequired,
      })}
    </>
  );
};

const root = document.createElement("div");
const mount = (href: string, authRevision = 0) =>
  act(() => render(<Harness authRevision={authRevision} href={href} />, root));
const go = (label: string) =>
  act(() => {
    const control = [
      ...root.querySelectorAll<HTMLAnchorElement | HTMLButtonElement>(
        "a, button"
      ),
    ].find(
      (item) =>
        (item.getAttribute("aria-label") ?? item.textContent?.trim()) === label
    );
    expect(control).toBeDefined();
    control?.click();
  });
const open = async (href: string, authRevision = 0) => {
  await mount(href, authRevision);
  await go("查看全部");
};
const joinLink = () =>
  [...root.querySelectorAll("a")].find(
    (link) => link.textContent === "加入小组"
  );
const row = (id: number) =>
  root.querySelector<HTMLAnchorElement>(`a[href$="/topic/${id}/"]`);

describe("subject discussion drawer", () => {
  beforeEach(() => {
    document.body.append(root);
  });

  afterEach(() => {
    render(null, root);
    root.remove();
    request.mockReset();
    onLoginRequired.mockClear();
  });

  it.each([groupHref, forumHref])(
    "opens login from the guest banner at %s",
    async (href) => {
      const html =
        href === groupHref
          ? page(1)
          : page(1).replace("/group/topic/", "/topic/");
      respond(`${groupInfo}${needsJoin}${html}`);
      await open(href);
      await vi.waitFor(() => expect(row(1)).toBeTruthy());
      expect(joinLink()).toBeUndefined();
      expect(root.textContent).not.toContain("已加入");
      await go("登录豆瓣");
      expect(onLoginRequired).toHaveBeenCalledWith("发布讨论");
    }
  );

  it("links signed-in nonmembers to the native group and labels confirmed members", async () => {
    respond(`${groupInfo}${needsJoin}${page(1)}`);
    await open(groupHref, 1);
    await vi.waitFor(() => expect(joinLink()?.href).toBe(groupHref));
    expect(root.textContent).not.toContain("已加入");

    respond(`${groupInfo}${canPost}${page(1)}`);
    await mount(groupHref, 2);
    await vi.waitFor(() => expect(root.textContent).toContain("已加入"));
    expect(joinLink()).toBeUndefined();
    expect(
      root.querySelector('a[aria-label="小组发言"]')?.getAttribute("href")
    ).toBe(`${groupHref}new_topic`);
  });

  it("preserves the list, scroll and cursor when closing a page-two topic during login refresh", async () => {
    respond(`${groupInfo}${needsJoin}${page(1, 25)}`);
    respond(page(2, 50));
    request.mockImplementationOnce(abort);
    await open(groupHref);
    await vi.waitFor(() => expect(row(1)).toBeTruthy());
    await go("加载更多");
    await vi.waitFor(() => expect(row(2)).toBeTruthy());
    const trigger = row(2);
    const scroll = root.querySelector<HTMLElement>('[aria-label="讨论列表"]');
    if (scroll) {
      scroll.scrollTop = 120;
    }
    await act(() => trigger?.click());
    await mount(groupHref, 1);
    await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(3));
    await act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    await vi.waitFor(() => expect(document.activeElement).toBe(trigger));
    expect(scroll?.scrollTop).toBe(120);

    const refresh = request.mock.calls[2]?.[0];
    await act(() => {
      if (refresh) {
        send(refresh, `${groupInfo}${canPost}${page(99, 90)}`);
      }
    });
    expect(row(2)).toBe(trigger);
    expect(row(99)).toBeNull();
    respond(page(3));
    await go("加载更多");
    await vi.waitFor(() => expect(row(3)).toBeTruthy());
    expect(request.mock.calls[3]?.[0].url).toBe(`${groupHref}?start=50`);
  });

  it("focuses the scroll region when the topic row is no longer rendered", async () => {
    respond(page(1));
    await open(groupHref);
    await vi.waitFor(() => expect(row(1)).toBeTruthy());
    await act(() => row(1)?.click());
    const search = root.querySelector<HTMLInputElement>('input[type="search"]');
    await act(() => {
      if (search) {
        search.value = "其他话题";
        search.dispatchEvent(new Event("input", { bubbles: true }));
      }
    });
    expect(row(1)).toBeNull();
    await go("关闭话题");
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(
        root.querySelector('[aria-label="讨论列表"]')
      )
    );
  });
});
