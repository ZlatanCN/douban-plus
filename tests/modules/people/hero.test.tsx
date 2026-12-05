import { act } from "preact/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";

import { extractPeopleProfile } from "@/modules/people/extract/profile";
import { PeopleHero } from "@/modules/people/presentation/hero";
import { mountPeople } from "@/modules/people/runtime/mount";
import { selectAmbientCovers } from "@/modules/people/section-identity";

import { createTestDoc } from "../../helpers/doc";
import { renderIntoRoot } from "../../helpers/render";

const FULL_STRANGER_DOC = `
  <div id="wrapper">
    <div id="content">
      <div class="grid-16-8 clearfix">
        <div class="article">
          <div id="db-usr-profile">
            <div class="pic"><img src="https://img9.doubanio.com/icon/u54654285-86.jpg" /></div>
            <div class="info">
              <h1>血男孩 <div class="signature_display pl">full time digger</div></h1>
            </div>
          </div>
          <div id="common" class="mod">
            <h2>我和血男孩共同的喜好(39)</h2>
            <ul>
              <li><a href="https://movie.douban.com/subject/6981153/" title="爱尔兰人"><img src="https://img9.doubanio.com/view/photo/s_ratio_poster/public/p2568902055.webp" /></a></li>
              <li><a href="https://movie.douban.com/subject/1307106/" title="无间道2"><img src="https://img3.doubanio.com/view/photo/s_ratio_poster/public/p958008320.webp" /></a></li>
            </ul>
          </div>
          <div id="movie" class="mod">
            <h2>血男孩的电影 (<span class="pl"><a href="https://movie.douban.com/people/BloodzBoi/collect">1685部看过</a></span>)</h2>
            <div class="substatus">看过</div>
            <ul>
              <li class="aob"><a href="https://movie.douban.com/subject/39087804/" title="Behind the Green Ring"><img src="https://asset.doubanio.com/cuphead/movie-static/pics/movie_default_large.png" /></a></li>
            </ul>
          </div>
          <div id="music" class="mod">
            <h2>血男孩的音乐 (<span class="pl"><a href="https://music.douban.com/people/BloodzBoi/collect">8201张听过</a></span>)</h2>
            <div class="substatus">听过</div>
            <ul>
              <li class="aob"><a href="https://music.douban.com/subject/39099430/" title="kuru - Stay true forever"><img src="https://img3.doubanio.com/view/subject/m/public/s35737567.webp" /></a></li>
              <li class="aob"><a href="https://music.douban.com/subject/39044443/" title="逆流 - EFFICACY - Live"><img src="https://img3.doubanio.com/view/subject/m/public/s35699350.webp" /></a></li>
              <li class="aob"><a href="https://music.douban.com/subject/39044572/" title="Flux"><img src="https://img3.doubanio.com/view/subject/m/public/s35700277.webp" /></a></li>
            </ul>
          </div>
          <div id="doulist" class="mod">
            <h2>血男孩的豆列 (<span class="pl"><a href="https://www.douban.com/people/BloodzBoi/doulists/">创建12</a></span>)</h2>
            <ul><li><a href="https://www.douban.com/doulist/164939317/">片单A (12)</a></li></ul>
          </div>
          <div id="review" class="mod">
            <h2>血男孩的评论 (<span class="pl"><a href="https://www.douban.com/people/BloodzBoi/reviews">评论48</a></span>)</h2>
            <ul class="tlst">
              <li class="nlst"><h3><a href="https://movie.douban.com/review/17863070/">首映</a></h3></li>
              <li class="ilst"><a href="https://movie.douban.com/subject/37154591/" title="泥面人"><img src="https://img2.doubanio.com/view/photo/s_ratio_poster/public/p2937582871.webp" /></a></li>
              <li class="clst"><div class="review-short">短摘</div></li>
            </ul>
          </div>
        </div>
        <div class="aside">
          <div id="profile">
            <img class="userface" src="https://img9.doubanio.com/icon/ul54654285-86.webp" />
            <div class="user-info">
              常居: <a href="https://beijing.douban.com/">北京</a>
              <div class="pl">54654285 (BloodzBoi)<br/>2011-09-26加入<br/>IP属地：北京</div>
            </div>
            <div class="user-intro">
              <div id="intro_display">第一行<br/>第二行<br/>第三行<br/>第四行<br/>第五行 <a href="https://www.douban.com/link2/?url=https%3A%2F%2Fboxd.it%2FcllKb">https://boxd.it/cllKb</a></div>
            </div>
            <div class="user-opt">
              <a class="j a_add_contact" href="#">关注此人</a>
              <a href="https://www.douban.com/doumail/write?to=54654285">发豆邮</a>
            </div>
          </div>
          <div id="book" class="mod">
            <h2>血男孩的书 (<span class="pl"><a href="https://book.douban.com/people/BloodzBoi/collect">28本读过</a></span>)</h2>
            <ul><li><a href="https://book.douban.com/subject/1082586/">厨室机密</a></li></ul>
          </div>
          <div id="game" class="mod">
            <h2>血男孩的游戏 (<span class="pl"><a href="https://www.douban.com/people/54654285/games?action=collect">玩过273</a></span>)</h2>
            <ul>
              <li><a href="https://www.douban.com/game/36090797/">足球经理2023 Football Manager 2023</a></li>
              <li><a href="https://www.douban.com/game/26306857/">迈阿密热线2：空号 Hotline Miami 2: Wrong Number</a></li>
              <li><a href="https://www.douban.com/game/30173608/">APE OUT</a></li>
              <li><a href="https://www.douban.com/game/35494599/">不朽</a></li>
            </ul>
          </div>
          <div id="statuses" class="mod">
            <h2>血男孩的广播 (<span class="pl"><a href="/people/BloodzBoi/statuses">全部</a></span>)</h2>
            <div class="status-item" data-sid="101"><div class="bd"><div class="text">听过</div><div class="actions"><span class="created_at"><a href="/people/54654285/status/101/">今天</a></span></div></div></div>
          </div>
          <div id="friend" class="mod">
            <h2>血男孩的关注 (<span class="pl"><a href="/people/BloodzBoi/contacts">成员13</a></span>)</h2>
          </div>
          <p class="rev-link"><a href="/people/BloodzBoi/rev_contacts">&gt; 被7554人关注</a></p>
        </div>
      </div>
    </div>
  </div>
`;

