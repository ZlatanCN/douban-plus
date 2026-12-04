import { useEffect, useRef, useState } from "preact/hooks";

import { SafeImage } from "@/shared/components/common/safe-image";

import type { BlacklistMember } from "./api";
import { loadBlacklist, removeBlacklistMember } from "./api";

type BlacklistSettingsPanelProps = {
  doc: Document;
  onCountChange: (count: number) => void;
  onProfileChanged: () => void;
  profileHref: string;
  report: (message: string, error?: boolean) => void;
};

type BlacklistState =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; members: BlacklistMember[]; removing?: true };

const blacklistError = (error: unknown, fallback: string): string =>
  error instanceof Error && !(error instanceof TypeError)
    ? error.message || fallback
    : fallback;

const BlacklistSettingsPanel = ({
  doc,
  onCountChange,
  onProfileChanged,
  profileHref,
  report,
}: BlacklistSettingsPanelProps) => {
  const [state, setState] = useState<BlacklistState>({ kind: "loading" });
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [query, setQuery] = useState("");
  const panel = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const count = state.kind === "ready" ? state.members.length : null;

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const load = async () => {
      try {
        const members = await loadBlacklist(signal);
        if (!signal.aborted) {
          setState({ kind: "ready", members });
        }
      } catch (error) {
        if (!signal.aborted) {
          setState({
            kind: "error",
            message: blacklistError(error, "读取黑名单失败，请重试"),
          });
        }
      }
    };
    void load();
    return () => controller.abort();
  }, [doc, profileHref, loadAttempt]);

  useEffect(() => {
    if (count !== null) {
      onCountChange(count);
    }
  }, [count, onCountChange]);

  const removeMember = async (
    member: BlacklistMember,
    button: HTMLButtonElement
  ) => {
    if (state.kind !== "ready" || state.removing) {
      return;
    }
    const previous = state.members;
    const members = previous.filter(({ id }) => id !== member.id);
    if (doc.activeElement === button) {
      (members.length ? search.current : panel.current)?.focus();
    }
    setState({ kind: "ready", members, removing: true });
    let confirmed: BlacklistMember[];
    try {
      confirmed = await removeBlacklistMember(member.id);
    } catch (error) {
      if (panel.current) {
        setState({ kind: "ready", members: previous });
        report(blacklistError(error, "移出黑名单失败，请重试"), true);
      }
      return;
    }
    if (!panel.current) {
      return;
    }
    if (!confirmed.length) {
      if (doc.activeElement === search.current) {
        panel.current.focus();
      }
      setQuery("");
    }
    setState({ kind: "ready", members: confirmed });
    onProfileChanged();
    report(`已将「${member.name}」移出黑名单`);
  };

  const normalizedQuery = query.trim().toLowerCase();
  const matching =
    state.kind === "ready"
      ? state.members.filter(({ handle, id, name }) =>
          [id, handle, name].some((value) =>
            value.toLowerCase().includes(normalizedQuery)
          )
        )
      : [];

  return (
    <>
      <div class="atv-blacklist-pane" ref={panel} tabIndex={-1}>
        {count ? (
          <section class="atv-blacklist-group">
            <h3 class="atv-settings-group-title">已拉黑成员（{count}）</h3>
            <input
              aria-label="按昵称或 ID 筛选黑名单成员"
              class="atv-blacklist-search"
              onInput={(event) => setQuery(event.currentTarget.value)}
              placeholder="按昵称或 ID 筛选黑名单成员…"
              ref={search}
              type="search"
              value={query}
            />
          </section>
        ) : null}

        <div
          aria-busy={state.kind === "loading"}
          class="atv-settings-card atv-blacklist-card"
        >
          {state.kind === "loading" ? (
            <>
              <output class="atv-sr-only">正在读取黑名单</output>
              {[0, 1, 2].map((row) => (
                <div
                  aria-hidden="true"
                  class="atv-settings-skeleton-row"
                  key={row}
                >
                  <div class="atv-settings-skeleton-media">
                    <span class="atv-skeleton-block atv-settings-skeleton-avatar" />
                    <div class="atv-settings-skeleton-lines">
                      <span class="atv-skeleton-block atv-settings-skeleton-line" />
                      <span class="atv-skeleton-block atv-settings-skeleton-line is-short" />
                    </div>
                  </div>
                  <span class="atv-skeleton-block atv-settings-skeleton-pill" />
                </div>
              ))}
            </>
          ) : null}
          {state.kind === "error" ? (
            <div class="atv-blacklist-empty">
              <p class="atv-blacklist-empty-title" role="alert">
                {state.message}
              </p>
              <button
                class="atv-people-pill-btn is-ghost is-compact"
                onClick={() => {
                  setState({ kind: "loading" });
                  setLoadAttempt((attempt) => attempt + 1);
                }}
                type="button"
              >
                重试
              </button>
            </div>
          ) : null}
          {count === 0 ? (
            <div class="atv-blacklist-empty">
              <svg
                aria-hidden="true"
                fill="none"
                stroke="currentColor"
                stroke-linecap="round"
                stroke-width="1.6"
                viewBox="0 0 24 24"
              >
                <circle cx="12" cy="12" r="10" />
                <path d="m4.9 4.9 14.2 14.2" />
              </svg>
              <p class="atv-blacklist-empty-title">
                你还没有将任何豆瓣成员列入黑名单
              </p>
              <span>
                在他人个人主页右上角「更多」菜单中可将对方加入黑名单。
              </span>
            </div>
          ) : null}
          {count && !matching.length ? (
            <div class="atv-blacklist-empty">
              <p class="atv-blacklist-empty-title">
                没有找到匹配「{query}」的成员
              </p>
              <button
                class="atv-people-pill-btn is-ghost is-compact"
                onClick={() => {
                  setQuery("");
                  search.current?.focus();
                }}
                type="button"
              >
                清空筛选
              </button>
            </div>
          ) : null}
          {matching.length ? (
            <ul aria-label="已拉黑成员" class="atv-blacklist-members">
              {matching.map((member) => (
                <li class="atv-blacklist-row" key={member.id}>
                  <div class="atv-blacklist-user">
                    <span aria-hidden="true" class="atv-blacklist-avatar">
                      <SafeImage
                        alt=""
                        fallback={[...member.name][0]}
                        src={member.avatarUrl}
                      />
                    </span>
                    <div class="atv-blacklist-user-copy">
                      <span class="atv-blacklist-label">{member.name}</span>
                      <p class="atv-blacklist-note">ID {member.id}</p>
                    </div>
                  </div>
                  <button
                    aria-label={`移出黑名单（${member.name}）`}
                    class="atv-people-pill-btn is-ghost is-compact"
                    disabled={state.kind === "ready" && state.removing === true}
                    onClick={(event) => {
                      void removeMember(member, event.currentTarget);
                    }}
                    type="button"
                  >
                    移出黑名单
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <section class="atv-blacklist-group">
          <h3 class="atv-settings-group-title">黑名单生效说明</h3>
          <div class="atv-settings-card atv-blacklist-card">
            <div class="atv-blacklist-effects">
              <p class="atv-blacklist-label">被加入黑名单的人将不能：</p>
              <ul>
                <li>关注你（已关注的会自动取消）</li>
                <li>给你发送豆邮</li>
                <li>在你的日记、相册、广播、推荐与留言板下留言</li>
              </ul>
              <p class="atv-blacklist-note">
                将对方加入黑名单时豆瓣不会主动通知，但对方访问你的主页或内容时可能会察觉。
              </p>
            </div>
          </div>
        </section>
      </div>
      <footer class="atv-account-settings-dock atv-blacklist-dock">
        <span class="atv-settings-status">黑名单改动即时生效</span>
        <output aria-live="polite">
          {count === null ? "" : `当前共 ${count} 人`}
        </output>
      </footer>
    </>
  );
};

export { BlacklistSettingsPanel };
