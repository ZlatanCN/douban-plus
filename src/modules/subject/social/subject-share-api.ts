import type {
  SubjectShareForm,
  SubjectShareTarget,
} from "@/modules/subject/extract/share";
import { MAX_SHARE_LENGTH } from "@/shared/components/common/share-composer";
import { getCk } from "@/shared/utils/request";

const SUBJECT_DOULIST_KIND = "1002";

type ShareChannel = "qq" | "qzone" | "weibo";

class SubjectShareLoginRequiredError extends Error {
  override readonly name = "SubjectShareLoginRequiredError";
}

const CHANNEL_ENDPOINTS: Record<
  ShareChannel,
  { base: string; descKey: string; picKey: string }
> = {
  qq: {
    base: "https://connect.qq.com/widget/shareqq/index.html",
    descKey: "desc",
    picKey: "pics",
  },
  qzone: {
    base: "https://sns.qzone.qq.com/cgi-bin/qzshare/cgi_qzshare_onekey",
    descKey: "summary",
    picKey: "pics",
  },
  weibo: {
    base: "https://service.weibo.com/share/share.php",
    descKey: "",
    picKey: "pic",
  },
};

const buildShareChannelUrl = (
  channel: ShareChannel,
  target: SubjectShareTarget
): string => {
  const spec = CHANNEL_ENDPOINTS[channel];
  const endpoint = new URL(spec.base);
  endpoint.searchParams.set("url", target.url);
  endpoint.searchParams.set("title", target.title);
  if (spec.descKey && target.desc) {
    endpoint.searchParams.set(spec.descKey, target.desc);
  }
  if (target.pic) {
    endpoint.searchParams.set(spec.picKey, target.pic);
  }
  return endpoint.href;
};

const isLoginRedirect = (responseUrl: string): boolean => {
  if (!responseUrl) {
    return false;
  }
  try {
    const url = new URL(responseUrl, "https://movie.douban.com");
    return (
      url.hostname === "accounts.douban.com" ||
      url.pathname.includes("/accounts/login")
    );
  } catch {
    return false;
  }
};

const submitSubjectRecommendation = async (
  doc: Document,
  form: SubjectShareForm,
  {
    shareToBroadcast,
    text,
  }: {
    shareToBroadcast: boolean;
    text: string;
  }
): Promise<void> => {
  const view = doc.defaultView;
  const ck = getCk() || form.ck;
  if (!ck) {
    throw new SubjectShareLoginRequiredError("请先登录豆瓣");
  }
  if (!view?.fetch) {
    throw new Error("无法访问豆瓣页面");
  }

  const body = new URLSearchParams({
    ck,
    desc: form.desc,
    redir: form.redir,
    "target-id": form.targetId,
    "target-type": form.targetType,
    text: text.trim().slice(0, MAX_SHARE_LENGTH),
    title: form.title,
  });
  if (shareToBroadcast) {
    body.set("share-shuo", "douban");
  }

  const response = await view.fetch(form.action || "/j/share", {
    body: body.toString(),
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      "X-Requested-With": "XMLHttpRequest",
    },
    method: "POST",
  });

  if (
    response.status === 401 ||
    response.status === 403 ||
    isLoginRedirect(response.url)
  ) {
    throw new SubjectShareLoginRequiredError("请先登录豆瓣");
  }
  if (!response.ok) {
    throw new Error("推荐失败，请重试");
  }

  const raw = await response.text().catch(() => "");
  if (!raw.trim().startsWith("{")) {
    return;
  }
  const errorMessage = readShareJsonError(raw);
  if (errorMessage) {
    throw new Error(errorMessage);
  }
};

type ShareJsonResult = {
  err?: string;
  msg?: string;
  ok?: boolean;
  r?: number;
};

const readShareJsonError = (raw: string): string | null => {
  try {
    const payload = JSON.parse(raw) as ShareJsonResult;
    if (
      (typeof payload.r === "number" && payload.r !== 0) ||
      payload.ok === false
    ) {
      return payload.err || payload.msg || "推荐失败，请重试";
    }
    return null;
  } catch {
    return null;
  }
};

export {
  buildShareChannelUrl,
  SUBJECT_DOULIST_KIND,
  SubjectShareLoginRequiredError,
  submitSubjectRecommendation,
};
export type { ShareChannel };
