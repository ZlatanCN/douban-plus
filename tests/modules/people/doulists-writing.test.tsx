import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";

import type {
  PeopleDoulistsSection,
  PeopleNotesSection,
  PeopleProfile,
  PeopleReviewsSection,
} from "@/modules/people/domain";
import { DoulistsSection } from "@/modules/people/presentation/doulists";
import { PeoplePage } from "@/modules/people/presentation/page";
import { StatusesSection } from "@/modules/people/presentation/statuses";
import { WritingSection } from "@/modules/people/presentation/writing";
import * as loginSessionModule from "@/shared/components/login-modal/login-session";
import * as requestModule from "@/shared/utils/request";

import { createTestDoc } from "../../helpers/doc";
import { renderIntoRoot } from "../../helpers/render";

vi.mock(import("@/modules/people/doulist-create/transport"), () => ({
  readDoulistTitle: () => Promise.resolve(""),
}));
const resumeCreation = vi.fn<() => void>();

vi.mock(import("@/modules/people/doulist-create/modal"), () => ({
  DoulistCreateModal: ({
    onClose,
    onCreated,
    onLogin,
  }: {
    onClose: () => void;
    onCreated: (item: { id: string; title: string }) => void;
    onLogin: (resume: () => void) => void;
  }) => (
    <div data-create-modal>
      <input />
      <button type="button" onClick={onClose}>
        取消
      </button>
      <button type="button" onClick={() => onLogin(resumeCreation)}>
        登录
      </button>
      <button
        type="button"
        onClick={() => onCreated({ id: "42", title: "新片单" })}
      >
        创建
      </button>
    </div>
  ),
}));

const makeReviews = (
  overrides: Partial<PeopleReviewsSection> = {}
): PeopleReviewsSection => ({
  allHref: "https://www.douban.com/people/BloodzBoi/reviews",
  items: [
    {
      excerpt: "读完第一遍就想重读的后厨回忆录",
      id: "22334455",
      isDefaultCover: false,
      poster: "https://img3.doubanio.com/view/subject/m/public/s123.jpg",
      replyCount: 14,
      reviewUrl: "https://book.douban.com/review/22334455/",
      stars: 5,
      subjectHref: "https://book.douban.com/subject/1082586/",
      subjectTitle: "厨室机密",
      title: "厨房里的摇滚精神",
    },
    {
      excerpt: "没有原图时回退为暗黑替补封套",
      id: "33445566",
      isDefaultCover: true,
      poster:
        "https://asset.doubanio.com/cuphead/movie-static/pics/music_default_large.png",
      replyCount: null,
      reviewUrl: "https://music.douban.com/review/33445566/",
      stars: 4,
      subjectHref: "https://music.douban.com/subject/39099430/",
      subjectTitle: "WHO (REMIXES)",
      title: "深夜舞池的混音切片",
    },
  ],
  totalCount: 48,
  ...overrides,
});

const makeNotes = (
  overrides: Partial<PeopleNotesSection> = {}
): PeopleNotesSection => ({
  allHref: "https://www.douban.com/people/BloodzBoi/notes",
  createHref: null,
  items: [
    {
      date: "2025-10-02 23:36:59",
      excerpt: "今年的釜山电影节是我第一次孤身一人出国去看电影",
      href: "https://www.douban.com/note/876325659/",
      id: "876325659",
      replyCount: 7,
      title: "前几天去了釜山电影节",
    },
  ],
  ...overrides,
});

const makeDoulists = (
  overrides: Partial<PeopleDoulistsSection> = {}
): PeopleDoulistsSection => ({
  createdCount: 12,
  createdHref: "https://www.douban.com/people/BloodzBoi/doulists/",
  followedCount: 2,
  followedHref: "https://www.douban.com/people/BloodzBoi/doulists/collect",
  items: [
    {
      count: 12,
      countUnit: "部",
      href: "https://www.douban.com/doulist/164939317/",
      id: "164939317",
      preview: [
        "1.林中绿洲 Oase",
        "2.夏日红炎 Les Roches Rouges",
        "3.爱未知 M",
      ],
      title: "釜山国际电影节2026 - 我要看的",
      updatedAt: "2026-09-23更新",
    },
    {
      count: 10,
      countUnit: null,
      href: "https://www.douban.com/doulist/165395341/",
      id: "165395341",
      preview: [],
      title: "我的 2026 十佳剧集",
      updatedAt: null,
    },
  ],
  ...overrides,
});

