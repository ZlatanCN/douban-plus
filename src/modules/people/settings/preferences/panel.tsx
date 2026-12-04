import type { ComponentChildren } from "preact";
import { useEffect, useId, useRef, useState } from "preact/hooks";

import { BusyButtonContent } from "@/shared/components/common/loading-spinner";

import { SettingsChoices as Choices } from "../choices";
import {
  DURATIONS,
  FIELDS,
  loadPreferences,
  MAILBOX_SCOPES,
  PRIVACY_TIMELINE,
  sameValues,
  savePreferences,
} from "./api";
import type { NativePreferences, PreferenceTab, PreferenceValues } from "./api";

type PreferencesPanelProps = {
  doc: Document;
  onProfileChanged: () => void;
  profileHref: string;
  report: (message: string, error?: boolean) => void;
  tab: PreferenceTab;
};

const TAB_LABELS = {
  broadcast: "广播设置",
  mail: "豆邮设置",
  notifications: "邮件提醒",
  privacy: "隐私设置",
};

const BROADCAST_VISIBILITY = [
  ["mb_contact", "添加一个关注的人"],
  ["mb_groupjoin", "加入一个小组"],
  ["mb_online", "参与线上活动"],
  ["mb_artist", "关注一个小站"],
  ["mb_vote_app", "参与投票"],
] as const;
const VISIBILITY_OPTIONS = [
  { label: "所有人可见", value: "2" },
  { label: "仅朋友可见", value: "1" },
  { label: "关闭", value: "0" },
];
const DURATIONS_OPTIONS = DURATIONS.map((value) => ({
  label: `${value} 天`,
  value,
}));
const BROADCAST_SYNC = [
  ["mb_photo", "上传一张照片", "上传新照片时自动同步至广播流"],
  ["mb_doulist", "向豆列添加内容", "往豆列收录条目时自动同步至广播流"],
] as const;
const [all, network, following, close] = MAILBOX_SCOPES;
const MAIL_OPTIONS = [
  [all, "默认", "未关注人在收到我的回复前只能发送 1 条文字信息"],
  [
    network,
    "仅我关注的人或关注我的人",
    "既不是我关注的人也没有关注我的，无法发送私信给我",
  ],
  [following, "仅我关注的人", "未关注人无法发送私信给我"],
  [close, "全部不接收", "不接收任何人的私信，也不能向他人发出私信"],
] as const;
const MAIL_CHOICES = MAIL_OPTIONS.map(([value, label, description]) => ({
  description,
  label,
  value,
}));
const NOTIFICATION_COPY = {
  dm: ["新豆邮", "收到他人豆邮时发送邮件通知"],
  request: ["需要处理的请求", "有待确认的好友或小组邀请时通知"],
  notification: ["新提醒", "评论、赞同与站内互动提醒"],
  recv_weekly_rec: ["本周推荐", "每周精选书影音与社区内容摘要"],
  market: ["市集推送", "豆瓣市集新品与活动资讯"],
} as const;
const PROTECTION = [
  ["1. 隔离窥视", "他人无法关注你，仅你关注的人可查看个人主页内容"],
  ["2. 预防骚扰", "不再接收任何人的私信打扰，自动隐藏不友善评论"],
  ["3. 控制传播", "广播、日记、相册仅关注人可回复，禁止转发与收藏"],
];

const Group = ({
  children,
  title,
  action,
}: {
  children: ComponentChildren;
  title: string;
  action?: ComponentChildren;
}) => (
  <section class="atv-preferences-group">
    <div class="atv-preferences-group-head">
      <h3 class="atv-settings-group-title">{title}</h3>
      {action}
    </div>
    {children}
  </section>
);

const Row = ({
  title,
  description,
  children,
}: {
  title: string;
  description?: ComponentChildren;
  children: ComponentChildren;
}) => (
  <div class="atv-preferences-row">
    <div class="atv-preferences-copy">
      <span class="atv-preferences-label">{title}</span>
      {description}
    </div>
    {children}
  </div>
);

