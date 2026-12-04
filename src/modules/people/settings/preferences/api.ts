import { getCk } from "@/shared/utils/request";

const PATHS = {
  broadcast: "/settings/",
  mail: "/doumail/settings",
  notifications: "/settings/notification",
  privacy: "/settings/privacy",
};

type PreferenceTab = keyof typeof PATHS;
type PreferenceValues = Record<string, string>;

type NativeField = readonly [
  name: string,
  type: "select" | "checkbox" | "radio",
  values: readonly string[],
];

const VISIBILITY: string[] = ["2", "1", "0"];
const SYNC: string[] = ["Y", "N"];
const DURATIONS: string[] = ["3", "7", "14"];
const MAILBOX_SCOPES = [
  "all",
  "following_or_follower",
  "following",
  "close",
] as const;

const PRIVACY_TIMELINE = "display_only_180days_timeline";

const FIELDS = {
  broadcast: [
    ["mb_contact", "select", VISIBILITY],
    ["mb_groupjoin", "select", VISIBILITY],
    ["mb_online", "select", VISIBILITY],
    ["mb_artist", "select", VISIBILITY],
    ["mb_vote_app", "select", VISIBILITY],
    ["mb_photo", "select", SYNC],
    ["mb_doulist", "select", SYNC],
  ],
  mail: [],
  notifications: [
    ["dm", "radio", ["dm_forward", "dm_noforward"]],
    ["request", "radio", ["request_forward", "request_noforward"]],
    [
      "notification",
      "radio",
      ["notification_forward", "notification_noforward"],
    ],
    [
      "recv_weekly_rec",
      "radio",
      ["sns:notification:recv_weekly_rec", "recv_weekly_rec_noforward"],
    ],
    ["market", "radio", ["market_forward", "market_no_forward"]],
  ],
  privacy: [
    ["doulist_private", "checkbox", ["on"]],
    [PRIVACY_TIMELINE, "checkbox", ["on"]],
    ["enable_personalized_recommendation", "checkbox", ["on"]],
    ["safeguard_on", "checkbox", ["on"]],
    ["safeguard_days", "select", DURATIONS],
  ],
} as const satisfies Record<PreferenceTab, readonly NativeField[]>;

const SUBMIT_NAMES = {
  broadcast: "mb_submit",
  notifications: "email_submit",
  privacy: "submit",
};

type NativePreferences = {
  parameters: URLSearchParams;
  values: PreferenceValues;
};

const invalidForm = () => new Error("无法读取豆瓣设置表单");

const readField = (
  form: HTMLFormElement,
  [name, type, choices]: NativeField
): string => {
  if (type === "select") {
    const field = form.querySelector<HTMLSelectElement>(
      `select[name="${name}"]`
    );
    if (
      field &&
      !field.disabled &&
      choices.includes(field.value) &&
      choices.every((choice) =>
        [...field.options].some(
          (option) => option.value === choice && !option.disabled
        )
      )
    ) {
      return field.value;
    }
  } else {
    const fields = [
      ...form.querySelectorAll<HTMLInputElement>(
        `input[type="${type}"][name="${name}"]`
      ),
    ].filter((field) => !field.disabled);
    const [first] = fields;
    if (
      type === "checkbox" &&
      fields.length === 1 &&
      first?.value === choices[0] &&
      first
    ) {
      return first.checked ? first.value : "off";
    }
    const selected = fields.find((field) => field.checked);
    if (
      type === "radio" &&
      selected &&
      choices.includes(selected.value) &&
      choices.every((choice) => fields.some((field) => field.value === choice))
    ) {
      return selected.value;
    }
  }
  throw invalidForm();
};

const parseMail = (page: Document): NativePreferences => {
  const form = page.querySelector<HTMLFormElement>("form#settings-form");
  const mailbox = form?.querySelector<HTMLInputElement>(
    'input[type="hidden"][name="unfollowing_mailbox"]'
  );
  // Douban marks the current scope on the wrapper and leaves the radio unchecked.
  const scope = form?.querySelector<HTMLInputElement>(
    '.radio.active[data-source="mailbox_scope"] input[type="radio"][name="mailbox_scope"]'
  );
  if (
    !mailbox ||
    !["on", "off"].includes(mailbox.value) ||
    !scope ||
    !MAILBOX_SCOPES.some((value) => value === scope.value)
  ) {
    throw invalidForm();
  }
  return {
    parameters: new URLSearchParams(),
    values: { mailbox_scope: scope.value, unfollowing_mailbox: mailbox.value },
  };
};