const makeMinimalProfile = (
  overrides: Partial<PeopleProfile> = {}
): PeopleProfile => ({
  archives: [],
  board: null,
  common: null,
  doulists: null,
  friends: null,
  identity: {
    avatar: null,
    bioEditAction: null,
    bioParagraphs: [],
    bioText: "",
    ck: "ck123",
    createEntries: [
      { href: "https://www.douban.com/doulist/new", label: "创建豆列" },
    ],
    doumailHref: null,
    followGroups: [],
    followersCount: 3,
    followersHref: null,
    followingCount: 3,
    followingHref: null,
    id: "184621143",
    ipLocation: null,
    isBlocked: false,
    isFollowing: false,
    joinDate: null,
    location: null,
    locationHref: null,
    name: "窑山村霸",
    perspective: "self",
    reportHref:
      "https://www.douban.com/misc/audit_report?url=https%3A%2F%2Fwww.douban.com%2Fpeople%2F184621143%2F&type=account",
    signature: null,
    signatureEditAction: "/j/people/184621143/edit_signature",
    slug: null,
    unbanHref: null,
  },
  notes: null,
  reviews: null,
  shelves: [],
  statuses: null,
  ...overrides,
});

describe("people DoulistsSection", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = "";
  });

  it("renders bound archival folders on a shelf ledge with index tabs, previews, and colophon", () => {
    const root = renderIntoRoot(
      <DoulistsSection onCreate={null} doulists={makeDoulists()} />
    );

    const binders = [
      ...root.querySelectorAll<HTMLAnchorElement>(".atv-people-folio-binder"),
    ];
    expect(binders).toHaveLength(2);
    expect({
      firstCountTab: binders[0]?.querySelector(".atv-people-folio-tab")
        ?.textContent,
      firstHref: binders[0]?.getAttribute("href"),
      firstPreviews: [
        ...(binders[0]?.querySelectorAll(".atv-people-folio-notes li") ?? []),
      ].map((li) => li.textContent),
      firstTitle: binders[0]?.querySelector(".atv-people-folio-title")
        ?.textContent,
      firstUpdated: binders[0]?.querySelector(".atv-people-folio-colophon")
        ?.textContent,
      hasCreateBtn: Boolean(root.querySelector('[aria-label="创建豆列"]')),
      hasLedge: Boolean(root.querySelector(".atv-people-shelf-ledge")),
      moreHref: root
        .querySelector<HTMLAnchorElement>(".atv-section-more")
        ?.getAttribute("href"),
      secondCountTab: binders[1]?.querySelector(".atv-people-folio-tab")
        ?.textContent,
      secondHasPreview: Boolean(
        binders[1]?.querySelector(".atv-people-folio-notes")
      ),
    }).toStrictEqual({
      firstCountTab: "12 部",
      firstHref: "https://www.douban.com/doulist/164939317/",
      firstPreviews: [
        "1.林中绿洲 Oase",
        "2.夏日红炎 Les Roches Rouges",
        "3.爱未知 M",
      ],
      firstTitle: "釜山国际电影节2026 - 我要看的",
      firstUpdated: "豆列2026-09-23更新",
      hasCreateBtn: false,
      hasLedge: true,
      moreHref: "https://www.douban.com/people/BloodzBoi/doulists/",
      secondCountTab: "10 项",
      secondHasPreview: false,
    });
  });

  it("hides the create action for visitors and omits empty sections from navigation", () => {
    const { cleanup, doc } = createTestDoc("<div></div>", "/people/184621143/");
    const visitor = renderIntoRoot(
      <PeoplePage
        doc={doc}
        profile={makeMinimalProfile({
          identity: {
            ...makeMinimalProfile().identity,
            perspective: "stranger",
          },
          doulists: makeDoulists(),
        })}
      />
    );
    expect(
      visitor.querySelector('[aria-label="创建豆列"], [aria-label="新建"]')
    ).toBeNull();

    const emptyDoulistPage = renderIntoRoot(
      <PeoplePage
        doc={doc}
        profile={makeMinimalProfile({
          doulists: makeDoulists({ items: [] }),
        })}
      />
    );
    expect({
      doulistSection: emptyDoulistPage.querySelector("#atv-people-doulist"),
      navDoulistLink: emptyDoulistPage.querySelector(
        '.atv-stickynav a[href="#atv-people-doulist"]'
      ),
    }).toStrictEqual({
      doulistSection: null,
      navDoulistLink: null,
    });

    cleanup();
  });
});

