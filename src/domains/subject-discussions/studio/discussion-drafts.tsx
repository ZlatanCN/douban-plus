import type { ComponentChildren } from "preact";
import { useLayoutEffect, useMemo, useReducer, useRef } from "preact/hooks";

import { plainTextOfHtml } from "@/domains/review-compose/draft-serializer";
import { composeSubtype } from "@/domains/subject-discussions/compose-api";
import type {
  NoteVisibility,
  DiscussionComposeSession,
} from "@/domains/subject-discussions/compose-api";
import {
  readDiscussionBlocks,
  serializeDiscussionBlocks,
} from "@/domains/subject-discussions/compose-document";
import type { DiscussionComposeBlock } from "@/domains/subject-discussions/compose-document";
import {
  deleteDiscussionDraft,
  getDiscussionDraft,
  listDiscussionDrafts,
  saveDiscussionDraft,
} from "@/domains/subject-discussions/compose-options";
import type {
  HobbitValues,
  HobbitChoice,
} from "@/domains/subject-discussions/hobbit-record";
import { BusyButtonContent } from "@/shared/components/common/loading-spinner";
import { isRecord } from "@/shared/utils/dom";
import { isDoubanImageUrl } from "@/shared/utils/douban-image-url";

import {
  LibraryConfirm,
  LibraryHeader,
  LibraryRow,
  LibraryState,
} from "./studio-library";

type DiscussionDraft = {
  title: string;
  blocks: DiscussionComposeBlock[];
  episode: string;
  tab: string;
  tags: string[];
  anthologyId: string;
  hobbit?:
    | {
        id: string;
        title: string;
        sectionId?: string;
        icon?: string;
        count?: number;
        values?: HobbitValues;
        city?: string;
      }
    | undefined;
  visibility?: NoteVisibility;
  original: boolean;
  sendStatus: boolean;
  explanations: string[];
};

type DraftInput = {
  session: DiscussionComposeSession;
  userId: string;
  doc: DiscussionDraft;
  onRestore: (doc: DiscussionDraft) => void;
  disabled: boolean;
};

type Page = Awaited<ReturnType<typeof listDiscussionDrafts>>;
type CloudDraft = Page["drafts"][number];
type FullDraft = Awaited<ReturnType<typeof getDiscussionDraft>>;
type DraftId = CloudDraft["id"];
type LocalDraft = {
  raw: string;
  doc: DiscussionDraft;
  updated: string;
  id?: DraftId | undefined;
};
type Confirmation =
  | { action: "local"; draft: LocalDraft }
  | { action: "delete"; draft: CloudDraft }
  | { action: "restore"; doc: DiscussionDraft; id?: DraftId | undefined };
const PAGE_SIZE = 10;
const strings = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === "string");

const isChoice = (v: unknown): v is HobbitChoice =>
  isRecord(v) &&
  typeof v.id === "string" &&
  typeof v.title === "string" &&
  typeof v.value === "string" &&
  (v.subtitle === undefined || typeof v.subtitle === "string") &&
  (v.image === undefined || isDoubanImageUrl(v.image));
const isValues = (v: unknown): v is HobbitValues =>
  isRecord(v) &&
  Object.entries(v).every(
    ([key, row]) =>
      /^[a-z][a-z_0-9]*$/u.test(key) &&
      (typeof row === "string" || (Array.isArray(row) && row.every(isChoice)))
  );