const ZERO_COVER_SELF_DOC = `
  <div id="wrapper">
    <div id="content">
      <div class="grid-16-8 clearfix">
        <div class="article">
          <div id="db-usr-profile">
            <div class="pic"><img src="https://img3.doubanio.com/icon/user_normal.jpg" /></div>
            <div class="info">
              <h1>
                窑山村霸
                <div id="edit_signature">
                  <span id="display"></span>
                  <span id="edi">(<a class="sign-text" href="#">添加签名档</a>)</span>
                  <form action="/j/people/184621143/edit_signature"><input type="hidden" name="ck" value="1LbU" /></form>
                </div>
              </h1>
              <ul><li><a href="https://www.douban.com/settings/">设置</a></li></ul>
            </div>
          </div>
          <div id="movie" class="mod">
            <h2>我看 (<span class="pl"><a href="https://movie.douban.com/mine?status=collect">12部看过</a></span>)</h2>
            <div class="substatus">看过</div>
            <ul>
              <li class="aob"><a href="https://movie.douban.com/subject/1/" title="无封面片"><img src="https://asset.doubanio.com/cuphead/movie-static/pics/movie_default_large.png" /></a></li>
            </ul>
          </div>
        </div>
        <div class="aside">
          <div id="profile">
            <img class="userface" src="https://img3.doubanio.com/icon/user_normal.jpg" />
            <div class="user-info"><div class="pl">184621143<br/>2018-09-16加入<br/>IP属地：广东</div></div>
            <div class="user-intro"><span id="intro_display">狠话太逼真 ( <a href="#">编辑</a> )</span></div>
          </div>
          <div id="friend" class="mod">
            <h2>我的关注 (<span class="pl"><a href="/contacts/list">成员0</a></span>)</h2>
          </div>
          <p class="rev-link"><a href="/people/184621143/rev_contacts">&gt; 被0人关注</a></p>
        </div>
      </div>
    </div>
  </div>
`;

const mockBioLayout = (scrollHeight: number, lineHeight = 24) => {
  vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(
    scrollHeight
  );
  vi.spyOn(window, "getComputedStyle").mockReturnValue({
    lineHeight: `${lineHeight}px`,
  } as CSSStyleDeclaration);
};

