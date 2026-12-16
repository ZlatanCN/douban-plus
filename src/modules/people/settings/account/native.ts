import { retryDoubanImage } from "@/shared/utils/douban-image-url";
import { gmGetResponse, gmPostResponse } from "@/shared/utils/request";

const accountOrigin = "https://accounts.douban.com";
const settingsUrl = `${accountOrigin}/passport/setting`;
const configPattern = /^\s*window\._CONFIG\s*=\s*(?<config>\{[\s\S]*\});\s*$/u;

const record = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value))
    : {};

const readJson = (body: string) => {
  try {
    return record(JSON.parse(body));
  } catch {
    throw new Error("豆瓣返回了无法识别的响应，请确认已登录后重试。");
  }
};

const checkAccountResponse = (finalUrl: string) => {
  const url = URL.parse(finalUrl);
  if (
    url?.origin !== accountOrigin ||
    url.pathname.startsWith("/passport/login")
  ) {
    throw new Error("登录状态已失效，请重新登录后重试。");
  }
};

const str = (value: unknown): string =>
  typeof value === "string" ? value : "";

type Place = {
  id: string;
  name: string;
};

type Profile = {
  avatar: string;
  birthday: string;
  birthdayScope: string;
  domain: string;
  hometown: Place;
  hometownScope: string;
  location: Place;
  nickname: string;
};

const parseAccount = (html: string) => {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const json = [...doc.scripts]
    .map((script) => configPattern.exec(script.textContent ?? "")?.[1])
    .find(Boolean);
  const config = json ? readJson(json) : {};
  const ck = str(config.ck);
  const nickname = str(config.nick);
  if (!(ck && nickname && typeof config.uid_is_numeric === "boolean")) {
    throw new Error("无法读取账号资料，请确认已登录豆瓣。");
  }
  const profile: Profile = {
    avatar: str(config.large_pic) || str(config.pic),
    birthday: str(config.birthday),
    birthdayScope: str(config.birthday_privacy),
    domain: config.uid_is_numeric ? "" : str(config.uid),
    hometown: { id: str(config.hometown_id), name: str(config.hometown_name) },
    hometownScope: str(config.hometown_privacy),
    location: { id: str(config.loc_id), name: str(config.loc_name) },
    nickname,
  };
  return {
    ck,
    email: str(config.email),
    hasPassword: config.has_password === true,
    phone: str(config.phone_masked),
    profile,
    wechat: {
      bound: config.is_bind_wechat === true,
      id: str(config.wechat_openid_type),
    },
    weibo: {
      bound: config.is_bind_sina === true,
      id: str(config.sina_openid_type),
    },
  };
};

type Account = ReturnType<typeof parseAccount>;

const loadAccount = async (signal?: AbortSignal) => {
  const response = await gmGetResponse(
    settingsUrl,
    settingsUrl,
    signal ? { signal } : undefined
  );
  checkAccountResponse(response.finalUrl);
  return parseAccount(response.responseText);
};

class AccountChallengeError extends Error {
  readonly appId: string;
  readonly nativeUrl: string;
  readonly script: string;

  constructor(payload: Record<string, unknown>, nativeUrl: string) {
    super("请完成豆瓣安全验证后继续。");
    this.name = "AccountChallengeError";
    this.appId = str(payload.tc_app_id) || String(payload.tc_app_id ?? "");
    this.nativeUrl = nativeUrl;
    this.script = str(payload.touch_cap_url);
  }
}

const parseAccountResult = (body: string, referer: string) => {
  const data = readJson(body);
  if (data.message === "captcha_required" || data.msg === "captcha_required") {
    throw new AccountChallengeError(record(data.payload), referer);
  }
  if (data.status !== "success") {
    throw new Error(
      str(data.description) ||
        str(data.localized_message) ||
        "豆瓣未确认操作成功。"
    );
  }
  return record(data.payload);
};

const accountPost = async (
  path: string,
  ck: string,
  fields: Record<string, string> | FormData,
  referer = settingsUrl
) => {
  const body =
    fields instanceof FormData ? fields : new URLSearchParams(fields);
  body.set("ck", ck);
  const response = await gmPostResponse(
    `${accountOrigin}/j/mobile/${path}`,
    body instanceof FormData ? body : body.toString(),
    referer,
    undefined,
    { acceptErrorStatus: true }
  );
  checkAccountResponse(response.finalUrl);
  return parseAccountResult(response.responseText, referer);
};

const profileFields = (saved: Profile, draft: Profile) => ({
  birthday: draft.birthday,
  birthday_privacy: draft.birthdayScope,
  ...(draft.hometown.id ? { hometown: draft.hometown.id } : {}),
  hometown_privacy: draft.hometownScope,
  ...(draft.location.id ? { loc_id: draft.location.id } : {}),
  pf_name: draft.nickname.trim(),
  ...(saved.domain ? {} : { pf_uid: draft.domain }),
});

const uploadAvatar = async (
  ck: string,
  file: File,
  proof?: Record<string, string>
) => {
  const form = new FormData();
  form.append("avatar", file);
  for (const [key, value] of Object.entries(proof ?? {})) {
    form.append(key, value);
  }
  const payload = await accountPost("user/upload_avatar", ck, form);
  const image = new URL(str(payload.image));
  if (
    image.protocol !== "https:" ||
    image.username ||
    image.password ||
    image.port ||
    !/\.(?:doubanio|douban)\.com$/u.test(image.hostname)
  ) {
    throw new Error("豆瓣未返回可用的头像预览。");
  }
  return image.href;
};

const saveAvatar = async (
  ck: string,
  imageUrl: string,
  doc: Document,
  proof?: Record<string, string>
) => {
  const image = doc.createElement("img");
  image.src = imageUrl;
  try {
    await image.decode();
  } catch (error) {
    if (!retryDoubanImage(image)) {
      throw error;
    }
    await image.decode();
  }
  const width = image.naturalWidth;
  const height = image.naturalHeight;
  const size = Math.min(width, height);
  const x = Math.floor((width - size) / 2);
  const y = Math.floor((height - size) / 2);
  await accountPost("user/update_avatar", ck, {
    imgpos: `${x}_${y}_${size}`,
    ...proof,
  });
};

type Region = {
  habitable: boolean;
  children: Region[];
} & Place;

const parseRegions = (value: unknown): Region[] => {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.flatMap((item: unknown) => {
    const entry = record(item);
    const id = str(entry.id);
    const name = str(entry.name);
    return id && name
      ? [
          {
            children: parseRegions(entry.children),
            habitable: Boolean(entry.habitable),
            id,
            name,
          },
        ]
      : [];
  });
};

const loadRegions = async (id: string, signal: AbortSignal) => {
  const response = await gmGetResponse(
    `${accountOrigin}/j/location/${encodeURIComponent(id)}/`,
    settingsUrl,
    { signal, timeoutMs: 8000 }
  );
  checkAccountResponse(response.finalUrl);
  const data = readJson(response.responseText);
  if (!Array.isArray(data.locations)) {
    throw new TypeError("无法加载地区，请重试。");
  }
  const locations = parseRegions(data.locations);
  const [first] = locations;
  // World and country lookups can wrap their options in the requested node.
  return locations.length === 1 &&
    first?.id === (id === "world" ? "100000" : id)
    ? first.children
    : locations;
};

export {
  AccountChallengeError,
  accountOrigin,
  accountPost,
  loadAccount,
  loadRegions,
  parseAccount,
  profileFields,
  saveAvatar,
  settingsUrl,
  uploadAvatar,
};
export type { Account, Place, Profile, Region };