const readHobbit = (value: unknown): DiscussionDraft["hobbit"] => {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    !/^\d+$/u.test(value.id) ||
    typeof value.title !== "string" ||
    !value.title.trim()
  ) {
    return;
  }
  const { id, title, sectionId, icon, count, values } = value;
  return {
    ...(isDoubanImageUrl(icon) ? { icon } : {}),
    ...(typeof count === "number" ? { count } : {}),
    ...(isValues(values) ? { values } : {}),
    ...(typeof value.city === "string" ? { city: value.city } : {}),
    id,
    title,
    ...(typeof sectionId === "string" && /^\d+$/u.test(sectionId)
      ? { sectionId }
      : {}),
  };
};
const readLocal = (key: string): LocalDraft | undefined => {
  const raw = localStorage.getItem(key);
  if (!raw) {
    return;
  }
  const data: unknown = JSON.parse(raw);
  if (isRecord(data)) {
    const {
      title,
      content,
      updated,
      episode,
      tab,
      tags,
      anthologyId,
      original,
      sendStatus,
      explanations,
      id,
    } = data;
    const blocks = readDiscussionBlocks(content);
    if (
      blocks &&
      typeof title === "string" &&
      typeof updated === "string" &&
      typeof episode === "string" &&
      typeof tab === "string" &&
      strings(tags) &&
      typeof anthologyId === "string" &&
      typeof original === "boolean" &&
      typeof sendStatus === "boolean" &&
      (data.visibility === undefined ||
        data.visibility === "private" ||
        data.visibility === "following" ||
        data.visibility === "public") &&
      strings(explanations)
    ) {
      return {
        raw,
        updated,
        id: typeof id === "string" || typeof id === "number" ? id : undefined,
        doc: {
          title,
          blocks,
          episode,
          tab,
          tags,
          anthologyId,
          hobbit: readHobbit(data.hobbit),
          ...(data.visibility && { visibility: data.visibility }),
          original,
          sendStatus,
          explanations,
        },
      };
    }
  }
  throw new Error("本地草稿格式异常");
};

const belongsToTarget = (
  draft: CloudDraft | FullDraft,
  session: DiscussionComposeSession
) => {
  const props = "draft_props" in draft ? draft.draft_props : draft;
  const group =
    ("group_id" in props ? props.group_id : undefined) ??
    draft.group?.id ??
    (isRecord(props.group) ? props.group.id : undefined);
  return (
    props.subtype === composeSubtype[session.kind] &&
    (session.kind === "group" ? String(group) === session.id : !group)
  );
};
const hasDraftContent = (doc: DiscussionDraft) =>
  Boolean(doc.title.trim()) ||
  doc.blocks.some((block) =>
    "html" in block
      ? Boolean(block.html.replaceAll(/<[^>]*>|&nbsp;|\s|\u200B/giu, ""))
      : block.type !== "separator"
  );
const fromCloud = (
  draft: FullDraft,
  session: DiscussionComposeSession
): DiscussionDraft | undefined => {
  const props = draft.draft_props;
  const blocks = readDiscussionBlocks(props.content);
  if (!blocks || props.image_layout === "horizontal") {
    return;
  }
  const ids = Array.isArray(props.topic_tag_ids)
    ? props.topic_tag_ids.map(String)
    : [];
  return {
    title: typeof props.title === "string" ? props.title : "",
    blocks,
    episode:
      session.episodes.find((option) => ids.includes(option.id))?.id ?? "",
    tab: session.tabs.find((option) => ids.includes(option.id))?.id ?? "",
    tags: [],
    anthologyId: "",
    hobbit: undefined,
    ...(session.kind === "note" && { visibility: "private" as const }),
    original: false,
    sendStatus: true,
    explanations: [],
  };
};

const draftContent = (doc: DiscussionDraft) => {
  const blocks = doc.blocks.filter(
    (block) =>
      block.type !== "image" ||
      (block.status === "done" &&
        block.photoId &&
        !block.src.startsWith("blob:"))
  );
  const content = serializeDiscussionBlocks(blocks);
  // Native media metadata can contain transient upload fields.
  const clean: object = JSON.parse(
    JSON.stringify(content, (key, value: unknown) =>
      /token|^ck$/iu.test(key) ||
      (typeof value === "string" && key !== "text" && /^blob:/iu.test(value))
        ? undefined
        : value
    )
  );
  return clean;
};

