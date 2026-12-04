import { useEffect, useId, useState } from "preact/hooks";

import { SafeImage } from "@/shared/components/common/safe-image";
import { ModalCloseButton, ModalShell } from "@/shared/components/modal";
import { useModalClose } from "@/shared/components/modal/modal-close-context";

import type { PeopleIdentity } from "../domain";
import { AccountSettingsPanel } from "./account/panel";
import { BlacklistSettingsPanel } from "./blacklist/panel";
import { LayoutSettingsPanel } from "./layout/panel";
import { PreferencesPanel } from "./preferences/panel";

const tabs = [
  {
    id: "account",
    label: "账号与安全",
    group: "账号",
    subtitle:
      "编辑头像、昵称、个性域名与个人资料，并管理密码、绑定与第三方授权。",
    icon: "M20 21a8 8 0 0 0-16 0 M16 8a4 4 0 1 0-8 0 4 4 0 0 0 8 0",
  },
  {
    id: "blacklist",
    label: "黑名单管理",
    subtitle: "查看与移除已拉黑成员，移除后对方将恢复正常访问与互动权限。",
    icon: "M22 12a10 10 0 1 0-20 0 10 10 0 0 0 20 0 M4.9 4.9l14.2 14.2",
  },
  {
    id: "broadcast",
    label: "广播设置",
    group: "社区与偏好",
    subtitle: "选择哪些动态自动同步到广播，以及对应的可见范围。",
    icon: "M4.9 19.1C1 15.2 1 8.8 4.9 4.9 M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5 M14 12a2 2 0 1 0-4 0 2 2 0 0 0 4 0 M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5 M19.1 4.9C23 8.8 23 15.1 19.1 19",
  },
  {
    id: "privacy",
    label: "隐私设置",
    subtitle: "管理主页可见性、豆列隐私、个性化推荐与应急防护模式。",
    icon: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z",
  },
  {
    id: "mail",
    label: "豆邮设置",
    subtitle: "控制未关注人的私信收纳规则与豆邮接收范围。",
    icon: "M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z M22 7l-9 5.7a2 2 0 0 1-2 0L2 7",
  },
  {
    id: "notifications",
    label: "邮件提醒",
    subtitle: "选择通过 Email 接收哪些豆瓣动态与系统通知。",
    icon: "M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9 M13.7 21a2 2 0 0 1-3.4 0",
  },
  {
    id: "layout",
    label: "页面布局",
    subtitle:
      "拖拽或按按钮编排原生「我的豆瓣」左右双栏模块顺序，或一键恢复初始布局。",
    icon: "M3 3h18v18H3z M3 9h18 M9 21V9",
  },
] as const;

type TabId = (typeof tabs)[number]["id"];
type SettingsProps = {
  doc: Document;
  identity: PeopleIdentity;
  onClose: () => void;
  onProfileChanged: () => void;
};