describe("PeopleHero & Cultural Dossier Shell", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.body.innerHTML = "";
  });

  it("synthesizes ambient curtain from up to 4 real non-default covers and ignores Douban placeholders", () => {
    const { cleanup, doc } = createTestDoc(
      FULL_STRANGER_DOC,
      "/people/BloodzBoi/"
    );
    const profile = extractPeopleProfile(doc);
    expect(profile).not.toBeNull();
    const covers = profile ? selectAmbientCovers(profile) : [];
    expect(covers).toHaveLength(4);
    expect(
      covers.some((url) => url.includes("movie_default_large.png"))
    ).toBeFalsy();

    mountPeople(doc);

    const ambient = doc.querySelector(".atv-people-hero-ambient");
    expect({
      hasEmptyClass: ambient?.classList.contains("is-empty"),
      imageCount: doc.querySelectorAll(".atv-people-hero-ambient-img").length,
    }).toStrictEqual({
      hasEmptyClass: false,
      imageCount: 4,
    });

    cleanup();
  });

  it("falls back to subtle dark-gray ambient glow and neutral initial avatar when covers and avatar are absent/default", () => {
    const { cleanup, doc } = createTestDoc(
      ZERO_COVER_SELF_DOC,
      "/people/184621143/"
    );

    mountPeople(doc);

    const ambient = doc.querySelector(".atv-people-hero-ambient");
    expect({
      ambientImgs: doc.querySelectorAll(".atv-people-hero-ambient-img").length,
      avatarImg: doc.querySelector(".atv-people-avatar"),
      fallbackInitial: doc.querySelector(".atv-people-avatar-fallback")
        ?.textContent,
      isEmptyAmbient: ambient?.classList.contains("is-empty"),
    }).toStrictEqual({
      ambientImgs: 0,
      avatarImg: null,
      fallbackInitial: "窑",
      isEmptyAmbient: true,
    });
    expect(doc.querySelector("#atv-douban-root")?.textContent).not.toContain(
      "(添加签名档)"
    );
    expect(
      doc.querySelector(".atv-people-signature.is-empty")?.textContent
    ).toBe("添加签名档…");

    cleanup();
  });

  it("clamps long bio to 4 lines and toggles expansion with aria-expanded", async () => {
    const { cleanup, doc } = createTestDoc(
      FULL_STRANGER_DOC,
      "/people/BloodzBoi/"
    );
    mockBioLayout(140, 24);

    mountPeople(doc);

    await vi.waitFor(() =>
      expect(doc.querySelector(".atv-people-bio-toggle")).not.toBeNull()
    );
    const toggle = doc.querySelector<HTMLButtonElement>(
      ".atv-people-bio-toggle"
    );
    expect({
      clamped: doc
        .querySelector(".atv-people-bio-text")
        ?.classList.contains("is-clamped"),
      expanded: toggle?.getAttribute("aria-expanded"),
      label: toggle?.textContent,
    }).toStrictEqual({
      clamped: true,
      expanded: "false",
      label: "展开全部",
    });

    toggle?.click();
    await Promise.resolve();

    const updatedToggle = doc.querySelector<HTMLButtonElement>(
      ".atv-people-bio-toggle"
    );
    expect({
      expandedClass: doc
        .querySelector(".atv-people-bio-text")
        ?.classList.contains("is-expanded"),
      expandedAttr: updatedToggle?.getAttribute("aria-expanded"),
      label: updatedToggle?.textContent,
    }).toStrictEqual({
      expandedAttr: "true",
      expandedClass: true,
      label: "收起",
    });

    cleanup();
  });

  it("hides bio expand toggle when bio fits within 4 lines", () => {
    const { cleanup, doc } = createTestDoc(
      ZERO_COVER_SELF_DOC,
      "/people/184621143/"
    );
    mockBioLayout(48, 24);

    mountPeople(doc);

    expect(doc.querySelector(".atv-people-bio-toggle")).toBeNull();
    expect(
      doc
        .querySelector(".atv-people-bio-text")
        ?.classList.contains("is-expanded")
    ).toBeTruthy();

    cleanup();
  });

  it("renders anodized cultural ledger with non-zero counts and scrolls to target sections", () => {
    const { cleanup, doc } = createTestDoc(
      FULL_STRANGER_DOC,
      "/people/BloodzBoi/"
    );
    const originalScrollIntoView = Object.getOwnPropertyDescriptor(
      Element.prototype,
      "scrollIntoView"
    );
    const scrollIntoView = vi.fn<() => void>();
    Object.defineProperty(Element.prototype, "scrollIntoView", {
      configurable: true,
      value: scrollIntoView,
      writable: true,
    });

    try {
      mountPeople(doc);

      const ledgerLabels = [
        ...doc.querySelectorAll(
          ".atv-people-ledger-cell .atv-people-ledger-label"
        ),
      ].map((el) => el.textContent);
      expect(ledgerLabels).toStrictEqual([
        "看过",
        "读过",
        "听过",
        "玩过",
        "豆列",
        "被关注",
      ]);

      const firstCell = doc.querySelector<HTMLButtonElement>(
        ".atv-people-ledger-cell"
      );
      firstCell?.click();
      expect(scrollIntoView).toHaveBeenCalledOnce();
    } finally {
      if (originalScrollIntoView) {
        Object.defineProperty(
          Element.prototype,
          "scrollIntoView",
          originalScrollIntoView
        );
      } else {
        Reflect.deleteProperty(Element.prototype, "scrollIntoView");
      }
      cleanup();
    }
  });

  it("renders people-scoped interactive action pills and controls for follow, following, and blocked states", () => {
    const { cleanup, doc } = createTestDoc(
      FULL_STRANGER_DOC,
      "/people/BloodzBoi/"
    );
    mountPeople(doc);

    expect({
      followLabel: doc.querySelector(".atv-people-pill-btn.is-primary")
        ?.textContent,
      hasMoreBtn: Boolean(
        doc.querySelector('.atv-people-actions button[aria-label="更多"]')
      ),
      legacyIconBtn: doc.querySelector(".atv-icon-btn"),
      legacyPillBtn: doc.querySelector(".atv-pill-btn"),
      mailAriaLabel: doc
        .querySelector(".atv-people-actions a.atv-people-icon-btn")
        ?.getAttribute("aria-label"),
    }).toStrictEqual({
      followLabel: "关注",
      hasMoreBtn: true,
      legacyIconBtn: null,
      legacyPillBtn: null,
      mailAriaLabel: "发豆邮",
    });
    cleanup();

    const extracted = createTestDoc(FULL_STRANGER_DOC, "/people/BloodzBoi/");
    const profile = extractPeopleProfile(extracted.doc);
    extracted.cleanup();
    expect(profile).not.toBeNull();
    if (!profile) {
      return;
    }

    const followingRoot = renderIntoRoot(
      <PeopleHero
        doc={document}
        profile={{
          ...profile,
          identity: { ...profile.identity, isFollowing: true },
        }}
      />
    );
    const blockedRoot = renderIntoRoot(
      <PeopleHero
        doc={document}
        profile={{
          ...profile,
          identity: { ...profile.identity, isBlocked: true },
        }}
      />
    );
    expect({
      blockedBtn: blockedRoot.querySelector(".atv-people-pill-btn.is-blocked")
        ?.textContent,
      followingBtn: followingRoot.querySelector(
        ".atv-people-pill-btn.is-following"
      )?.textContent,
      hasGroupTagBtn: Boolean(
        followingRoot.querySelector('button[aria-label="关注分组"]')
      ),
      legacyPillBtn: followingRoot.querySelector(".atv-pill-btn"),
    }).toStrictEqual({
      blockedBtn: "已拉黑",
      followingBtn: "已关注",
      hasGroupTagBtn: true,
      legacyPillBtn: null,
    });
  });

  it("unmounts broken ambient cover images cleanly and renders non-link ledger cell when target and href are both null", () => {
    const { cleanup, doc } = createTestDoc(
      FULL_STRANGER_DOC,
      "/people/BloodzBoi/"
    );
    const profile = extractPeopleProfile(doc);
    cleanup();
    expect(profile).not.toBeNull();
    if (!profile) {
      return;
    }

    const staticLedgerProfile = {
      ...profile,
      archives: [],
      board: null,
      friends: null,
      identity: {
        ...profile.identity,
        followersCount: 42,
        followersHref: null,
      },
    };
    const root = renderIntoRoot(
      <PeopleHero doc={document} profile={staticLedgerProfile} />
    );

    const firstAmbient = root.querySelector(".atv-people-hero-ambient-img");
    expect(firstAmbient).not.toBeNull();
    act(() => {
      firstAmbient?.dispatchEvent(new Event("error"));
      firstAmbient?.dispatchEvent(new Event("error"));
    });
    const cells = [...root.querySelectorAll(".atv-people-ledger-cell")];
    const lastCell = cells.at(-1);
    expect({
      ambientFallbacks: root.querySelector(
        ".atv-people-hero-ambient-grid .atv-safe-image-fallback"
      ),
      ambientImgs: root.querySelectorAll(".atv-people-hero-ambient-img").length,
      lastCellHref: lastCell?.getAttribute("href"),
      lastCellTag: lastCell?.tagName,
      lastCellText: lastCell?.textContent,
    }).toStrictEqual({
      ambientFallbacks: null,
      ambientImgs: 3,
      lastCellHref: null,
      lastCellTag: "DIV",
      lastCellText: "42被关注",
    });
  });

  it("shows the music release above its artist when the native label supplies both", () => {
    const { doc, cleanup } = createTestDoc(
      FULL_STRANGER_DOC,
      "/people/BloodzBoi/"
    );
    mountPeople(doc);

    const plaques = doc.querySelectorAll(
      "#atv-people-music .atv-people-shelf-plaque"
    );
    expect(
      [...plaques].map((plaque) => ({
        artist:
          plaque.querySelector(".atv-people-shelf-plaque-meta")?.textContent ??
          null,
        release: plaque.querySelector(".atv-people-shelf-plaque-title")
          ?.textContent,
      }))
    ).toStrictEqual([
      { artist: "kuru", release: "Stay true forever" },
      { artist: "逆流", release: "EFFICACY - Live" },
      { artist: null, release: "Flux" },
    ]);
    cleanup();
  });

  it("renders a visitor's native game list as book spines with bilingual tooltips", () => {
    const { doc, cleanup } = createTestDoc(
      FULL_STRANGER_DOC,
      "/people/BloodzBoi/"
    );
    mountPeople(doc);

    const spines = doc.querySelectorAll<HTMLAnchorElement>(
      "#atv-people-game .atv-people-book-spine"
    );
    expect(
      [...spines].map((spine) => ({
        title: spine.querySelector(".atv-people-book-spine-title")?.textContent,
        tooltip: spine.title,
      }))
    ).toStrictEqual([
      {
        title: "足球经理2023",
        tooltip: "足球经理2023 · Football Manager 2023",
      },
      {
        title: "迈阿密热线2：空号",
        tooltip: "迈阿密热线2：空号 · Hotline Miami 2: Wrong Number",
      },
      { title: "APE OUT", tooltip: "APE OUT" },
      { title: "不朽", tooltip: "不朽" },
    ]);
    cleanup();
  });

  it("syncs StickyNav jump labels with populated sections only and creates matching DOM section targets", () => {
    const stranger = createTestDoc(FULL_STRANGER_DOC, "/people/BloodzBoi/");
    mountPeople(stranger.doc);

    const strangerNavLinks = [
      ...stranger.doc.querySelectorAll<HTMLAnchorElement>(
        ".atv-stickynav-jumps a"
      ),
    ];
    expect(
      strangerNavLinks.map((a) => ({
        hasTarget: Boolean(
          a.dataset.sectionId &&
          stranger.doc.querySelector(`#${a.dataset.sectionId}`)
        ),
        label: a.textContent,
      }))
    ).toStrictEqual([
      { hasTarget: true, label: "共同喜好" },
      { hasTarget: true, label: "影视" },
      { hasTarget: true, label: "书籍" },
      { hasTarget: true, label: "音乐" },
      { hasTarget: true, label: "游戏" },
      { hasTarget: true, label: "豆列" },
      { hasTarget: true, label: "评论与日记" },
      { hasTarget: true, label: "广播" },
      { hasTarget: true, label: "社交与档案" },
    ]);
    expect(
      strangerNavLinks.slice(1, 5).map((link) => ({
        id: link.dataset.sectionId,
        heading: stranger.doc.querySelector(
          `section[id="${link.dataset.sectionId}"] h2`
        )?.textContent,
      }))
    ).toStrictEqual([
      { heading: "影视", id: "atv-people-movie" },
      { heading: "书籍", id: "atv-people-book" },
      { heading: "音乐", id: "atv-people-music" },
      { heading: "游戏", id: "atv-people-game" },
    ]);
    stranger.cleanup();

    const selfMinimal = createTestDoc(
      ZERO_COVER_SELF_DOC,
      "/people/184621143/"
    );
    mountPeople(selfMinimal.doc);

    const selfNavLinks = [
      ...selfMinimal.doc.querySelectorAll<HTMLAnchorElement>(
        ".atv-stickynav-jumps a"
      ),
    ];
    expect(selfNavLinks.map((a) => a.textContent)).toStrictEqual(["影视"]);
    expect(
      selfMinimal.doc.querySelectorAll(".atv-people-ledger-cell")
    ).toHaveLength(1);

    selfMinimal.cleanup();
  });
});
