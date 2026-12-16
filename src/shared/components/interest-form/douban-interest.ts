import { normalizeInterestTags } from "@/shared/components/interest-form/normalize-tags";
import {
  getCk,
  gmGet,
  gmGetResponse,
  gmPost,
  GmResponseUnavailableError,
} from "@/shared/utils/request";

import { extractInterestState } from "./extract-douban-interest";
import type {
  InterestActionResult,
  InterestFormSnapshot,
  InterestMarkingActions,
  InterestState,
  InterestWriteOptions,
} from "./types";

const API_INTEREST = "https://movie.douban.com/j/subject";
const API_REMOVE = "https://movie.douban.com/subject";

const unconfirmedSave: InterestActionResult = {
  error: "无法确认豆瓣是否已保存标记。请刷新页面核对。",
  ok: false,
  unconfirmed: true,
};
const unconfirmedRemoval: InterestActionResult = {
  error: "无法确认豆瓣是否已取消标记。请刷新页面核对。",
  ok: false,
  unconfirmed: true,
};

type InterestResponse = {
  html?: unknown;
  interest_status?: unknown;
  my_tags?: unknown;
  popular_tags?: unknown;
  tags?: unknown;
};

const isInterestStatus = (
  value: unknown
): value is Exclude<InterestFormSnapshot["status"], "none"> =>
  value === "wish" || value === "do" || value === "collect";

const snapshotStatus = (value: unknown): InterestFormSnapshot["status"] => {
  if (value === "" || value === null) {
    return "none";
  }
  if (isInterestStatus(value)) {
    return value;
  }
  throw new Error("返回的作品标记状态无效");
};

const formSettingsFromHtml = (
  html: unknown
): Pick<InterestFormSnapshot, "isPrivate" | "rating" | "shareToBroadcast"> => {
  if (typeof html !== "string") {
    return { isPrivate: false, rating: 0, shareToBroadcast: false };
  }
  const doc = new DOMParser().parseFromString(html, "text/html");
  const value = Number(
    doc.querySelector<HTMLInputElement>("#n_rating, input[name='rating']")
      ?.value
  );
  return {
    isPrivate: !!doc.querySelector<HTMLInputElement>("#inp-private")?.checked,
    rating: Number.isInteger(value) && value >= 0 && value <= 5 ? value : 0,
    shareToBroadcast:
      !!doc.querySelector<HTMLInputElement>("#share-shuo")?.checked,
  };
};

const fetchInterestSnapshot = async (
  subjectId: string
): Promise<InterestFormSnapshot> => {
  if (!getCk()) {
    throw new Error("未登录");
  }

  try {
    const url = `${API_INTEREST}/${subjectId}/interest`;
    const { finalUrl, responseText } = await gmGetResponse(
      url,
      `${API_REMOVE}/${subjectId}/`
    );
    if (finalUrl !== url) {
      throw new Error("作品标记地址已变更");
    }
    const response = JSON.parse(responseText) as InterestResponse;
    return {
      ...formSettingsFromHtml(response.html),
      myTags: normalizeInterestTags(
        Array.isArray(response.my_tags) ? response.my_tags : []
      ),
      popularTags: normalizeInterestTags(
        Array.isArray(response.popular_tags) ? response.popular_tags : []
      ),
      status: snapshotStatus(response.interest_status),
      tags: normalizeInterestTags(
        Array.isArray(response.tags) ? response.tags : []
      ),
    };
  } catch (error) {
    console.warn("[ATV-Douban] fetchInterestSnapshot error:", error);
    throw new Error("无法读取完整标记", { cause: error });
  }
};

const readInterestState = async (subjectId: string): Promise<InterestState> => {
  const ck = getCk();
  if (!ck) {
    throw new Error("未登录");
  }

  const subjectUrl = `https://movie.douban.com/subject/${subjectId}/`;
  try {
    const html = await gmGet(subjectUrl, subjectUrl);
    const doc = new DOMParser().parseFromString(html, "text/html");
    return extractInterestState(doc, ck);
  } catch (error) {
    console.warn("[ATV-Douban] readInterestState error:", error);
    throw new Error("无法同步当前作品标记", { cause: error });
  }
};

const parseInterestWriteResult = (text: string): InterestActionResult => {
  const data = JSON.parse(text) as { msg?: unknown; r?: unknown } | null;
  if (data?.r === 0) {
    return { ok: true };
  }
  if (typeof data?.r !== "number") {
    return unconfirmedSave;
  }
  return {
    error: typeof data.msg === "string" && data.msg ? data.msg : "操作失败",
    ok: false,
  };
};

const postInterest = async (
  subjectId: string,
  interest: "wish" | "do" | "collect",
  options?: Partial<InterestWriteOptions>
): Promise<InterestActionResult> => {
  const ck = getCk();
  if (!ck) {
    return { error: "未登录", ok: false };
  }

  const params = new URLSearchParams({
    ck,
    comment: options?.comment ?? "",
    foldcollect: "F",
    interest,
    rating: typeof options?.rating === "number" ? String(options.rating) : "",
    tags: options?.tags?.join(" ") ?? "",
    ...(options?.isPrivate ? { private: "on" } : {}),
    ...(options?.shareToBroadcast && !options.isPrivate
      ? { "share-shuo": "douban" }
      : {}),
  });

  try {
    const text = await gmPost(
      `${API_INTEREST}/${subjectId}/interest`,
      params.toString(),
      `https://movie.douban.com/subject/${subjectId}/`
    );
    return parseInterestWriteResult(text);
  } catch (error) {
    console.warn("[ATV-Douban] postInterest error:", error);
    if (
      error instanceof GmResponseUnavailableError ||
      error instanceof SyntaxError
    ) {
      return unconfirmedSave;
    }
    return { error: String(error), ok: false };
  }
};

const removeInterest = async (
  subjectId: string,
  currentStatus: InterestState["status"]
): Promise<InterestActionResult> => {
  if (currentStatus === "none") {
    return { ok: true };
  }

  const ck = getCk();
  if (!ck) {
    return { error: "未登录", ok: false };
  }

  const params = new URLSearchParams({ ck });

  try {
    await gmPost(
      `${API_REMOVE}/${subjectId}/remove`,
      params.toString(),
      `https://movie.douban.com/subject/${subjectId}/`
    );
  } catch (error) {
    console.warn("[ATV-Douban] removeInterest error:", error);
    if (!(error instanceof GmResponseUnavailableError)) {
      return { error: String(error), ok: false };
    }
  }

  // The remove endpoint returns HTML. Read the current mark once to confirm removal.
  try {
    const snapshot = await fetchInterestSnapshot(subjectId);
    return snapshot.status === "none" ? { ok: true } : unconfirmedRemoval;
  } catch {
    return unconfirmedRemoval;
  }
};

const doubanInterestActions: InterestMarkingActions = {
  fetch: fetchInterestSnapshot,
  post: postInterest,
  read: readInterestState,
  remove: removeInterest,
};

export {
  doubanInterestActions,
  fetchInterestSnapshot,
  postInterest,
  readInterestState,
  removeInterest,
};
