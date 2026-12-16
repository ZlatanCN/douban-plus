import { useEffect, useRef, useState } from "preact/hooks";

import { IconCheck } from "@/shared/components/common/icons";
import {
  BusyButtonContent,
  LoadingSpinner,
} from "@/shared/components/common/loading-spinner";

import type { PeopleFollowGroup, PeopleIdentity } from "../domain";

type PopoverKind = "create" | "groups" | "more";

const IconPlus = () => (
  <svg
    aria-hidden="true"
    fill="none"
    height="16"
    stroke="currentColor"
    stroke-linecap="round"
    stroke-linejoin="round"
    stroke-width="2"
    viewBox="0 0 24 24"
    width="16"
  >
    <path d="M12 5v14M5 12h14" />
  </svg>
);

const IconSettings = () => (
  <svg
    aria-hidden="true"
    fill="none"
    height="16"
    stroke="currentColor"
    stroke-linecap="round"
    stroke-linejoin="round"
    stroke-width="1.75"
    viewBox="0 0 24 24"
    width="16"
  >
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
  </svg>
);

const IconTag = () => (
  <svg
    aria-hidden="true"
    fill="none"
    height="16"
    stroke="currentColor"
    stroke-linecap="round"
    stroke-linejoin="round"
    stroke-width="1.75"
    viewBox="0 0 24 24"
    width="16"
  >
    <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
    <circle cx="7" cy="7" r="1.5" />
  </svg>
);

const IconMail = () => (
  <svg
    aria-hidden="true"
    fill="none"
    height="16"
    stroke="currentColor"
    stroke-linecap="round"
    stroke-linejoin="round"
    stroke-width="1.75"
    viewBox="0 0 24 24"
    width="16"
  >
    <rect height="14" rx="2" width="18" x="3" y="5" />
    <path d="m3 7 9 6 9-6" />
  </svg>
);

const IconMore = () => (
  <svg
    aria-hidden="true"
    fill="currentColor"
    height="16"
    viewBox="0 0 24 24"
    width="16"
  >
    <circle cx="5" cy="12" r="1.8" />
    <circle cx="12" cy="12" r="1.8" />
    <circle cx="19" cy="12" r="1.8" />
  </svg>
);

type FollowGroupsPopoverBodyProps = {
  followGroups: PeopleFollowGroup[];
  loadingGroups: boolean;
  onToggleGroup: (groupId: string) => void;
  pendingGroupIds: ReadonlySet<string>;
};

const FollowGroupsPopoverBody = ({
  followGroups,
  loadingGroups,
  onToggleGroup,
  pendingGroupIds,
}: FollowGroupsPopoverBodyProps) => {
  if (loadingGroups) {
    return (
      <output class="atv-people-popover-loading">
        <LoadingSpinner size="inline" />
        <span class="atv-sr-only">正在加载关注分组</span>
      </output>
    );
  }
  if (followGroups.length === 0) {
    return <div class="atv-people-popover-empty">暂无自定义分组</div>;
  }
  return (
    <>
      {followGroups.map((group) => {
        const isGroupPending = pendingGroupIds.has(group.id);
        return (
          <button
            aria-busy={isGroupPending}
            aria-checked={group.checked}
            aria-disabled={isGroupPending ? "true" : undefined}
            class={`atv-people-popover-item atv-busy-btn${group.checked ? " is-checked" : ""}`}
            key={group.id}
            onClick={() => {
              if (isGroupPending) {
                return;
              }
              onToggleGroup(group.id);
            }}
            role="menuitemcheckbox"
            type="button"
          >
            <BusyButtonContent
              busy={isGroupPending}
              busyLabel={`正在更新${group.name}`}
            >
              <span>{group.name}</span>
              {group.checked ? <IconCheck /> : null}
            </BusyButtonContent>
          </button>
        );
      })}
    </>
  );
};

const POPOVER_MENU_ITEM_SELECTOR =
  '[role="menuitem"]:not([disabled]), [role="menuitemcheckbox"]:not([disabled])';

type PeopleHeroActionsProps = {
  doc: Document;
  followGroups: PeopleFollowGroup[];
  identity: PeopleIdentity;
  isBlocked: boolean;
  isFollowing: boolean;
  loadingGroups: boolean;
  onOpenBlacklistModal: (trigger?: HTMLElement | null) => void;
  onWriteNote: (trigger: HTMLElement) => void;
  onUploadPhotos: (trigger: HTMLElement) => void;
  onCreateDoulist: (trigger: HTMLElement) => void;
  onOpenSettings: (trigger: HTMLElement) => void;
  onToggleFollow: () => void;
  onToggleGroup: (groupId: string) => void;
  pendingBlacklist: boolean;
  pendingFollow: boolean;
  pendingGroupIds: ReadonlySet<string>;
};