const SwitchRow = ({
  title,
  description,
  checked,
  onToggle,
  caution = false,
  children,
}: {
  title: string;
  description: string;
  checked: boolean;
  onToggle: () => void;
  caution?: boolean;
  children?: ComponentChildren;
}) => {
  const descriptionId = useId();
  return (
    <Row
      title={title}
      description={
        <div id={descriptionId}>
          <p class="atv-preferences-description">{description}</p>
          {children}
        </div>
      }
    >
      <button
        aria-checked={checked}
        aria-describedby={descriptionId}
        aria-label={title}
        class={`atv-preferences-switch${caution ? " is-caution" : ""}`}
        onClick={onToggle}
        role="switch"
        type="button"
      />
    </Row>
  );
};

type FieldsProps = {
  values: PreferenceValues;
  update: (changes: PreferenceValues) => void;
};

const Broadcast = ({ values, update }: FieldsProps) => (
  <>
    <Group title="社交动态可见范围">
      <div class="atv-preferences-card">
        {BROADCAST_VISIBILITY.map(([name, label]) => (
          <Row key={name} title={label}>
            <Choices
              label={label}
              mode="visibility"
              onChange={(value) => update({ [name]: value })}
              options={VISIBILITY_OPTIONS}
              value={values[name]}
            />
          </Row>
        ))}
      </div>
    </Group>
    <Group title="内容自动同步">
      <div class="atv-preferences-card">
        {BROADCAST_SYNC.map(([name, title, description]) => (
          <SwitchRow
            checked={values[name] === "Y"}
            description={description}
            key={name}
            onToggle={() =>
              update({ [name]: values[name] === "Y" ? "N" : "Y" })
            }
            title={title}
          />
        ))}
        <Row title="写一篇新日记 / 读书笔记">
          <span class="atv-preferences-description">
            发布时可单独选择是否同步
          </span>
        </Row>
      </div>
    </Group>
    <details class="atv-preferences-rules">
      <summary>豆瓣默认广播规则说明</summary>
      <div class="atv-preferences-rules-grid">
        <div>
          <h4>一定会出现在广播里</h4>
          <ul>
            <li>发表评论</li>
            <li>在书、影、碟页面发起的新讨论</li>
          </ul>
        </div>
        <div>
          <h4>一定不会出现在广播里</h4>
          <ul>
            <li>收发豆邮与删除友邻</li>
            <li>勾选「不让别人知道」的书影音收藏</li>
            <li>私密小组加入、退出及发言回复</li>
            <li>单纯浏览任何页面</li>
          </ul>
        </div>
      </div>
    </details>
  </>
);

const Privacy = ({ values, update }: FieldsProps) => {
  const safeguard = values.safeguard_on === "on";
  const toggle = (name: string) =>
    update({ [name]: values[name] === "on" ? "off" : "on" });
  return (
    <>
      <Group title="主页与内容可见性">
        <div class="atv-preferences-card">
          <SwitchRow
            checked={values.doulist_private === "on"}
            description="你的豆列页面将不再展示你关注的其他豆列"
            onToggle={() => toggle("doulist_private")}
            title="隐藏我关注的豆列"
          />
          <SwitchRow
            checked={values[PRIVACY_TIMELINE] === "on"}
            description="对未关注或关注不足 30 天的人生效："
            onToggle={() => toggle(PRIVACY_TIMELINE)}
            title="限制陌生人查看我的主页"
          >
            <ul class="atv-preferences-bullets">
              <li>只展示半年内的 10 条动态</li>
              <li>相册、日记、豆列均不可见</li>
            </ul>
          </SwitchRow>
          <SwitchRow
            checked={values.enable_personalized_recommendation === "on"}
            description="依据你的书影音兴趣提供推荐内容"
            onToggle={() => toggle("enable_personalized_recommendation")}
            title="个性化内容推荐"
          />
        </div>
      </Group>
      <Group title="应急防护模式">
        <div class={`atv-preferences-card${safeguard ? " is-caution" : ""}`}>
          <SwitchRow
            caution
            checked={safeguard}
            description="遭遇骚扰或隐私泄露风险时，一键收紧主页访问、私信与互动权限"
            onToggle={() => toggle("safeguard_on")}
            title="开启应急防护模式"
          />
          <Row
            description={
              <p class="atv-preferences-description">
                {safeguard
                  ? "到期后自动解除防护，期间可随时手动关闭"
                  : "开启应急防护后可设定持续时长"}
              </p>
            }
            title="防护持续时间"
          >
            <Choices
              disabled={!safeguard}
              label="防护持续时间"
              mode="caution"
              onChange={(value) => update({ safeguard_days: value })}
              options={DURATIONS_OPTIONS}
              value={values.safeguard_days}
            />
          </Row>
          <div class="atv-preferences-pillars">
            {PROTECTION.map(([title, description]) => (
              <div class="atv-preferences-pillar" key={title}>
                <h4>{title}</h4>
                <p>{description}</p>
              </div>
            ))}
          </div>
        </div>
      </Group>
    </>
  );
};

