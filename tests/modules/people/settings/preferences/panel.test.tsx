import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { PreferenceTab } from "@/modules/people/settings/preferences/api";
import { PreferencesPanel } from "@/modules/people/settings/preferences/panel";

import { mockCookie } from "../../../../helpers/doc";

const root = document.createElement("div");
const timeline = ["display", "only", "180days", "timeline"].join("_");

const select = (name: string, choices: string[], selected: string) =>
  `<select name="${name}">${choices.map((value) => `<option value="${value}" ${value === selected ? "selected" : ""}>${value}</option>`).join("")}</select>`;
const checkbox = (name: string, checked: boolean) =>
  `<input type="checkbox" name="${name}" ${checked ? "checked" : ""}>`;
const form = (submit: string, label: string, content: string) =>
  `<form method="post"><input type="hidden" name="ck" value="native-token">${content}<input type="submit" name="${submit}" value="${label}"></form>`;

const broadcast = (contact = "2", photo = "Y") =>
  form(
    "mb_submit",
    "更新我的广播隐私设置",
    [
      select("mb_contact", ["2", "1", "0"], contact),
      ...["mb_groupjoin", "mb_online", "mb_artist", "mb_vote_app"].map((name) =>
        select(name, ["2", "1", "0"], "1")
      ),
      select("mb_photo", ["Y", "N"], photo),
      select("mb_doulist", ["Y", "N"], "N"),
      '<input type="submit" name="mb_cancel" value="取消">',
    ].join("")
  );

const privacy = ({ days = "3", doulist = true, safeguard = false } = {}) =>
  form(
    "submit",
    "更新隐私设置",
    [
      checkbox("doulist_private", doulist),
      checkbox(timeline, true),
      checkbox("enable_personalized_recommendation", false),
      checkbox("safeguard_on", safeguard),
      select("safeguard_days", ["3", "7", "14"], days),
    ].join("")
  );

const mail = (scope = "following_or_follower", mailbox = "on") =>
  `<form id="settings-form"><input type="hidden" name="unfollowing_mailbox" value="${mailbox}">${["all", "following_or_follower", "following", "close"].map((value) => `<div class="radio${value === scope ? " active" : ""}" data-source="mailbox_scope"><input type="radio" name="mailbox_scope" value="${value}"></div>`).join("")}</form>`;

const notificationFields = [
  ["dm", "dm_forward", "dm_noforward"],
  ["request", "request_forward", "request_noforward"],
  ["notification", "notification_forward", "notification_noforward"],
  [
    "recv_weekly_rec",
    "sns:notification:recv_weekly_rec",
    "recv_weekly_rec_noforward",
  ],
  ["market", "market_forward", "market_no_forward"],
];
const notifications = (enabled: number) =>
  form(
    "email_submit",
    "更新邮件提醒设置",
    notificationFields
      .map(([name, on, off], index) =>
        [on, off]
          .map(
            (value) =>
              `<input type="radio" name="${name}" value="${value}" ${value === (index < enabled ? on : off) ? "checked" : ""}>`
          )
          .join("")
      )
      .join("")
  );

const mount = async (tab: PreferenceTab) => {
  const onProfileChanged = vi.fn<() => void>();
  const report = vi.fn<(message: string, error?: boolean) => void>();
  document.body.append(root);
  await act(() => {
    render(
      <PreferencesPanel
        doc={document}
        onProfileChanged={onProfileChanged}
        profileHref="https://www.douban.com/people/owner/"
        report={report}
        tab={tab}
      />,
      root
    );
  });
  await waitForLoad();
  return { onProfileChanged, report };
};

const button = (label: string): HTMLButtonElement => {
  const result = [...root.querySelectorAll("button")].find(
    (element) =>
      (element.getAttribute("aria-label") ?? element.textContent) === label
  );
  if (!result) {
    throw new Error(`Missing button ${label}`);
  }
  return result;
};

const radio = (group: string, label: string): HTMLInputElement => {
  const result = root.querySelector<HTMLInputElement>(
    `[role="radiogroup"][aria-label="${group}"] input[aria-label="${label}"]`
  );
  if (!result) {
    throw new Error(`Missing radio ${group} / ${label}`);
  }
  return result;
};

const click = (control: HTMLElement) => act(() => control.click());
const waitForLoad = () =>
  vi.waitUntil(() => root.querySelector("fieldset, [role=alert]"));
const save = async () => {
  click(button("保存更改"));
  await vi.waitUntil(() => !root.querySelector("fieldset")?.disabled);
};

const payload = (init: RequestInit | undefined) => {
  expect(init).toStrictEqual(
    expect.objectContaining({ credentials: "include", method: "POST" })
  );
  expect(init?.body).toBeInstanceOf(URLSearchParams);
  return Object.fromEntries(new URLSearchParams(String(init?.body)));
};

