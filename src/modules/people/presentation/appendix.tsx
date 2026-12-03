import { useEffect, useRef, useState } from "preact/hooks";

import { SafeImage } from "@/shared/components/common/safe-image";
import { Section } from "@/shared/components/layout/section";

import {
  deletePeopleBoardMessage,
  postPeopleBoardMessage,
} from "../api/statuses-board";
import type {
  PeopleArchiveEntry,
  PeopleArchiveGroup,
  PeopleBoardItem,
  PeopleBoardSection,
  PeopleFriendsSection,
  PeopleIdentity,
} from "../domain";
import {
  InlineComposerForm,
  InlineDeleteConfirm,
  PeopleAvatar,
  PeopleNoticeToast,
  runWithAuthGate,
  usePeopleNotice,
} from "./social-shared";

type AppendixSectionProps = {
  archives: PeopleArchiveGroup[];
  board: PeopleBoardSection | null;
  friends: PeopleFriendsSection | null;
  id?: string;
  isAuthenticated: boolean;
  onNotify?: (message: string, isError?: boolean) => void;
  onRequireLogin: (action: string, onAuthenticated: () => void) => void;
  profileIdentity: PeopleIdentity;
  title: string;
};

const TrayMetaLink = ({
  href,
  label,
}: {
  href: string | null;
  label: string;
}) =>
  href ? (
    <a
      class="atv-section-more"
      href={href}
      rel="noopener noreferrer"
      target="_blank"
    >
      {label}
    </a>
  ) : (
    <span class="atv-section-h-meta">{label}</span>
  );

const ArchiveEntryContent = ({ entry }: { entry: PeopleArchiveEntry }) => (
  <>
    {entry.img ? (
      <SafeImage
        alt={entry.title}
        className="atv-people-archive-thumb"
        src={entry.img}
      />
    ) : null}
    <span class="atv-people-archive-label">{entry.title}</span>
    {entry.meta ? (
      <span class="atv-people-archive-meta">{entry.meta}</span>
    ) : null}
  </>
);