const Mail = ({ values, update }: FieldsProps) => (
  <>
    <Group title="私信收纳与提醒">
      <div class="atv-preferences-card">
        <SwitchRow
          checked={values.unfollowing_mailbox === "on"}
          description="开启后，未关注人的私信会归入独立私信箱且不再发出提醒"
          onToggle={() =>
            update({
              unfollowing_mailbox:
                values.unfollowing_mailbox === "on" ? "off" : "on",
            })
          }
          title="未关注人的私信箱"
        />
      </div>
    </Group>
    <Group title="豆邮接收范围">
      <Choices
        label="豆邮接收范围"
        mode="card"
        onChange={(value) => update({ mailbox_scope: value })}
        options={MAIL_CHOICES}
        value={values.mailbox_scope}
      />
    </Group>
  </>
);

const Notifications = ({ values, update }: FieldsProps) => {
  const fields = FIELDS.notifications;
  const count = fields.filter(([name, , [on]]) => values[name] === on).length;
  const allEnabled = count === fields.length;
  return (
    <Group
      action={
        <button
          class="atv-preferences-text-button"
          onClick={() =>
            update(
              Object.fromEntries(
                fields.map(([name, , [on, off]]) => [
                  name,
                  allEnabled ? off : on,
                ])
              )
            )
          }
          type="button"
        >
          {allEnabled ? "全部关闭" : "全部开启"}
        </button>
      }
      title={`邮件通知类别（已开启 ${count}/${fields.length}）`}
    >
      <div class="atv-preferences-card">
        {fields.map(([name, , [on, off]]) => {
          const [title, description] = NOTIFICATION_COPY[name];
          const checked = values[name] === on;
          return (
            <SwitchRow
              checked={checked}
              description={description}
              key={name}
              onToggle={() => update({ [name]: checked ? off : on })}
              title={title}
            />
          );
        })}
      </div>
    </Group>
  );
};

const PANELS = {
  broadcast: Broadcast,
  mail: Mail,
  notifications: Notifications,
  privacy: Privacy,
};