type DraftState = {
  local: LocalDraft | undefined;
  localError: string;
  open: boolean;
  page: Page | undefined;
  start: number;
  error: string;
  loading: boolean;
  reading?: DraftId | undefined;
  retryDraft?: DraftId | undefined;
  saving: boolean;
  creating: boolean;
  retryCreate: boolean | undefined;
  confirmError: string;
  confirm: Confirmation | undefined;
  baseline: string | undefined;
};
const initialState: DraftState = {
  local: undefined,
  localError: "",
  open: false,
  page: undefined,
  start: 0,
  error: "",
  loading: false,
  saving: false,
  creating: false,
  retryCreate: undefined,
  confirmError: "",
  confirm: undefined,
  baseline: undefined,
};
type Update = (patch: Partial<DraftState>) => void;
const createDraftSession = (key: string, userId: string, update: Update) => {
  const operations: {
    active: DraftId | undefined;
    request?: AbortController;
    mutation: AbortController | undefined;
  } = { active: undefined, mutation: undefined };
  let timer: number | undefined;
  let latest: string | undefined;
  let currentDoc: DiscussionDraft | undefined;
  let retryWrite = false;
  const persist = (value: DiscussionDraft, id?: DraftId) => {
    if (!userId) {
      return;
    }
    try {
      const {
        title,
        episode,
        tab,
        tags,
        anthologyId,
        original,
        sendStatus,
        explanations,
      } = value;
      const updated = new Date().toLocaleString();
      const content = draftContent(value);
      const blocks = readDiscussionBlocks(content);
      if (!blocks) {
        throw new Error("无法保存正文");
      }
      const raw = JSON.stringify({
        title,
        episode,
        tab,
        tags,
        anthologyId,
        original,
        sendStatus,
        explanations,
        hobbit: value.hobbit,
        visibility: value.visibility,
        content,
        updated,
        id,
      });
      localStorage.setItem(key, raw);
      retryWrite = false;
      update({
        local: { raw, doc: { ...value, blocks }, updated, id },
        localError: "",
      });
    } catch {
      retryWrite = true;
      update({ localError: "本地草稿保存失败，请检查浏览器存储空间" });
    }
  };

  const read = () => {
    try {
      update({ local: userId ? readLocal(key) : undefined, localError: "" });
    } catch {
      update({ local: undefined, localError: "无法读取本地草稿" });
    }
  };
  const mount = () => {
    update(initialState);
    read();
    return () => {
      window.clearTimeout(timer);
      operations.request?.abort();
      operations.mutation?.abort();
    };
  };
  const observe = (doc: DiscussionDraft, snapshot: string) => {
    if (latest === snapshot) {
      return;
    }
    if (latest === undefined) {
      update({ baseline: snapshot });
    } else {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => persist(doc, operations.active), 600);
    }
    latest = snapshot;
    currentDoc = doc;
  };
  return {
    mount,
    read,
    retryLocal: () =>
      retryWrite && currentDoc
        ? persist(currentDoc, operations.active)
        : read(),
    observe,
    persist,
    operations,
    get latest() {
      return latest;
    },
    persistCurrent() {
      window.clearTimeout(timer);
      if (currentDoc) {
        persist(currentDoc, operations.active);
      }
    },
    reset: (next: DiscussionDraft) => {
      currentDoc = next;
      latest = JSON.stringify(next);
    },
    stopTimer: () => window.clearTimeout(timer),
  };
};
const draftTitle = (draft: CloudDraft) =>
  String(draft.title || draft.abstract || "未命名草稿");