const parsePreferences = (
  html: string,
  tab: PreferenceTab
): NativePreferences => {
  const page = new DOMParser().parseFromString(html, "text/html");
  if (tab === "mail") {
    return parseMail(page);
  }
  const name = SUBMIT_NAMES[tab];
  const form = page.querySelector<HTMLInputElement>(
    `form[method="post"] input[type="submit"][name="${name}"]`
  )?.form;
  const submit = form?.querySelector<HTMLInputElement>(
    `input[type="submit"][name="${name}"]`
  );
  const ck = form?.querySelector<HTMLInputElement>(
    'input[type="hidden"][name="ck"]'
  );
  if (!form || !submit || !ck?.value) {
    throw invalidForm();
  }
  const parameters = new URLSearchParams();
  for (const field of form.querySelectorAll<HTMLInputElement>(
    'input[type="hidden"][name]'
  )) {
    if (!field.disabled) {
      parameters.append(field.name, field.value);
    }
  }
  parameters.set(name, submit.value);
  const values = Object.fromEntries(
    FIELDS[tab].map((field) => [field[0], readField(form, field)])
  );
  return { parameters, values };
};

const serializePreferences = (
  tab: PreferenceTab,
  native: NativePreferences,
  values: PreferenceValues
): URLSearchParams => {
  const body = new URLSearchParams(native.parameters);
  const readValue = (name: string): string => {
    const value = values[name];
    if (value === undefined) {
      throw invalidForm();
    }
    return value;
  };
  if (tab === "mail") {
    const ck = getCk();
    if (!ck) {
      throw new Error("登录状态已失效，请重新登录豆瓣");
    }
    body.set("ck", ck.replaceAll(/^"|"$/gu, ""));
    body.set("unfollowing_mailbox", readValue("unfollowing_mailbox"));
    body.set("mailbox_scope", readValue("mailbox_scope"));
    return body;
  }
  for (const [name, type] of FIELDS[tab]) {
    const value = readValue(name);
    if (type !== "checkbox" || value !== "off") {
      body.set(name, value);
    }
  }
  return body;
};

const sameValues = (left: PreferenceValues, right: PreferenceValues): boolean =>
  Object.keys(left).every((key) => left[key] === right[key]);

const readPreferences = async (
  tab: PreferenceTab,
  signal?: AbortSignal
): Promise<NativePreferences> => {
  const response = await fetch(PATHS[tab], {
    cache: "no-store",
    credentials: "include",
    signal: signal ?? null,
  });
  if (!response.ok) {
    throw new Error("豆瓣设置加载失败");
  }
  return parsePreferences(await response.text(), tab);
};

// A modal may be reopened while an earlier save is still on the wire.
const pendingWrites = new Map<PreferenceTab, Promise<NativePreferences>>();

const loadPreferences = async (
  tab: PreferenceTab,
  signal: AbortSignal
): Promise<NativePreferences> => {
  await pendingWrites.get(tab)?.catch(() => null);
  signal.throwIfAborted();
  return readPreferences(tab, signal);
};

const submitPreferences = async (
  tab: PreferenceTab,
  native: NativePreferences,
  values: PreferenceValues
): Promise<NativePreferences> => {
  const response = await fetch(PATHS[tab], {
    body: serializePreferences(tab, native, values),
    credentials: "include",
    ...(tab === "mail" && {
      headers: { "X-Requested-With": "XMLHttpRequest" },
    }),
    method: "POST",
  });
  if (!response.ok) {
    throw new Error("豆瓣设置保存失败");
  }
  if (tab !== "mail") {
    try {
      return parsePreferences(await response.text(), tab);
    } catch {
      // Some native saves return a confirmation page instead of the form.
    }
  }
  return readPreferences(tab);
};

const savePreferences = async (
  tab: PreferenceTab,
  native: NativePreferences,
  values: PreferenceValues
): Promise<NativePreferences> => {
  if (pendingWrites.has(tab)) {
    throw new Error("豆瓣设置正在保存");
  }
  const pending = submitPreferences(tab, native, values);
  pendingWrites.set(tab, pending);
  try {
    return await pending;
  } finally {
    pendingWrites.delete(tab);
  }
};

export {
  DURATIONS,
  FIELDS,
  loadPreferences,
  MAILBOX_SCOPES,
  PRIVACY_TIMELINE,
  sameValues,
  savePreferences,
};
export type { NativePreferences, PreferenceTab, PreferenceValues };