const SettingsContent = ({
  doc,
  identity,
  onProfileChanged,
}: Omit<SettingsProps, "onClose">) => {
  const uid = useId();
  const close = useModalClose();
  const [active, setActive] = useState<TabId>("account");
  const [visited, setVisited] = useState<ReadonlySet<TabId>>(
    () => new Set(["account", "blacklist"])
  );
  const [count, setCount] = useState<number | null>(null);
  const [notice, setNotice] = useState<{
    message: string;
    error: boolean;
  } | null>(null);
  const [horizontal, setHorizontal] = useState(false);
  useEffect(() => {
    const media = doc.defaultView?.matchMedia?.("(width <= 720px)");
    if (!media) {
      return;
    }
    const update = () => setHorizontal(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [doc]);
  const selected = tabs.find((tab) => tab.id === active) ?? tabs[0];
  const tabId = (id: TabId) => `${uid}-${id}-tab`;
  const panelId = (id: TabId) => `${uid}-${id}-panel`;
  const activate = (id: TabId): void => {
    setActive(id);
    setNotice(null);
    setVisited((seen) => (seen.has(id) ? seen : new Set([...seen, id])));
  };
  const panelProps = {
    doc,
    onProfileChanged,
    profileHref: `https://www.douban.com/people/${encodeURIComponent(identity.id)}/`,
    report: (message: string, error = false) => setNotice({ error, message }),
  };

  const renderPanel = (id: TabId) => {
    if (!visited.has(id)) {
      return null;
    }
    switch (id) {
      case "account": {
        return (
          <AccountSettingsPanel
            doc={doc}
            onProfileChanged={onProfileChanged}
            report={panelProps.report}
          />
        );
      }
      case "blacklist": {
        return (
          <BlacklistSettingsPanel {...panelProps} onCountChange={setCount} />
        );
      }
      case "layout": {
        return <LayoutSettingsPanel {...panelProps} />;
      }
      default: {
        return <PreferencesPanel {...panelProps} tab={id} />;
      }
    }
  };

  return (
    <>
      <div aria-hidden="true" class="atv-account-settings-accent" />
      <aside aria-label="设置分类" class="atv-settings-rail">
        <div class="atv-settings-user">
          <div aria-hidden="true" class="atv-settings-user-avatar">
            <SafeImage
              alt=""
              fallback={[...identity.name.trim()][0] ?? "豆"}
              src={identity.avatar}
            />
          </div>
          <div class="atv-settings-user-meta">
            <div class="atv-settings-user-name">{identity.name}</div>
            <div class="atv-settings-user-id">ID {identity.id}</div>
          </div>
        </div>
        <div
          aria-label="账号设置"
          aria-orientation={horizontal ? "horizontal" : "vertical"}
          class="atv-settings-nav"
          onKeyDown={(event) => {
            const current = tabs.findIndex((tab) => tab.id === active);
            const [previous, next] = horizontal
              ? (["ArrowLeft", "ArrowRight"] as const)
              : (["ArrowUp", "ArrowDown"] as const);
            const positions: Record<string, number> = {
              Home: 0,
              End: tabs.length - 1,
              [previous]: (current + tabs.length - 1) % tabs.length,
              [next]: (current + 1) % tabs.length,
            };
            const index = positions[event.key] ?? -1;
            const tab = tabs[index];
            if (tab) {
              event.preventDefault();
              activate(tab.id);
              const buttons =
                event.currentTarget.querySelectorAll<HTMLButtonElement>(
                  '[role="tab"]'
                );
              buttons[index]?.focus();
            }
          }}
          role="tablist"
          tabIndex={-1}
        >
          {tabs.map((tab) => (
            <div class="atv-settings-tab-slot" key={tab.id} role="presentation">
              {"group" in tab ? (
                <div aria-hidden="true" class="atv-settings-nav-section">
                  {tab.group}
                </div>
              ) : null}
              <button
                aria-controls={panelId(tab.id)}
                aria-selected={active === tab.id}
                class="atv-settings-tab"
                id={tabId(tab.id)}
                onClick={() => activate(tab.id)}
                role="tab"
                tabIndex={active === tab.id ? 0 : -1}
                type="button"
              >
                <svg
                  aria-hidden="true"
                  fill="none"
                  stroke="currentColor"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  stroke-width="1.75"
                  viewBox="0 0 24 24"
                >
                  <path d={tab.icon} />
                </svg>
                <span class="atv-settings-tab-label">{tab.label}</span>
                {tab.id === "blacklist" && count !== null ? (
                  <span class="atv-settings-tab-count">{count}</span>
                ) : null}
              </button>
            </div>
          ))}
        </div>
      </aside>
      <div class="atv-settings-main">
        <header class="atv-settings-header">
          <div>
            <h2 class="atv-settings-title" id="atv-account-settings-title">
              {selected.label}
            </h2>
            <p class="atv-settings-subtitle">{selected.subtitle}</p>
          </div>
          <ModalCloseButton
            ariaLabel="关闭设置"
            className="atv-account-settings-close"
            onClick={close}
            size={18}
          />
        </header>
        {tabs.map(({ id }) => (
          <div
            aria-labelledby={tabId(id)}
            class="atv-settings-panel"
            hidden={active !== id}
            inert={active !== id}
            id={panelId(id)}
            key={id}
            role="tabpanel"
            tabIndex={0}
          >
            {renderPanel(id)}
          </div>
        ))}
        {notice ? (
          <div
            class={`atv-settings-notice${notice.error ? " is-error" : ""}`}
            role={notice.error ? "alert" : "status"}
          >
            {notice.message}
            <ModalCloseButton
              ariaLabel="关闭提示"
              onClick={() => setNotice(null)}
            />
          </div>
        ) : null}
      </div>
    </>
  );
};

const AccountSettingsModal = ({ onClose, ...props }: SettingsProps) => (
  <ModalShell
    ariaLabelledBy="atv-account-settings-title"
    className="atv-modal-overlay atv-account-settings-overlay"
    id="atv-account-settings"
    onClose={onClose}
    surfaceClassName="atv-account-settings"
  >
    <SettingsContent {...props} />
  </ModalShell>
);

export { AccountSettingsModal };