const mount = (doulists: PeopleDoulistsSection | null) => {
  const root = renderIntoRoot(
    <PeoplePage doc={document} profile={makeMinimalProfile({ doulists })} />
  );
  document.body.append(root);
  return root;
};

const click = (root: HTMLElement, selector: string) => {
  const button = root.querySelector<HTMLButtonElement>(selector);
  if (!button) {
    throw new Error(`Missing ${selector}`);
  }
  act(() => button.click());
  return button;
};

describe("PeoplePage doulist creation", () => {
  afterEach(() => {
    for (const root of document.body.children) {
      render(null, root);
    }
    document.body.innerHTML = "";
    vi.restoreAllMocks();
  });

  it("creates the first section, navigation and notice and restores the menu trigger", async () => {
    const root = mount(null);
    const trigger = click(root, '[aria-label="新建"]');
    click(root, '[role="menuitem"]');
    expect(root.querySelector('[role="menu"]')).toBeNull();
    click(root, "[data-create-modal] button:last-child");
    expect(root.querySelector("[data-create-modal]")).toBeNull();
    expect(root.textContent).toContain("豆列已创建");
    expect(
      root.querySelector('.atv-stickynav a[href="#atv-people-doulist"]')
    ).toBeTruthy();
    expect(
      root.querySelector(".atv-people-folio-binder")?.getAttribute("href")
    ).toBe("https://www.douban.com/doulist/42/");
    await vi.waitFor(() => expect(document.activeElement).toBe(trigger));
  });

  it("prepends once, keeps existing counts and restores the section button on cancel", async () => {
    const root = mount(makeDoulists());
    const selector = 'button[aria-label="创建豆列"]';
    const trigger = click(root, selector);
    expect(trigger.textContent.trim()).toBe("");
    click(root, "[data-create-modal] button");
    await vi.waitFor(() => expect(document.activeElement).toBe(trigger));
    expect(root.textContent).not.toContain("豆列已创建");
    for (let attempt = 0; attempt < 2; attempt += 1) {
      click(root, selector);
      click(root, "[data-create-modal] button:last-child");
    }
    expect(root.textContent).toContain("创建 13 · 关注 2");
    expect(
      [...root.querySelectorAll(".atv-people-folio-title")].map(
        (node) => node.textContent
      )
    ).toStrictEqual([
      "新片单",
      ...makeDoulists().items.map((item) => item.title),
    ]);
  });

  it("keeps the draft mounted through login and resumes creation", async () => {
    let authenticate: (() => void) | undefined;
    vi.spyOn(loginSessionModule, "watchLoginSession").mockImplementation(
      (_doc, onAuthenticated) => {
        authenticate = onAuthenticated;
        return () => {};
      }
    );
    const root = mount(makeDoulists());
    click(root, 'button[aria-label="创建豆列"]');
    const draft = root.querySelector<HTMLInputElement>(
      "[data-create-modal] input"
    );
    if (!draft) {
      throw new Error("Missing draft");
    }
    draft.value = "草稿";
    click(root, "[data-create-modal] button + button");
    await vi.waitFor(() => expect(authenticate).toBeDefined());
    act(() => authenticate?.());
    expect(root.querySelector("[data-create-modal] input")).toBe(draft);
    expect(draft.value).toBe("草稿");
    expect(resumeCreation).toHaveBeenCalledOnce();
  });
});