const confirmationCopy = (choice: Confirmation) => {
  if (choice.action === "restore") {
    return {
      title: "恢复草稿",
      message: "恢复草稿将替换当前内容和设置，确定继续？",
    };
  }
  if (choice.action === "local") {
    return {
      title: "删除本地草稿",
      message: "仅删除本地副本，当前编辑内容和豆瓣草稿会保留。",
    };
  }
  return {
    title: "删除豆瓣草稿",
    message: `确定删除豆瓣草稿「${draftTitle(choice.draft)}」？删除后无法恢复。`,
  };
};
const DraftList = ({
  state,
  session,
  busy,
  active,
  read,
  load,
  update,
  retry,
  retryLocal,
}: {
  state: DraftState;
  session: DiscussionComposeSession;
  busy: boolean;
  active: DraftId | undefined;
  read: (id: DraftId) => Promise<void>;
  load: (offset: number) => Promise<void>;
  update: Update;
  retry: () => void;
  retryLocal: () => void;
}) => {
  const { local, localError, error, page, start, loading } = state;
  return (
    <div class="atv-studio-library-body">
      {localError && (
        <LibraryState
          kind="draft"
          phase="error"
          message={localError}
          onRetry={retryLocal}
        />
      )}
      {local && (
        <LibraryRow
          kind="local"
          title={local.doc.title || "未命名草稿"}
          detail={`本地草稿 · ${local.updated}`}
          selected={false}
          disabled={busy}
          busy={false}
          onSelect={() =>
            update({
              // Local storage alone cannot authorize updating or deleting a cloud note.
              confirm: {
                action: "restore",
                doc: local.doc,
                id: session.kind === "note" ? undefined : local.id,
              },
            })
          }
          deleteLabel="删除本地草稿"
          onDelete={
            busy
              ? undefined
              : () => update({ confirm: { action: "local", draft: local } })
          }
        />
      )}
      {error && (
        <LibraryState
          kind="draft"
          phase="error"
          message={error}
          onRetry={retry}
        />
      )}
      {loading && <LibraryState kind="draft" phase="loading" onRetry={retry} />}
      {!error && page?.total === 0 && (
        <LibraryState kind="draft" phase="empty" onRetry={retry} />
      )}
      {!!page?.drafts.length && (
        <p class="atv-library-note">
          {session.kind === "note" ? (
            "仅可恢复日记。豆瓣草稿不含话题、文集和发布设置，恢复后默认为私密。"
          ) : (
            <>
              {session.kind === "forum"
                ? "包含所有条目的讨论草稿，请核对条目。"
                : "仅可恢复当前小组的草稿。"}
              豆瓣草稿不含话题、文集、小事和发布设置。
            </>
          )}
        </p>
      )}
      {page?.drafts.map((draft) => {
        const available = belongsToTarget(draft, session);
        const title = draftTitle(draft);
        return (
          <LibraryRow
            key={draft.id}
            title={title}
            kind="draft"
            detail={
              available
                ? (draft.update_time ?? draft.create_time ?? "豆瓣草稿")
                : draft.group?.name || "其他发布位置"
            }
            selected={active === draft.id}
            disabled={busy || !available}
            busy={state.reading === draft.id}
            onSelect={() => read(draft.id)}
            deleteLabel={`删除草稿「${title}」`}
            onDelete={
              available && !busy
                ? () => update({ confirm: { action: "delete", draft } })
                : undefined
            }
          />
        );
      })}
      {page && page.total > PAGE_SIZE && (
        <div class="atv-library-pagination">
          <button
            class="atv-rc-btn-ghost is-compact"
            disabled={busy || !start}
            onClick={() => load(start - PAGE_SIZE)}
            type="button"
          >
            上一页
          </button>
          <small>
            {start / PAGE_SIZE + 1} / {Math.ceil(page.total / PAGE_SIZE)}
          </small>
          <button
            class="atv-rc-btn-ghost is-compact"
            disabled={busy || start + PAGE_SIZE >= page.total}
            onClick={() => load(start + PAGE_SIZE)}
            type="button"
          >
            下一页
          </button>
        </div>
      )}
    </div>
  );
};
const draftControls = (
  { session, userId, doc, onRestore, disabled }: DraftInput,
  key: string,
  snapshot: string,
  state: DraftState,
  update: Update,
  scope: ReturnType<typeof createDraftSession>
) => {
  const { local, localError, open, page, start, saving, confirm, baseline } =
    state;
  const { operations, persist } = scope;
  const dirty = baseline !== undefined && snapshot !== baseline;
  const closeOverlay = () => {
    if (!open) {
      return false;
    }
    if (operations.mutation) {
      return true;
    }
    if (confirm) {
      update({ confirm: undefined, confirmError: "" });
    } else {
      operations.request?.abort();
      update({ open: false, reading: undefined });
    }
    return true;
  };

  const clear = (next?: DiscussionDraft) => {
    scope.stopTimer();
    if (next) {
      scope.reset(next);
    }
    operations.mutation?.abort();
    operations.request?.abort();
    operations.mutation = undefined;
    operations.active = undefined;
    update({
      saving: false,
      open: false,
      confirm: undefined,
      baseline: next ? JSON.stringify(next) : snapshot,
      creating: false,
      confirmError: "",
    });
    try {
      if (userId) {
        localStorage.removeItem(key);
      }
      update({ local: undefined, localError: "" });
    } catch {
      update({ localError: "无法清除本地草稿" });
    }
  };

  const load = async (offset: number) => {
    operations.request?.abort();
    const controller = new AbortController();
    operations.request = controller;
    update({
      start: offset,
      retryDraft: undefined,
      reading: undefined,
      loading: true,
      error: "",
      retryCreate: undefined,
      page: undefined,
    });
    try {
      const result = await listDiscussionDrafts(
        { ck: session.ck, start: offset, count: PAGE_SIZE },
        controller.signal
      );
      if (!controller.signal.aborted) {
        update({ page: result });
      }
    } catch {
      if (!controller.signal.aborted) {
        update({ error: "获取豆瓣草稿失败" });
      }
    } finally {
      if (!controller.signal.aborted) {
        update({ loading: false });
      }
    }
  };

  const read = async (id: DraftId) => {
    operations.request?.abort();
    const controller = new AbortController();
    operations.request = controller;
    update({ reading: id, retryDraft: undefined, error: "" });
    try {
      const draft = await getDiscussionDraft(
        { ck: session.ck, id },
        controller.signal
      );
      if (controller.signal.aborted) {
        return;
      }
      const restored = belongsToTarget(draft, session)
        ? fromCloud(draft, session)
        : undefined;
      if (restored) {
        update({
          confirm: { action: "restore", doc: restored, id },
          reading: undefined,
        });
      } else {
        update({
          error: "暂不支持此草稿格式，请在豆瓣原生编辑器中打开",
          reading: undefined,
        });
      }
    } catch {
      if (!controller.signal.aborted) {
        update({
          error: "获取草稿正文失败",
          reading: undefined,
          retryDraft: id,
        });
      }
    }
  };
  const showError = (message: string, retryCreate: boolean) => {
    operations.request?.abort();
    update({ loading: false });
    if (!open) {
      update({ page: undefined, start: 0 });
    }
    update({
      open: true,
      error: message,
      retryCreate,
      retryDraft: undefined,
      reading: undefined,
    });
  };

  const save = async (create = false): Promise<boolean> => {
    if (
      disabled ||
      operations.mutation ||
      confirm ||
      (create && !hasDraftContent(doc))
    ) {
      return false;
    }
    if (
      doc.blocks.some(
        (block) =>
          block.type === "image" &&
          (block.status !== "done" ||
            !block.photoId ||
            block.src.startsWith("blob:"))
      )
    ) {
      showError("请先完成图片上传或移除失败的图片", create);
      return false;
    }
    const controller = new AbortController();
    operations.mutation = controller;
    update({ saving: true, creating: create, error: "" });
    try {
      const group = session.kind === "group";
      const imageIds = [
        ...new Set(
          doc.blocks.flatMap((block) =>
            block.type === "image" && block.photoId ? [block.photoId] : []
          )
        ),
      ];
      const saved = await saveDiscussionDraft(
        {
          ck: session.ck,
          ...(!create && operations.active !== undefined
            ? { id: operations.active }
            : {}),
          draftProps: {
            title: doc.title,
            content: draftContent(doc),
            image_ids: imageIds,
            image_layout: imageIds.length ? "vertical" : undefined,
            subtype: composeSubtype[session.kind],
            group_id: group ? session.id : undefined,
            topic_tag_ids: [doc.episode, group ? doc.tab : ""].filter(Boolean),
          },
        },
        controller.signal
      );
      if (controller.signal.aborted) {
        return false;
      }
      operations.active = saved.id;
      update({ baseline: snapshot });
      const current = scope.latest === snapshot;
      scope.persistCurrent();
      if (open) {
        void load(0);
      }
      return current;
    } catch {
      if (!controller.signal.aborted) {
        showError("豆瓣草稿保存失败，请重试", create);
      }
      return false;
    } finally {
      if (!controller.signal.aborted) {
        operations.mutation = undefined;
        update({ saving: false, creating: false });
      }
    }
  };

  const remove = async (id: DraftId) => {
    if (disabled || operations.mutation) {
      return;
    }
    const controller = new AbortController();
    operations.mutation = controller;
    update({ saving: true, confirmError: "" });
    try {
      await deleteDiscussionDraft({ ck: session.ck, id }, controller.signal);
      if (controller.signal.aborted) {
        return;
      }
      if (operations.active === id) {
        operations.active = undefined;
        scope.persistCurrent();
      } else if (local?.id === id) {
        persist(local.doc);
      }
      update({ confirm: undefined });
      void load(
        page?.drafts.length === 1 ? Math.max(0, start - PAGE_SIZE) : start
      );
    } catch {
      if (!controller.signal.aborted) {
        update({ confirmError: "删除豆瓣草稿失败，请重试" });
      }
    } finally {
      if (!controller.signal.aborted) {
        operations.mutation = undefined;
        update({ saving: false });
      }
    }
  };

  const apply = (choice: Confirmation) => {
    if (choice.action === "local") {
      try {
        if (localStorage.getItem(key) !== choice.draft.raw) {
          scope.read();
          update({ confirmError: "本地草稿已变化，请取消后重新选择" });
          return;
        }
        localStorage.removeItem(key);
        scope.stopTimer();
        update({
          local: undefined,
          localError: "",
          confirm: undefined,
          confirmError: "",
        });
      } catch {
        update({ confirmError: "删除本地草稿失败，请重试" });
      }
      return;
    }
    if (choice.action === "delete") {
      void remove(choice.draft.id);
      return;
    }
    scope.stopTimer();
    operations.active = choice.id;
    update({
      baseline: JSON.stringify(choice.doc),
      open: false,
      confirm: undefined,
    });
    onRestore(choice.doc);
    operations.request?.abort();
  };

  const busy = disabled || saving || state.reading !== undefined;
  const retry = () => {
    if (state.retryDraft !== undefined) {
      return read(state.retryDraft);
    }
    return state.retryCreate === undefined
      ? load(start)
      : save(state.retryCreate);
  };
  const button: ComponentChildren = (
    <>
      {session.kind === "note" && (
        <button
          class="atv-rc-icon-btn"
          type="button"
          aria-label="保存草稿"
          title="保存草稿（Ctrl / ⌘ + S）"
          disabled={busy || !hasDraftContent(doc)}
          onClick={() => save()}
        >
          <svg
            aria-hidden="true"
            width="17"
            height="17"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path d="M5 3h11l5 5v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z" />
            <path d="M7 3v6h9V3M7 21v-8h10v8" />
          </svg>
        </button>
      )}
      <button
        aria-expanded={open}
        aria-label="打开草稿箱"
        data-draft-trigger=""
        class={`atv-rc-icon-btn${open ? " is-active" : ""}`}
        disabled={busy}
        onClick={() => {
          if (!closeOverlay()) {
            update({ open: true });
            void load(0);
          }
        }}
        title={localError || (local ? "草稿箱 · 已有本地草稿" : "草稿箱")}
        type="button"
      >
        <BusyButtonContent busy={saving && !open} busyLabel="正在处理草稿">
          <svg
            aria-hidden="true"
            fill="none"
            height="16"
            stroke="currentColor"
            stroke-linejoin="round"
            stroke-width="1.5"
            viewBox="0 0 18 18"
            width="16"
          >
            <path d="M2 11 4 3h10l2 8v4H2zM2 11h4l1 2h4l1-2h4M6 6h6M6 8.5h4" />
          </svg>
        </BusyButtonContent>
        {localError ? "!" : local && <span class="atv-discussion-draft-dot" />}
      </button>
    </>
  );
  const overlay: ComponentChildren = open && (
    <section
      aria-label="草稿箱"
      class="atv-rc-popover atv-rc-settings-popover atv-discussion-drafts atv-studio-library"
    >
      <LibraryHeader
        title="草稿箱"
        count={page?.total}
        createLabel="存新草稿"
        onCreate={() => save(true)}
        onClose={closeOverlay}
        busy={busy || !!confirm || !hasDraftContent(doc)}
        creating={state.creating}
      />
      {confirm ? (
        <LibraryConfirm
          {...confirmationCopy(confirm)}
          confirmLabel={confirm.action === "restore" ? "确认恢复" : "确认删除"}
          danger={confirm.action !== "restore"}
          busy={busy}
          error={state.confirmError}
          onCancel={closeOverlay}
          onConfirm={() => apply(confirm)}
        />
      ) : (
        <DraftList
          state={state}
          session={session}
          busy={busy}
          active={operations.active}
          load={load}
          update={update}
          retryLocal={scope.retryLocal}
          read={read}
          retry={retry}
        />
      )}
    </section>
  );
  return {
    button,
    overlay,
    dirty,
    saving,
    save: () => save(),
    published: () => {
      const id = operations.active;
      clear();
      if (session.kind === "note" && id !== undefined) {
        void deleteDiscussionDraft({ ck: session.ck, id }).catch(() => {
          // The note is published. Leave the cloud copy for manual cleanup.
        });
      }
    },
    clear,
    closeOverlay,
  };
};