describe(PreferencesPanel, () => {
  afterEach(() => {
    act(() => render(null, root));
    root.remove();
    vi.restoreAllMocks();
  });

  it("stages and undoes broadcast edits without sending a write", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(broadcast()));
    await mount("broadcast");
    const group = "添加一个关注的人";
    expect(radio(group, "所有人可见").checked).toBeTruthy();
    click(radio(group, "仅朋友可见"));
    click(button("上传一张照片"));
    expect(root.textContent).toContain("已修改 2 项，尚未保存");
    expect(fetchMock).toHaveBeenCalledOnce();
    click(button("撤销"));
    expect(button("保存更改").disabled).toBeTruthy();
    expect(radio(group, "所有人可见").checked).toBeTruthy();
  });

  it("saves broadcast settings with the native submitter", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(broadcast()))
      .mockResolvedValueOnce(new Response(broadcast("1", "N")));
    const { report } = await mount("broadcast");
    const group = "添加一个关注的人";
    click(radio(group, "仅朋友可见"));
    click(button("上传一张照片"));
    await save();
    const [url, init] = fetchMock.mock.calls[1] ?? [];
    expect(url).toBe("/settings/");
    expect(payload(init)).toStrictEqual({
      ck: "native-token",
      mb_artist: "1",
      mb_contact: "1",
      mb_doulist: "N",
      mb_groupjoin: "1",
      mb_online: "1",
      mb_photo: "N",
      mb_submit: "更新我的广播隐私设置",
      mb_vote_app: "1",
    });
    expect(button("保存更改").disabled).toBeTruthy();
    expect(report).toHaveBeenCalledWith("已保存广播设置");
  });

  it("sends only checked privacy fields, enables protection duration, and refreshes profile after confirmation", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(privacy()))
      .mockResolvedValueOnce(
        new Response(privacy({ days: "7", doulist: false, safeguard: true }))
      );
    const { onProfileChanged } = await mount("privacy");
    const duration = radio("防护持续时间", "7 天");
    expect(duration.disabled).toBeTruthy();
    click(button("隐藏我关注的豆列"));
    click(button("开启应急防护模式"));
    expect(duration.disabled).toBeFalsy();
    click(duration);
    await save();
    const [url, init] = fetchMock.mock.calls[1] ?? [];
    expect(url).toBe("/settings/privacy");
    expect(payload(init)).toStrictEqual({
      ck: "native-token",
      [timeline]: "on",
      safeguard_days: "7",
      safeguard_on: "on",
      submit: "更新隐私设置",
    });
    expect(onProfileChanged).toHaveBeenCalledOnce();
  });

  it("refreshes the profile when a privacy save finishes after closing", async () => {
    const response = Promise.withResolvers<Response>();
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(privacy()))
      .mockReturnValueOnce(response.promise);
    const { onProfileChanged, report } = await mount("privacy");
    click(button("隐藏我关注的豆列"));
    click(button("保存更改"));
    act(() => render(null, root));
    response.resolve(new Response(privacy({ doulist: false })));
    await vi.waitUntil(() => onProfileChanged.mock.calls.length > 0);
    expect(onProfileChanged).toHaveBeenCalledOnce();
    expect(report).not.toHaveBeenCalled();
  });

  it("reads the active native mail card and refreshes persisted values after the AJAX save", async () => {
    const restore = mockCookie(document, 'ck="cookie-token"');
    try {
      const fetchMock = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(new Response(mail()))
        .mockResolvedValueOnce(new Response("ok"))
        .mockResolvedValueOnce(new Response(mail("following", "off")));
      const { report } = await mount("mail");
      const group = "豆邮接收范围";
      expect(radio(group, "仅我关注的人或关注我的人").checked).toBeTruthy();
      click(radio(group, "全部不接收"));
      click(button("未关注人的私信箱"));
      await save();
      const [url, init] = fetchMock.mock.calls[1] ?? [];
      expect([url, init?.headers]).toStrictEqual([
        "/doumail/settings",
        { "X-Requested-With": "XMLHttpRequest" },
      ]);
      expect(payload(init)).toStrictEqual({
        ck: "cookie-token",
        mailbox_scope: "close",
        unfollowing_mailbox: "off",
      });
      expect(radio(group, "仅我关注的人").checked).toBeTruthy();
      expect(report).toHaveBeenCalledWith(
        "豆瓣未应用部分更改，已显示当前设置",
        true
      );
    } finally {
      restore();
    }
  });

  it("keeps staged notification changes available to retry after a failed save", async () => {
    const deferred = Promise.withResolvers<Response>();
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(notifications(1)))
      .mockReturnValueOnce(deferred.promise)
      .mockResolvedValueOnce(new Response(notifications(0)));
    const { report } = await mount("notifications");
    click(button("全部开启"));
    click(button("全部关闭"));
    click(button("保存更改"));
    expect(root.querySelector("fieldset")?.disabled).toBeTruthy();
    const [url, init] = fetchMock.mock.calls[1] ?? [];
    expect([url, payload(init)]).toStrictEqual([
      "/settings/notification",
      {
        ck: "native-token",
        dm: "dm_noforward",
        email_submit: "更新邮件提醒设置",
        market: "market_no_forward",
        notification: "notification_noforward",
        recv_weekly_rec: "recv_weekly_rec_noforward",
        request: "request_noforward",
      },
    ]);
    deferred.resolve(new Response("error", { status: 500 }));
    await vi.waitUntil(() => !root.querySelector("fieldset")?.disabled);
    expect(root.textContent).toContain("已开启 0/5");
    expect({
      canRetry: !button("保存更改").disabled,
      notice: report.mock.lastCall,
    }).toStrictEqual({
      canRetry: true,
      notice: ["保存失败，已保留未保存的更改", true],
    });

    await save();
    expect({
      notice: report.mock.lastCall,
      retry: payload(fetchMock.mock.calls[2]?.[1]),
      saved: button("保存更改").disabled,
    }).toStrictEqual({
      notice: ["已保存邮件提醒"],
      retry: payload(init),
      saved: true,
    });
  });

  it("offers a retry when native HTML lacks the settings form", async () => {
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response("<h1>登录豆瓣</h1>"))
      .mockResolvedValueOnce(new Response(broadcast()));
    await mount("broadcast");
    expect(root.querySelector('[role="alert"]')?.textContent).toBe(
      "无法加载豆瓣设置"
    );
    click(button("重试"));
    await waitForLoad();
    expect(root.querySelector('[role="alert"]')).toBeNull();
    expect(button("保存更改").disabled).toBeTruthy();
  });

  it("renders a silent skeleton while loading and progress rail with in-button spinner while saving", async () => {
    const initialLoad = Promise.withResolvers<Response>();
    const saveRequest = Promise.withResolvers<Response>();
    vi.spyOn(globalThis, "fetch")
      .mockReturnValueOnce(initialLoad.promise)
      .mockReturnValueOnce(saveRequest.promise);
    document.body.append(root);
    await act(() => {
      render(
        <PreferencesPanel
          doc={document}
          onProfileChanged={vi.fn<() => void>()}
          profileHref="https://www.douban.com/people/owner/"
          report={vi.fn<(message: string, error?: boolean) => void>()}
          tab="notifications"
        />,
        root
      );
    });
    expect({
      hasSkeleton: root.querySelector(".atv-settings-skeleton") !== null,
      sr: root.querySelector(".atv-settings-skeleton .atv-sr-only")
        ?.textContent,
      visibleText:
        root.querySelector(".atv-settings-skeleton")?.cloneNode(true) instanceof
        HTMLElement
          ? (() => {
              const clone = root
                .querySelector(".atv-settings-skeleton")
                ?.cloneNode(true) as HTMLElement;
              for (const el of clone.querySelectorAll(".atv-sr-only")) {
                el.remove();
              }
              return clone.textContent?.trim() ?? "";
            })()
          : "",
    }).toStrictEqual({
      hasSkeleton: true,
      sr: "正在读取豆瓣设置",
      visibleText: "",
    });

    initialLoad.resolve(new Response(notifications(1)));
    await waitForLoad();
    click(button("全部开启"));
    click(button("保存更改"));

    const saveButton = root.querySelector<HTMLButtonElement>(
      'button.atv-busy-btn[aria-busy="true"]'
    );
    expect({
      dockLoading: root
        .querySelector(".atv-account-settings-dock")
        ?.classList.contains("is-loading"),
      hasProgressRail: root
        .querySelector(".atv-account-settings-dock")
        ?.classList.contains("atv-progress-rail"),
      hasSpinner:
        saveButton?.querySelector(
          '.atv-loading-spinner[data-tone="current"]'
        ) !== null,
      visibleDockStatus: root.querySelector(".atv-settings-status")
        ?.textContent,
    }).toStrictEqual({
      dockLoading: true,
      hasProgressRail: true,
      hasSpinner: true,
      visibleDockStatus: "已修改 4 项，尚未保存",
    });

    saveRequest.resolve(new Response(notifications(5)));
    await vi.waitUntil(() => !root.querySelector("fieldset")?.disabled);
  });
});
