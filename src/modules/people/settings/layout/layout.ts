import { resolvePeopleCk } from "@/modules/people/api/hero-actions";
import { gmGetResponse, gmPostResponse } from "@/shared/utils/request";

const MODULE_LABELS = new Map(
  Object.entries({
    apps: "移动应用",
    board: "留言板",
    book: "我读（读书）",
    doulist: "我的豆列",
    drama: "舞台剧",
    event: "同城活动",
    game: "我的游戏",
    group: "我常去的小组",
    minisite: "小站",
    movie: "我看（电影）",
    music: "我听（音乐）",
    note: "我的日记",
    online: "线上活动",
    photo: "我的相册",
    podcasts: "播客",
    review: "我的评论",
  })
);

const ORIGIN = "https://www.douban.com";
const RESTORE_URL = `${ORIGIN}/settings/page`;
const SIDES = ["left", "right"] as const;

type Side = (typeof SIDES)[number];
type LayoutModule = {
  id: string;
  label: string;
  token: string;
  empty: boolean;
  verticalOnly: boolean;
};
type Layout = Record<Side, LayoutModule[]>;
type DropTarget = { side: Side; anchor?: string; after?: boolean };

const parseColumn = (column: Element): LayoutModule[] =>
  [...column.children]
    .filter((item) => item.matches(".sort[id]"))
    .map((item) => {
      const heading = item.querySelector("h2");
      const headingLabel = heading?.textContent
        ?.trim()
        .split(/[·(（]/u, 1)[0]
        ?.trim();
      return {
        empty: !heading,
        id: item.id,
        label: MODULE_LABELS.get(item.id) ?? (headingLabel || item.id),
        token:
          item.id +
          (item.querySelector<HTMLInputElement>("#extra")?.value ?? ""),
        verticalOnly: item.classList.contains("vonly"),
      };
    });

const parseLayout = (doc: Document): Layout => {
  const leftColumn = doc.querySelector(".article");
  const rightColumn = doc.querySelector(".aside");
  if (
    !(
      leftColumn &&
      rightColumn &&
      doc.querySelector('script[src*="mine_dragdrop."]')
    )
  ) {
    throw new Error("未找到可编辑的豆瓣主页布局，请确认已登录");
  }
  const layout = {
    left: parseColumn(leftColumn),
    right: parseColumn(rightColumn),
  };
  const ids = [...layout.left, ...layout.right].map(({ id }) => id);
  const present = new Set(ids);
  if (
    present.size !== ids.length ||
    [...MODULE_LABELS.keys()].some((id) => !present.has(id))
  ) {
    throw new Error("豆瓣主页布局不完整");
  }
  return layout;
};

const serializeLayout = ({ left, right }: Layout): string =>
  `l:${left.map(({ token }) => token).join(",")};r:${right.map(({ token }) => token).join(",")}`;

const swapLayoutModules = (
  layout: Layout,
  side: Side,
  id: string,
  neighbor: string
): Layout => ({
  ...layout,
  [side]: layout[side].map((item) => {
    if (item.id === id) {
      return (
        layout[side].find((candidate) => candidate.id === neighbor) ?? item
      );
    }
    if (item.id === neighbor) {
      return layout[side].find((candidate) => candidate.id === id) ?? item;
    }
    return item;
  }),
});

const moveLayoutModule = (
  layout: Layout,
  from: Side,
  id: string,
  target: DropTarget
): Layout => {
  const item = layout[from].find((candidate) => candidate.id === id);
  const { side, anchor, after } = target;
  if (!item || id === anchor || (item.verticalOnly && from !== side)) {
    return layout;
  }

  const source = layout[from].filter((candidate) => candidate !== item);
  const destination = from === side ? source : [...layout[side]];
  const anchorIndex = anchor
    ? destination.findIndex((candidate) => candidate.id === anchor)
    : -1;
  destination.splice(
    anchorIndex < 0 ? destination.length : anchorIndex + Number(Boolean(after)),
    0,
    item
  );
  return { ...layout, [from]: source, [side]: destination };
};

const loadLayout = async (
  profileHref: string,
  signal?: AbortSignal
): Promise<Layout> => {
  const url = new URL(profileHref, ORIGIN);
  if (url.origin !== ORIGIN || !/^\/people\/[^/]+\/?$/u.test(url.pathname)) {
    throw new Error("无法识别豆瓣个人主页地址");
  }
  url.hash = "";
  url.search = "";
  const { responseText } = await gmGetResponse(
    url.href,
    url.href,
    signal ? { signal } : undefined
  );
  return parseLayout(
    new DOMParser().parseFromString(responseText, "text/html")
  );
};

const requireCk = (doc: Document): string => {
  const ck = resolvePeopleCk(
    doc.querySelector<HTMLInputElement>('input[name="ck"]')?.value
  );
  if (!ck) {
    throw new Error("请先登录豆瓣后再试");
  }
  return ck;
};

const saveLayout = async (
  doc: Document,
  profileHref: string,
  layout: Layout
): Promise<Layout> => {
  const encoded = serializeLayout(layout);
  await gmPostResponse(
    `${ORIGIN}/j/mine/page`,
    new URLSearchParams({ ck: requireCk(doc), layout: encoded }).toString(),
    new URL(profileHref, ORIGIN).href,
    { "X-Requested-With": "XMLHttpRequest" }
  );
  const confirmed = await loadLayout(profileHref);
  if (serializeLayout(confirmed) !== encoded) {
    throw new Error("豆瓣未确认保存后的布局顺序");
  }
  return confirmed;
};

const restoreLayout = async (
  doc: Document,
  profileHref: string
): Promise<Layout> => {
  const { finalUrl, responseText } = await gmPostResponse(
    RESTORE_URL,
    new URLSearchParams({
      ck: requireCk(doc),
      restore_submit: "恢复到初始布局设置",
    }).toString(),
    RESTORE_URL
  );
  const result = new URL(finalUrl);
  if (
    result.origin !== ORIGIN ||
    (result.pathname === "/settings/page"
      ? !new DOMParser()
          .parseFromString(responseText, "text/html")
          .querySelector('[name="restore_submit"]')
      : !/^\/people\/[^/]+\/?$/u.test(result.pathname))
  ) {
    throw new Error("豆瓣未确认恢复初始布局");
  }
  return loadLayout(profileHref);
};

export {
  type DropTarget,
  type Layout,
  type Side,
  loadLayout,
  moveLayoutModule,
  parseLayout,
  restoreLayout,
  saveLayout,
  serializeLayout,
  SIDES,
  swapLayoutModules,
};