const readyForNoteAutosave = (
  doc: DiscussionDraft,
  active: DraftId | undefined
) => {
  let images = 0;
  let words = 0;
  for (const block of doc.blocks) {
    if (block.type === "image") {
      if (block.status !== "done" || !block.photoId) {
        return false;
      }
      images += 1;
    } else if ("html" in block) {
      words += plainTextOfHtml(block.html).replaceAll(/\s/gu, "").length;
    }
  }
  return active === undefined ? words > 50 || images > 2 : hasDraftContent(doc);
};
const useDiscussionDrafts = (input: DraftInput) => {
  const { userId, session, doc } = input;
  const key = `atv:discussion-draft:${encodeURIComponent(userId)}:${session.kind}:${session.id}`;
  const [state, update] = useReducer(
    (current: DraftState, patch: Partial<DraftState>) => ({
      ...current,
      ...patch,
    }),
    initialState
  );
  const scope = useMemo(
    () => createDraftSession(key, userId, update),
    [key, userId, update]
  );
  const snapshot = JSON.stringify(doc);
  useLayoutEffect(() => scope.mount(), [scope]);
  useLayoutEffect(() => scope.observe(doc, snapshot), [scope, doc, snapshot]);
  const controls = draftControls(input, key, snapshot, state, update, scope);
  const saveRef = useRef(controls.save);
  useLayoutEffect(() => {
    saveRef.current = controls.save;
  });
  const auto =
    session.kind === "note" &&
    controls.dirty &&
    !state.open &&
    !state.saving &&
    !input.disabled;
  useLayoutEffect(() => {
    if (!auto || !readyForNoteAutosave(doc, scope.operations.active)) {
      return;
    }
    const timer = window.setTimeout(() => {
      void saveRef.current();
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [auto, doc, scope]);
  return controls;
};
export { useDiscussionDrafts };
export type { DiscussionDraft };