const PreferenceEditor = ({
  tab,
  report,
  onProfileChanged,
}: PreferencesPanelProps) => {
  const [saved, setSaved] = useState<{
    native: NativePreferences;
    signal: AbortSignal;
  } | null>(null);
  const [draft, setDraft] = useState<PreferenceValues>({});
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      try {
        const loaded = await loadPreferences(tab, controller.signal);
        if (!controller.signal.aborted) {
          setSaved({ native: loaded, signal: controller.signal });
          setDraft(loaded.values);
        }
      } catch {
        if (!controller.signal.aborted) {
          setLoadFailed(true);
        }
      }
    };
    void load();
    return () => controller.abort();
  }, [tab, attempt]);

  if (!saved) {
    if (loadFailed) {
      return (
        <div class="atv-preferences-message">
          <p role="alert">无法加载豆瓣设置</p>
          <button
            class="atv-people-pill-btn is-ghost is-compact"
            onClick={() => {
              setLoadFailed(false);
              setAttempt(attempt + 1);
            }}
            type="button"
          >
            重试
          </button>
        </div>
      );
    }
    return (
      <div aria-busy="true" class="atv-settings-skeleton">
        <output class="atv-sr-only">正在读取豆瓣设置</output>
        <div class="atv-preferences-group">
          <span
            aria-hidden="true"
            class="atv-skeleton-block atv-settings-skeleton-title"
          />
          <div aria-hidden="true" class="atv-preferences-card">
            {[0, 1, 2, 3].map((row) => (
              <div class="atv-settings-skeleton-row" key={row}>
                <div class="atv-settings-skeleton-lines">
                  <span class="atv-skeleton-block atv-settings-skeleton-line" />
                  <span class="atv-skeleton-block atv-settings-skeleton-line is-short" />
                </div>
                <span class="atv-skeleton-block atv-settings-skeleton-pill" />
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const { native, signal } = saved;
  const dirty = Object.keys(draft).filter(
    (key) => draft[key] !== native.values[key]
  ).length;
  const Panel = PANELS[tab];
  const save = async (): Promise<void> => {
    if (!dirty || savingRef.current) {
      return;
    }
    savingRef.current = true;
    setSaving(true);
    const confirmed = await savePreferences(tab, native, draft).catch(
      () => null
    );
    savingRef.current = false;
    const profileChanged =
      confirmed &&
      tab === "privacy" &&
      [
        "doulist_private",
        PRIVACY_TIMELINE,
        "safeguard_on",
        "safeguard_days",
      ].some((name) => confirmed.values[name] !== native.values[name]);
    if (profileChanged) {
      onProfileChanged();
    }
    if (signal.aborted) {
      return;
    }
    setSaving(false);
    if (confirmed) {
      setSaved({ native: confirmed, signal });
      setDraft(confirmed.values);
      if (sameValues(draft, confirmed.values)) {
        report(`已保存${TAB_LABELS[tab]}`);
      } else {
        report("豆瓣未应用部分更改，已显示当前设置", true);
      }
    } else {
      report("保存失败，已保留未保存的更改", true);
    }
  };

  const idleStatus =
    dirty > 0 ? `已修改 ${dirty} 项，尚未保存` : "已与豆瓣同步";
  return (
    <>
      <div>
        <fieldset
          aria-label={TAB_LABELS[tab]}
          class="atv-preferences-fields"
          disabled={saving}
        >
          <Panel
            update={(changes) =>
              setDraft((current) => ({ ...current, ...changes }))
            }
            values={draft}
          />
        </fieldset>
      </div>
      <footer
        class={`atv-account-settings-dock atv-progress-rail${saving ? " is-loading" : ""}`}
      >
        <output class="atv-sr-only">{saving ? "正在保存豆瓣设置" : ""}</output>
        <output class="atv-settings-status" data-dirty={dirty > 0}>
          {idleStatus}
        </output>
        <div class="atv-preferences-actions">
          {dirty > 0 ? (
            <button
              class="atv-people-pill-btn is-ghost is-compact"
              disabled={saving}
              onClick={() => setDraft(native.values)}
              type="button"
            >
              撤销
            </button>
          ) : null}
          <button
            aria-busy={saving}
            class="atv-people-pill-btn is-primary is-compact atv-busy-btn"
            disabled={!dirty || saving}
            onClick={() => {
              void save();
            }}
            type="button"
          >
            <BusyButtonContent busy={saving} busyLabel="正在保存豆瓣设置">
              保存更改
            </BusyButtonContent>
          </button>
        </div>
      </footer>
    </>
  );
};

const PreferencesPanel = (props: PreferencesPanelProps) => (
  <PreferenceEditor key={props.tab} {...props} />
);

export { PreferencesPanel };