const PeopleHeroActions = ({
  doc,
  followGroups,
  identity,
  isBlocked,
  isFollowing,
  loadingGroups,
  onOpenBlacklistModal,
  onWriteNote,
  onUploadPhotos,
  onCreateDoulist,
  onOpenSettings,
  onToggleFollow,
  onToggleGroup,
  pendingBlacklist,
  pendingFollow,
  pendingGroupIds,
}: PeopleHeroActionsProps) => {
  const [openPopover, setOpenPopover] = useState<PopoverKind | null>(null);
  const actionsRef = useRef<HTMLDivElement>(null);
  const createTriggerRef = useRef<HTMLButtonElement>(null);
  const groupsTriggerRef = useRef<HTMLButtonElement>(null);
  const moreTriggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if ((!isFollowing || isBlocked) && openPopover === "groups") {
      setOpenPopover(null);
    }
  }, [isBlocked, isFollowing, openPopover]);

  useEffect(() => {
    if (!openPopover) {
      return;
    }

    const triggerByKind: Record<PopoverKind, HTMLButtonElement | null> = {
      create: createTriggerRef.current,
      groups: groupsTriggerRef.current,
      more: moreTriggerRef.current,
    };
    const activeTrigger = triggerByKind[openPopover];

    const onOutside = (event: Event) => {
      const target = event.target as Node | null;
      if (target && actionsRef.current?.contains(target)) {
        return;
      }
      setOpenPopover(null);
    };

    const onFocusOut = (event: FocusEvent) => {
      const container = actionsRef.current;
      if (!container) {
        return;
      }
      const nextTarget = event.relatedTarget as Node | null;
      if (nextTarget) {
        if (!container.contains(nextTarget)) {
          setOpenPopover(null);
        }
        return;
      }
      if (
        doc.activeElement &&
        doc.activeElement !== doc.body &&
        !container.contains(doc.activeElement)
      ) {
        setOpenPopover(null);
      }
    };

    const onFocusIn = (event: FocusEvent) => {
      const target = event.target as Node | null;
      if (target && !actionsRef.current?.contains(target)) {
        setOpenPopover(null);
      }
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setOpenPopover(null);
        activeTrigger?.focus();
        return;
      }

      const container = actionsRef.current;
      if (!container || !container.contains(doc.activeElement)) {
        return;
      }
      const menu = container.querySelector<HTMLElement>(
        '.atv-people-popover[role="menu"]'
      );
      if (!menu) {
        return;
      }
      const items = [
        ...menu.querySelectorAll<HTMLElement>(POPOVER_MENU_ITEM_SELECTOR),
      ];
      if (items.length === 0) {
        return;
      }
      const currentIndex = items.indexOf(doc.activeElement as HTMLElement);

      if (event.key === "ArrowDown") {
        event.preventDefault();
        const nextIndex =
          currentIndex === -1 ? 0 : (currentIndex + 1) % items.length;
        items[nextIndex]?.focus();
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        const nextIndex =
          currentIndex === -1
            ? items.length - 1
            : (currentIndex - 1 + items.length) % items.length;
        items[nextIndex]?.focus();
      } else if (event.key === "Home") {
        event.preventDefault();
        items[0]?.focus();
      } else if (event.key === "End") {
        event.preventDefault();
        items.at(-1)?.focus();
      }
    };

    const container = actionsRef.current;
    doc.addEventListener("pointerdown", onOutside);
    doc.addEventListener("click", onOutside);
    doc.addEventListener("focusin", onFocusIn);
    doc.addEventListener("keydown", onKeyDown);
    container?.addEventListener("focusout", onFocusOut);
    return () => {
      doc.removeEventListener("pointerdown", onOutside);
      doc.removeEventListener("click", onOutside);
      doc.removeEventListener("focusin", onFocusIn);
      doc.removeEventListener("keydown", onKeyDown);
      container?.removeEventListener("focusout", onFocusOut);
    };
  }, [doc, openPopover]);

  const togglePopover = (kind: PopoverKind) => {
    setOpenPopover((current) => (current === kind ? null : kind));
  };

  if (identity.perspective === "self") {
    return (
      <div class="atv-people-actions" ref={actionsRef}>
        <div class="atv-people-popover-anchor">
          <button
            aria-expanded={openPopover === "create"}
            aria-haspopup="menu"
            aria-label="新建"
            class={`atv-people-icon-btn${openPopover === "create" ? " is-active" : ""}`}
            onClick={() => togglePopover("create")}
            ref={createTriggerRef}
            title="写日记 / 发照片 / 创建豆列"
            type="button"
          >
            <IconPlus />
          </button>
          {openPopover === "create" ? (
            <div class="atv-people-popover is-mobile-start" role="menu">
              <div class="atv-people-popover-title" role="presentation">
                新建
              </div>
              {identity.createEntries.map((entry) => {
                const path = URL.parse(entry.href)?.pathname.replace(
                  /\/$/u,
                  ""
                );
                const open = new Map([
                  ["/note/create", onWriteNote],
                  ["/photos/album/upload", onUploadPhotos],
                  ["/photos/album/add", onUploadPhotos],
                  ["/doulist/new", onCreateDoulist],
                ]).get(path ?? "");
                return open ? (
                  <button
                    key={entry.label}
                    class="atv-people-popover-item"
                    type="button"
                    role="menuitem"
                    aria-haspopup="dialog"
                    onClick={() => {
                      setOpenPopover(null);
                      if (createTriggerRef.current) {
                        open(createTriggerRef.current);
                      }
                    }}
                  >
                    {entry.label}
                  </button>
                ) : (
                  <a
                    class="atv-people-popover-item"
                    href={entry.href}
                    key={entry.label}
                    onClick={() => setOpenPopover(null)}
                    rel="noopener noreferrer"
                    role="menuitem"
                    target="_blank"
                  >
                    {entry.label}
                  </a>
                );
              })}
            </div>
          ) : null}
        </div>
        <button
          aria-haspopup="dialog"
          aria-label="账号设置"
          class="atv-people-icon-btn"
          onClick={(event) => {
            setOpenPopover(null);
            onOpenSettings(event.currentTarget);
          }}
          title="账号设置"
          type="button"
        >
          <IconSettings />
        </button>
      </div>
    );
  }

  return (
    <div class="atv-people-actions" ref={actionsRef}>
      {isBlocked ? (
        <button
          aria-haspopup="dialog"
          class="atv-people-pill-btn is-blocked"
          disabled={pendingBlacklist}
          onClick={(event) => {
            setOpenPopover(null);
            onOpenBlacklistModal(event.currentTarget);
          }}
          type="button"
        >
          已拉黑
        </button>
      ) : (
        <>
          <button
            aria-busy={pendingFollow}
            aria-pressed={isFollowing}
            class={`atv-people-pill-btn atv-busy-btn ${isFollowing ? "is-following" : "is-primary"}`}
            disabled={pendingFollow}
            onClick={() => {
              setOpenPopover(null);
              onToggleFollow();
            }}
            type="button"
          >
            <BusyButtonContent
              busy={pendingFollow}
              busyLabel="正在更新关注状态"
            >
              {isFollowing ? "已关注" : "关注"}
            </BusyButtonContent>
          </button>
          {isFollowing ? (
            <div class="atv-people-popover-anchor">
              <button
                aria-expanded={openPopover === "groups"}
                aria-haspopup="menu"
                aria-label="关注分组"
                class={`atv-people-icon-btn${openPopover === "groups" ? " is-active" : ""}`}
                onClick={() => togglePopover("groups")}
                ref={groupsTriggerRef}
                title="关注分组"
                type="button"
              >
                <IconTag />
              </button>
              {openPopover === "groups" ? (
                <div class="atv-people-popover is-mobile-start" role="menu">
                  <div class="atv-people-popover-title" role="presentation">
                    关注分组
                  </div>
                  <FollowGroupsPopoverBody
                    followGroups={followGroups}
                    loadingGroups={loadingGroups}
                    onToggleGroup={onToggleGroup}
                    pendingGroupIds={pendingGroupIds}
                  />
                </div>
              ) : null}
            </div>
          ) : null}
        </>
      )}

      {identity.doumailHref ? (
        <a
          aria-label="发豆邮"
          class="atv-people-icon-btn"
          href={identity.doumailHref}
          onClick={() => setOpenPopover(null)}
          rel="noopener noreferrer"
          target="_blank"
          title="发豆邮"
        >
          <IconMail />
        </a>
      ) : null}

      <div class="atv-people-popover-anchor">
        <button
          aria-expanded={openPopover === "more"}
          aria-haspopup="menu"
          aria-label="更多"
          class={`atv-people-icon-btn${openPopover === "more" ? " is-active" : ""}`}
          onClick={() => togglePopover("more")}
          ref={moreTriggerRef}
          title="更多"
          type="button"
        >
          <IconMore />
        </button>
        {openPopover === "more" ? (
          <div class="atv-people-popover" role="menu">
            <button
              class="atv-people-popover-item is-danger"
              disabled={pendingBlacklist}
              onClick={() => {
                setOpenPopover(null);
                onOpenBlacklistModal(moreTriggerRef.current);
              }}
              role="menuitem"
              type="button"
            >
              {isBlocked ? "移出黑名单" : "加入黑名单"}
            </button>
            <a
              class="atv-people-popover-item"
              href={identity.reportHref}
              onClick={() => setOpenPopover(null)}
              rel="noopener noreferrer"
              role="menuitem"
              target="_blank"
            >
              报告不良信息
            </a>
          </div>
        ) : null}
      </div>
    </div>
  );
};

export { IconPlus, PeopleHeroActions };