const BoardTray = ({
  board,
  isAuthenticated,
  onNotify,
  onRequireLogin,
  profileIdentity,
}: {
  board: PeopleBoardSection;
  isAuthenticated: boolean;
  onNotify: (message: string, isError?: boolean) => void;
  onRequireLogin: (action: string, onAuthenticated: () => void) => void;
  profileIdentity: PeopleIdentity;
}) => {
  const [items, setItems] = useState(board.items);
  const [draft, setDraft] = useState("");
  const [posting, setPosting] = useState(false);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [deletingKey, setDeletingKey] = useState<string | null>(null);
  const syncedBoardRef = useRef(board);

  useEffect(() => {
    if (syncedBoardRef.current === board) {
      return;
    }
    syncedBoardRef.current = board;
    setItems(board.items);
  }, [board]);

  const handleSubmit = async (skipAuthGate = false) => {
    const trimmed = draft.trim();
    if (!trimmed || posting) {
      return;
    }
    if (!skipAuthGate && !isAuthenticated) {
      onRequireLogin("在留言板发言", () => {
        handleSubmit(true);
      });
      return;
    }

    const tempAuthor =
      profileIdentity.perspective === "self" ? profileIdentity.name : "我";
    const tempItem: PeopleBoardItem = {
      author: tempAuthor,
      authorHref: null,
      avatar: null,
      canDelete: false,
      cid: null,
      deleteHref: null,
      text: trimmed,
      time: "刚刚",
    };

    const prevItems = items;
    setPosting(true);
    setDraft("");
    setItems([tempItem, ...prevItems]);

    await runWithAuthGate({
      action: async () => {
        const result = await postPeopleBoardMessage({
          id: profileIdentity.id,
          postAction: board.postAction,
          slug: profileIdentity.slug,
          text: trimmed,
        });
        setPosting(false);
        if (result.items) {
          setItems(result.items);
        }
        onNotify("已发布留言");
      },
      fallbackError: "留言发送失败，请重试",
      isAuthenticated,
      loginLabel: "在留言板发言",
      notify: onNotify,
      onAuthRetry: () => {
        handleSubmit(true);
      },
      onRequireLogin,
      onRollback: () => {
        setPosting(false);
        setItems(prevItems);
        setDraft(draft);
      },
      skipAuthGate: true,
    });
  };

  const handleDelete = async (
    target: PeopleBoardItem,
    key: string,
    index: number,
    skipAuthGate = false
  ) => {
    const { cid } = target;
    if (!cid || deletingKey === key) {
      return;
    }
    if (!skipAuthGate && !isAuthenticated) {
      onRequireLogin("删除该留言", () => {
        handleDelete(target, key, index, true);
      });
      return;
    }

    setDeletingKey(key);
    setConfirmDeleteKey(null);
    setItems((prev) => prev.filter((_entry, idx) => idx !== index));

    await runWithAuthGate({
      action: async () => {
        await deletePeopleBoardMessage({
          cid,
          deleteHref: target.deleteHref,
          id: profileIdentity.id,
          slug: profileIdentity.slug,
        });
        setDeletingKey(null);
        onNotify("已删除留言");
      },
      fallbackError: "删除留言失败，请重试",
      isAuthenticated,
      loginLabel: "删除该留言",
      notify: onNotify,
      onAuthRetry: () => {
        handleDelete(target, key, index, true);
      },
      onRequireLogin,
      onRollback: () => {
        setDeletingKey(null);
        setItems((prev) => {
          const next = [...prev];
          next.splice(Math.min(index, next.length), 0, target);
          return next;
        });
      },
      skipAuthGate: true,
    });
  };

  return (
    <div class="atv-people-desk-tray">
      <div class="atv-people-tray-head">
        <h3 class="atv-people-tray-title">留言板</h3>
        {board.allHref ? (
          <a
            class="atv-section-more"
            href={board.allHref}
            rel="noopener noreferrer"
            target="_blank"
          >
            全部
          </a>
        ) : null}
      </div>
      {board.canPost ? (
        <InlineComposerForm
          busy={posting}
          draft={draft}
          inputLabel="留言板输入框"
          onChangeDraft={setDraft}
          onSubmit={() => {
            handleSubmit();
          }}
          placeholder="写下留言..."
          rows={2}
          submitLabel="发送留言"
        />
      ) : (
        <p class="atv-people-board-closed-hint">
          主人已关闭留言板，仅展示历史留言
        </p>
      )}
      {items.length === 0 ? (
        <p class="atv-people-social-muted">暂无留言</p>
      ) : (
        <ul class="atv-people-board-list">
          {items.map((item, idx) => {
            const key = item.cid ?? `${item.author}-${item.time}-${idx}`;
            return (
              <li class="atv-people-board-item" key={key}>
                <PeopleAvatar alt={item.author} size="sm" src={item.avatar} />
                <div class="atv-people-board-body">
                  <div class="atv-people-board-meta">
                    <div class="atv-people-board-author-row">
                      {item.authorHref ? (
                        <a
                          class="atv-people-social-author"
                          href={item.authorHref}
                          rel="noopener noreferrer"
                          target="_blank"
                        >
                          {item.author}
                        </a>
                      ) : (
                        <span class="atv-people-social-author">
                          {item.author}
                        </span>
                      )}
                      {item.time ? (
                        <span class="atv-people-social-time">{item.time}</span>
                      ) : null}
                    </div>
                    {item.canDelete && item.cid ? (
                      <InlineDeleteConfirm
                        busy={deletingKey === key}
                        confirming={confirmDeleteKey === key}
                        label="删除留言"
                        onCancel={() => {
                          setConfirmDeleteKey(null);
                        }}
                        onConfirm={() => {
                          handleDelete(item, key, idx);
                        }}
                        onStartConfirm={() => {
                          setConfirmDeleteKey(key);
                        }}
                      />
                    ) : null}
                  </div>
                  <p class="atv-people-board-text">{item.text}</p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

const formatCountLabel = (
  prefix: string,
  count: number | null,
  fallback: string
): string => (count !== null && count > 0 ? `${prefix} ${count}` : fallback);

const FriendsTray = ({
  friends,
  profileIdentity,
}: {
  friends: PeopleFriendsSection | null;
  profileIdentity: PeopleIdentity;
}) => {
  const showFollowing = Boolean(
    friends &&
    (friends.followingHref ||
      (friends.followingCount !== null && friends.followingCount > 0))
  );
  const showSites = Boolean(
    friends &&
    (friends.siteHref || (friends.siteCount !== null && friends.siteCount > 0))
  );
  const showFollowers = Boolean(
    profileIdentity.followersHref ||
    (profileIdentity.followersCount !== null &&
      profileIdentity.followersCount > 0)
  );

  return (
    <div class="atv-people-desk-tray">
      <div class="atv-people-tray-head">
        <h3 class="atv-people-tray-title">关注友邻</h3>
        <div class="atv-people-tray-links">
          {showFollowing && friends ? (
            <TrayMetaLink
              href={friends.followingHref}
              label={formatCountLabel(
                "关注",
                friends.followingCount,
                "全部关注"
              )}
            />
          ) : null}
          {showFollowers ? (
            <TrayMetaLink
              href={profileIdentity.followersHref}
              label={formatCountLabel(
                "被关注",
                profileIdentity.followersCount,
                "被关注"
              )}
            />
          ) : null}
          {showSites && friends ? (
            <TrayMetaLink
              href={friends.siteHref}
              label={formatCountLabel("小站", friends.siteCount, "小站")}
            />
          ) : null}
        </div>
      </div>
      {friends && friends.items.length > 0 ? (
        <div class="atv-people-friends-strip">
          {friends.items.map((friend) => (
            <a
              class="atv-people-friend-tile"
              href={friend.href}
              key={friend.href}
              rel="noopener noreferrer"
              target="_blank"
            >
              <PeopleAvatar alt={friend.name} size="md" src={friend.avatar} />
              <span class="atv-people-friend-name">{friend.name}</span>
            </a>
          ))}
        </div>
      ) : null}
    </div>
  );
};

const ArchivesTray = ({ archives }: { archives: PeopleArchiveGroup[] }) => (
  <div class="atv-people-desk-tray">
    <div class="atv-people-tray-head">
      <h3 class="atv-people-tray-title">站内足迹</h3>
    </div>
    <div class="atv-people-archive-groups">
      {archives.map((group) => (
        <div class="atv-people-archive-group" key={group.kind}>
          <div class="atv-people-archive-group-head">
            <span class="atv-people-archive-group-title">{group.title}</span>
            {group.allHref || group.countText ? (
              <TrayMetaLink
                href={group.allHref}
                label={group.countText ?? "全部"}
              />
            ) : null}
          </div>
          <div class="atv-people-archive-chips">
            {group.items.map((entry, idx) =>
              entry.href ? (
                <a
                  class="atv-people-archive-chip"
                  href={entry.href}
                  key={`${group.kind}-${entry.href}`}
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  <ArchiveEntryContent entry={entry} />
                </a>
              ) : (
                <span
                  class="atv-people-archive-chip"
                  key={`${group.kind}-${idx}-${entry.title}`}
                >
                  <ArchiveEntryContent entry={entry} />
                </span>
              )
            )}
          </div>
        </div>
      ))}
    </div>
  </div>
);

const hasFriendsOrFollowers = (
  friends: PeopleFriendsSection | null,
  profileIdentity: PeopleIdentity
): boolean =>
  Boolean(
    (friends &&
      (friends.items.length > 0 ||
        friends.followingHref ||
        (friends.followingCount ?? 0) > 0)) ||
    profileIdentity.followersHref ||
    (profileIdentity.followersCount ?? 0) > 0
  );

const AppendixSection = ({
  archives,
  board,
  friends,
  id = "atv-people-appendix",
  isAuthenticated,
  onNotify,
  onRequireLogin,
  profileIdentity,
  title,
}: AppendixSectionProps) => {
  const nonEmptyArchives = archives.filter((group) => group.items.length > 0);
  const showFriendsTray = hasFriendsOrFollowers(friends, profileIdentity);
  const hasSideColumn = showFriendsTray || nonEmptyArchives.length > 0;
  const moreHref =
    board?.allHref ??
    friends?.followingHref ??
    profileIdentity.followersHref ??
    null;
  const moreLink = moreHref ? { href: moreHref, text: "全部" } : undefined;
  const { dismiss, notice, notify } = usePeopleNotice(onNotify);

  if (!board && !hasSideColumn) {
    return null;
  }

  const gridClass =
    board && hasSideColumn
      ? "atv-people-appendix-grid"
      : "atv-people-appendix-grid is-single";

  return (
    <Section id={id} {...(moreLink ? { moreLink } : {})} title={title}>
      {onNotify ? null : (
        <PeopleNoticeToast notice={notice} onDismiss={dismiss} />
      )}
      <div class={gridClass}>
        {board ? (
          <BoardTray
            board={board}
            isAuthenticated={isAuthenticated}
            onNotify={notify}
            onRequireLogin={onRequireLogin}
            profileIdentity={profileIdentity}
          />
        ) : null}
        {hasSideColumn ? (
          <div class="atv-people-appendix-side">
            {showFriendsTray ? (
              <FriendsTray
                friends={friends}
                profileIdentity={profileIdentity}
              />
            ) : null}
            {nonEmptyArchives.length > 0 ? (
              <ArchivesTray archives={nonEmptyArchives} />
            ) : null}
          </div>
        ) : null}
      </div>
    </Section>
  );
};

export { AppendixSection };
