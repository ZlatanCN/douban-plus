import { isRecord } from "@/shared/utils/dom";
import { isDoubanImageUrl } from "@/shared/utils/douban-image-url";
import { gmGetResponse, gmPostResponse } from "@/shared/utils/request";

import { GROUP_ORIGIN } from "./navigation";

const REXXAR = "https://m.douban.com/rexxar/api/v2";
const CREATE_URL = `${REXXAR}/doulist/create`;
const REFERER = `${GROUP_ORIGIN}/`;
const ID = /^[1-9]\d*$/u;

type Target = { ck: string; userId: string; id: string };

const validId = (id: unknown) =>
  typeof id === "string"
    ? ID.test(id)
    : typeof id === "number" && Number.isSafeInteger(id) && id > 0;

const readResult = (
  response: Awaited<ReturnType<typeof gmGetResponse>>,
  url: string
) => {
  if (response.status !== 200 || response.finalUrl !== url) {
    throw new Error("无法验证豆瓣文集响应");
  }
  const data: unknown = JSON.parse(response.responseText);
  if (
    !isRecord(data) ||
    (data.code && data.code !== "0") ||
    (data.r !== undefined && data.r !== 0) ||
    data.error ||
    data.err
  ) {
    throw new Error("豆瓣文集请求失败");
  }
  return data;
};

const createDiscussionAnthology = async (
  { ck, title, cover }: { ck: string; title: string; cover: File },
  signal?: AbortSignal
): Promise<{ id: string; title: string; cover_url?: string }> => {
  signal?.throwIfAborted();
  if (!ck.trim() || !title.trim()) {
    throw new Error("请先登录并填写文集名称");
  }
  const fields = {
    title: title.trim(),
    desc: "",
    is_private: "false",
    type: "anthology",
  };
  if (!cover.size || title.trim().length > 20) {
    throw new Error("请添加封面，文集名称不能超过 20 字");
  }
  const body = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    body.append(key, value);
  }
  body.append("header_bg_image", cover);
  const response = await gmPostResponse(
    CREATE_URL,
    body,
    REFERER,
    { "X-CSRF-TOKEN": ck },
    signal ? { signal } : {}
  );
  const {
    id,
    title: name,
    cover_url: image,
    doulist_type: type,
  } = readResult(response, CREATE_URL);
  if (
    !validId(id) ||
    typeof name !== "string" ||
    !name.trim() ||
    (type !== undefined && type !== "anthology")
  ) {
    throw new Error("无法确认文集创建成功");
  }
  return {
    id: String(id),
    title: name,
    ...(isDoubanImageUrl(image) ? { cover_url: image } : {}),
  };
};

const pageIds = (items: unknown[], seen: Set<string>, userId: string) => {
  for (const item of items) {
    if (
      !isRecord(item) ||
      !validId(item.id) ||
      item.doulist_type !== "anthology" ||
      !isRecord(item.owner) ||
      String(item.owner.id) !== userId ||
      typeof item.title !== "string" ||
      seen.has(String(item.id))
    ) {
      throw new Error("无法验证文集条目");
    }
    seen.add(String(item.id));
  }
};

// A redirect to another user's valid page cannot establish ownership or absence.
const containsAnthology = async (
  { ck, userId, id }: Target,
  signal?: AbortSignal
) => {
  let start = 0;
  let total: number | undefined;
  const seen = new Set<string>();
  do {
    signal?.throwIfAborted();
    const query = new URLSearchParams({
      ck,
      count: "20",
      start: String(start),
    });
    const url = `${REXXAR}/user/${userId}/anthologies?${query}`;
    const page = readResult(
      // Each verified page determines the next offset.
      // oxlint-disable-next-line no-await-in-loop
      await gmGetResponse(url, REFERER, signal ? { signal } : {}),
      url
    );
    const { count, doulists, total: pageTotal } = page;
    if (
      page.start !== start ||
      typeof count !== "number" ||
      !Number.isSafeInteger(count) ||
      count <= 0 ||
      typeof pageTotal !== "number" ||
      !Number.isSafeInteger(pageTotal) ||
      pageTotal < 0 ||
      (total !== undefined && total !== pageTotal) ||
      !Array.isArray(doulists) ||
      doulists.length !== Math.min(count, pageTotal - start)
    ) {
      throw new Error("无法验证文集列表");
    }
    total = pageTotal;
    pageIds(doulists, seen, userId);
    if (seen.has(id)) {
      return true;
    }
    start += count;
  } while (start < total);
  return false;
};

const deleteDiscussionAnthology = async (
  target: Target,
  signal?: AbortSignal
): Promise<void> => {
  signal?.throwIfAborted();
  const { ck, userId, id } = target;
  if (
    !ck.trim() ||
    !ID.test(userId) ||
    !ID.test(id) ||
    !(await containsAnthology(target, signal))
  ) {
    throw new Error("无法确认文集归属");
  }
  signal?.throwIfAborted();
  // The mobile doulist detail page submits this form for owner deletion.
  const url = `${REXXAR}/doulist/${id}/delete`;
  const response = await gmPostResponse(
    url,
    new URLSearchParams({ ck, for_mobile: "1" }).toString(),
    REFERER,
    undefined,
    signal ? { signal } : {}
  );
  readResult(response, url);
  if (await containsAnthology(target, signal)) {
    throw new Error("无法确认文集删除成功");
  }
};

export { createDiscussionAnthology, deleteDiscussionAnthology };
