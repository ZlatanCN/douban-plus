import type { PeopleMediaItem } from "../domain";
import { parseCommonItemsHtml } from "../extract/shelves";

const COMMON_PAGE_SIZE = 5;

type CommonInterestApiPayload = {
  err?: unknown;
  more_html?: unknown;
  total?: unknown;
};

type FetchCommonInterestsParams = {
  baseHref?: string;
  catId: string;
  signal?: AbortSignal;
  start: number;
  uid: string;
};

type FetchCommonInterestsResult = {
  items: PeopleMediaItem[];
  total: number | null;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const parsePositiveTotal = (value: unknown): number | null => {
  let parsed: number;
  if (typeof value === "number") {
    parsed = value;
  } else if (typeof value === "string") {
    const trimmed = value.trim();
    if (!/^\d+$/u.test(trimmed)) {
      return null;
    }
    parsed = Number(trimmed);
  } else {
    return null;
  }
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
};

const buildCommonInterestUrl = (
  uid: string,
  catId: string,
  start: number
): string =>
  `/j/people/${encodeURIComponent(uid)}/common_interest?start=${start}&pp=${encodeURIComponent(uid)}&cat_id=${encodeURIComponent(catId)}`;

const fetchCommonInterestsPage = async ({
  baseHref,
  catId,
  signal,
  start,
  uid,
}: FetchCommonInterestsParams): Promise<FetchCommonInterestsResult> => {
  if (!uid) {
    throw new Error("缺少共同喜好用户标识");
  }

  const url = buildCommonInterestUrl(uid, catId, start);
  const response = await fetch(url, {
    credentials: "include",
    headers: {
      Accept: "application/json, text/javascript, */*; q=0.01",
    },
    ...(signal ? { signal } : {}),
  });

  if (!response.ok) {
    throw new Error(`共同喜好请求失败（${response.status}）`);
  }

  const payload: unknown = await response.json();
  if (!isRecord(payload)) {
    throw new TypeError("共同喜好返回格式无效");
  }

  const data = payload as CommonInterestApiPayload;
  if (data.err !== "ok") {
    throw new Error("共同喜好加载失败，请重试");
  }

  const moreHtml = typeof data.more_html === "string" ? data.more_html : "";
  const items = parseCommonItemsHtml(moreHtml, baseHref);
  const total = parsePositiveTotal(data.total);

  return { items, total };
};

export { COMMON_PAGE_SIZE, fetchCommonInterestsPage };
export type { FetchCommonInterestsResult };