describe("WritingSection & cross-subdomain ReviewContentModal", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    document.body.innerHTML = "";
  });

  it("switches between two-column and single-column layout, renders mini disc case + archival fallback + manuscript notes, and keeps subject/native links independent", () => {
    const profile = makeMinimalProfile({
      identity: {
        ...makeMinimalProfile().identity,
        name: "血男孩",
        perspective: "stranger",
      },
      notes: makeNotes(),
      reviews: makeReviews(),
    });

    const twoColRoot = renderIntoRoot(
      <WritingSection
        canVote={() => true}
        isAuthenticated
        notes={profile.notes}
        onRequireLogin={vi.fn<() => void>()}
        profileIdentity={profile.identity}
        reviews={profile.reviews}
      />
    );

    const grid = twoColRoot.querySelector(".atv-people-writing-grid");
    const cards = twoColRoot.querySelectorAll(".atv-people-booklet-card");
    const sheets = twoColRoot.querySelectorAll(".atv-people-manuscript-sheet");
    expect({
      cardCount: cards.length,
      colMoreCount: twoColRoot.querySelectorAll(
        ".atv-people-writing-col-title .atv-section-more"
      ).length,
      hasDefaultSleeveFallback: Boolean(
        cards[1]?.querySelector(".atv-people-archival-sleeve")
      ),
      hasDiscPeek: Boolean(
        cards[0]?.querySelector(".atv-people-mini-disc-peek")
      ),
      hasSingleClass: grid?.classList.contains("is-single"),
      nativeHref: cards[0]
        ?.querySelector<HTMLAnchorElement>(".atv-people-review-native-link")
        ?.getAttribute("href"),
      noteDate: sheets[0]?.querySelector(".atv-people-note-date")?.textContent,
      noteReplies: sheets[0]?.querySelector(".atv-people-count-chip")
        ?.textContent,
      reviewReplies: cards[0]?.querySelector(".atv-people-count-chip")
        ?.textContent,
      sectionMoreCount: twoColRoot.querySelectorAll(
        "#atv-people-writing > .atv-section-h-row .atv-section-more"
      ).length,
      sheetCount: sheets.length,
      subjectHref: cards[0]
        ?.querySelector<HTMLAnchorElement>(".atv-people-review-inline-link")
        ?.getAttribute("href"),
    }).toStrictEqual({
      cardCount: 2,
      colMoreCount: 2,
      hasDefaultSleeveFallback: true,
      hasDiscPeek: true,
      hasSingleClass: false,
      nativeHref: "https://book.douban.com/review/22334455/",
      noteDate: "2025-10-02 23:36:59",
      noteReplies: "7",
      reviewReplies: "14",
      sectionMoreCount: 0,
      sheetCount: 1,
      subjectHref: "https://book.douban.com/subject/1082586/",
    });

    // Single-column when only notes exist puts "全部" at the section header only
    const singleNotesRoot = renderIntoRoot(
      <WritingSection
        canVote={() => true}
        isAuthenticated
        notes={profile.notes}
        onRequireLogin={vi.fn<() => void>()}
        profileIdentity={profile.identity}
        reviews={null}
      />
    );
    expect({
      colMoreCount: singleNotesRoot.querySelectorAll(
        ".atv-people-writing-col-title .atv-section-more"
      ).length,
      isSingle: singleNotesRoot
        .querySelector(".atv-people-writing-grid")
        ?.classList.contains("is-single"),
      sectionMoreHref: singleNotesRoot
        .querySelector<HTMLAnchorElement>(
          "#atv-people-writing > .atv-section-h-row .atv-section-more"
        )
        ?.getAttribute("href"),
    }).toStrictEqual({
      colMoreCount: 0,
      isSingle: true,
      sectionMoreHref: "https://www.douban.com/people/BloodzBoi/notes",
    });
  });

  it("opens cross-subdomain ReviewContentModal on card click, loads full review body, and shows explicit error + Douban original link on failure", async () => {
    vi.stubGlobal(
      "location",
      new URL("https://www.douban.com/people/BloodzBoi/")
    );
    const gmGetSpy = vi
      .spyOn(requestModule, "gmGet")
      .mockImplementation((url) => {
        if (url === "https://book.douban.com/review/22334455/") {
          return Promise.resolve(`
            <div class="main">
              <div class="review-content"><p>跨子域完整书评正文内容</p></div>
              <div class="main-panel-useful" data-rid="22334455">
                <button class="useful_count">18</button>
                <button class="useless_count">1</button>
              </div>
            </div>
          `);
        }
        return Promise.reject(new Error("network failed"));
      });

    const { cleanup, doc } = createTestDoc("<div></div>", "/people/BloodzBoi/");
    const profile = makeMinimalProfile({
      identity: {
        ...makeMinimalProfile().identity,
        id: "54654285",
        name: "血男孩",
        perspective: "stranger",
        slug: "BloodzBoi",
      },
      notes: makeNotes(),
      reviews: makeReviews(),
    });

    const pageRoot = renderIntoRoot(<PeoplePage doc={doc} profile={profile} />);

    // Clicking independent subject link must NOT open modal
    const subjectLink = pageRoot.querySelector<HTMLAnchorElement>(
      ".atv-people-review-inline-link"
    );
    subjectLink?.addEventListener("click", (event) => event.preventDefault());
    act(() => {
      subjectLink?.click();
    });
    expect(pageRoot.querySelector("#atv-review-modal")).toBeNull();

    // Clicking first review open button loads book.douban.com full body
    const openButtons = [
      ...pageRoot.querySelectorAll<HTMLButtonElement>(
        ".atv-people-booklet-open-btn"
      ),
    ];
    act(() => {
      openButtons[0]?.click();
    });
    await vi.waitFor(() =>
      expect(
        pageRoot.querySelector("#atv-review-modal .atv-review-modal-body")
          ?.textContent
      ).toContain("跨子域完整书评正文内容")
    );

    expect(gmGetSpy).toHaveBeenCalledWith(
      "https://book.douban.com/review/22334455/",
      "https://book.douban.com/review/22334455/"
    );

    // Close modal via close button
    act(() => {
      pageRoot
        .querySelector<HTMLButtonElement>(
          '#atv-review-modal [aria-label="关闭影评"]'
        )
        ?.click();
    });
    await vi.waitFor(() =>
      expect(pageRoot.querySelector("#atv-review-modal")).toBeNull()
    );

    // Click second review (music.douban.com failure) -> shows explicit error and native Douban link
    act(() => {
      openButtons[1]?.click();
    });
    await vi.waitFor(() =>
      expect(
        pageRoot.querySelector("#atv-review-modal .atv-review-modal-error")
      ).not.toBeNull()
    );

    const errorEl = pageRoot.querySelector(
      "#atv-review-modal .atv-review-modal-error"
    );
    expect({
      errorLinkHref: errorEl?.querySelector("a")?.getAttribute("href"),
      errorText: errorEl?.textContent,
    }).toStrictEqual({
      errorLinkHref: "https://music.douban.com/review/33445566/",
      errorText: "影评内容暂时加载失败在豆瓣原文中打开",
    });

    cleanup();
  });

  it("keeps ReviewContentModal open when unauthenticated vote triggers LoginModal and resumes vote after login", async () => {
    vi.stubGlobal(
      "location",
      new URL("https://www.douban.com/people/BloodzBoi/")
    );
    let notifyLogin: (() => void) | undefined;
    vi.spyOn(loginSessionModule, "watchLoginSession").mockImplementation(
      (_doc, onAuthenticated) => {
        notifyLogin = onAuthenticated;
        return () => {};
      }
    );
    vi.spyOn(requestModule, "gmGet").mockImplementation((url) => {
      if (url === "https://book.douban.com/review/22334455/") {
        return Promise.resolve(`
          <div class="main">
            <div class="review-content"><p>书评正文</p></div>
            <div class="main-panel-useful" data-rid="22334455">
              <button class="useful_count">4</button>
              <button class="useless_count">0</button>
            </div>
          </div>
        `);
      }
      return Promise.resolve(JSON.stringify({ comments: [], total: 0 }));
    });
    const gmPostSpy = vi
      .spyOn(requestModule, "gmPost")
      .mockResolvedValue(
        JSON.stringify({ r: 0, useful_count: 5, useless_count: 0 })
      );

    const { cleanup, doc } = createTestDoc("<div></div>", "/people/BloodzBoi/");
    const profile = makeMinimalProfile({
      identity: {
        ...makeMinimalProfile().identity,
        ck: null,
        id: "54654285",
        name: "血男孩",
        perspective: "stranger",
        slug: "BloodzBoi",
      },
      notes: null,
      reviews: makeReviews(),
    });

    const pageRoot = renderIntoRoot(<PeoplePage doc={doc} profile={profile} />);
    act(() => {
      pageRoot
        .querySelector<HTMLButtonElement>(".atv-people-booklet-open-btn")
        ?.click();
    });
    await vi.waitFor(() =>
      expect(
        pageRoot.querySelector("#atv-review-modal .atv-review-modal-body")
          ?.textContent
      ).toContain("书评正文")
    );

    // Open comments sidebar and click Useful vote button -> triggers LoginModal
    act(() => {
      pageRoot
        .querySelector<HTMLButtonElement>(
          "#atv-review-modal .atv-reader-toggle"
        )
        ?.click();
    });
    await vi.waitFor(() =>
      expect(
        pageRoot.querySelector("#atv-review-modal .atv-vote-btn.up")
      ).not.toBeNull()
    );
    act(() => {
      pageRoot
        .querySelector<HTMLButtonElement>("#atv-review-modal .atv-vote-btn.up")
        ?.click();
    });

    await vi.waitFor(() =>
      expect(
        pageRoot.querySelector("#atv-login-modal-title")?.textContent
      ).toBe("登录豆瓣")
    );

    // Complete login -> LoginModal closes, ReviewContentModal stays open, and resumed vote updates count
    vi.spyOn(requestModule, "getCk").mockReturnValue("fresh-ck");
    act(() => {
      notifyLogin?.();
    });

    await vi.waitFor(() => {
      expect(gmPostSpy).toHaveBeenCalledWith(
        "https://book.douban.com/j/review/22334455/useful",
        "ck=fresh-ck",
        "https://book.douban.com/subject/1082586/",
        { "x-csrf-token": "fresh-ck ck" }
      );
    });
    expect(pageRoot.querySelector("#atv-review-modal")).not.toBeNull();
    cleanup();
  });

  it("opens NoteContentModal when clicking a manuscript note card without navigating", async () => {
    vi.spyOn(requestModule, "gmGetResponse").mockResolvedValue({
      finalUrl: "https://www.douban.com/note/876325659/",
      responseText:
        '<div class="note-header"><h1>前几天去了釜山电影节</h1><a class="note-author" href="/people/BloodzBoi/">血男孩</a><span class="pub-date">2025-10-02</span></div><div id="link-report"><div class="note"><p>釜山日记完整正文</p></div></div>',
      status: 200,
    });
    vi.spyOn(requestModule, "gmGet").mockResolvedValue(
      JSON.stringify({ comments: [], count: 20, start: 0, total: 0 })
    );

    const profile = makeMinimalProfile();
    const root = renderIntoRoot(
      <WritingSection
        canVote={() => true}
        isAuthenticated
        notes={makeNotes()}
        onRequireLogin={vi.fn<() => void>()}
        profileIdentity={profile.identity}
        reviews={null}
      />
    );

    const card = root.querySelector<HTMLAnchorElement>(
      ".atv-people-manuscript-sheet"
    );
    const metaEvent = new MouseEvent("click", {
      bubbles: true,
      button: 0,
      cancelable: true,
      metaKey: true,
    });
    act(() => {
      card?.dispatchEvent(metaEvent);
    });
    expect(metaEvent.defaultPrevented).toBeFalsy();
    expect(root.querySelector("#atv-note-modal")).toBeNull();

    const plainEvent = new MouseEvent("click", {
      bubbles: true,
      button: 0,
      cancelable: true,
    });
    act(() => {
      card?.dispatchEvent(plainEvent);
    });
    expect(plainEvent.defaultPrevented).toBeTruthy();
    await vi.waitFor(() =>
      expect(
        root.querySelector("#atv-note-modal .atv-note-modal-body")?.textContent
      ).toContain("釜山日记完整正文")
    );
  });

  it("opens NoteContentModal when clicking a note link inside StatusesSection", async () => {
    vi.spyOn(requestModule, "gmGetResponse").mockResolvedValue({
      finalUrl: "https://www.douban.com/note/876325659/",
      responseText:
        '<div class="note-header"><h1>前几天去了釜山电影节</h1><a class="note-author" href="/people/BloodzBoi/">血男孩</a><span class="pub-date">2025-10-02</span></div><div id="link-report"><div class="note"><p>来自广播跳转的日记正文</p></div></div>',
      status: 200,
    });
    vi.spyOn(requestModule, "gmGet").mockResolvedValue(
      JSON.stringify({ comments: [], count: 20, start: 0, total: 0 })
    );

    const root = renderIntoRoot(
      <StatusesSection
        isAuthenticated
        onRequireLogin={vi.fn<() => void>()}
        perspective="stranger"
        statuses={{
          allHref: null,
          items: [
            {
              actionPrefix: "写了日记",
              canDelete: false,
              canLike: false,
              canReshare: false,
              headline: "写了日记 前几天去了釜山电影节",
              href: "https://www.douban.com/people/BloodzBoi/status/1/",
              liked: false,
              likes: 0,
              quote: "",
              replyCount: 0,
              sid: "1",
              stars: null,
              targetHref: "https://www.douban.com/note/876325659/",
              targetTitle: "前几天去了釜山电影节",
              time: "2025-10-02",
            },
          ],
        }}
      />
    );

    const target = root.querySelector<HTMLAnchorElement>(
      ".atv-people-status-target"
    );
    const clickEvent = new MouseEvent("click", {
      bubbles: true,
      button: 0,
      cancelable: true,
    });
    act(() => {
      target?.dispatchEvent(clickEvent);
    });
    expect(clickEvent.defaultPrevented).toBeTruthy();
    await vi.waitFor(() =>
      expect(
        root.querySelector("#atv-note-modal .atv-note-modal-body")?.textContent
      ).toContain("来自广播跳转的日记正文")
    );
  });
});
