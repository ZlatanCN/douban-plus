/* eslint-disable complexity -- The form coordinates collection selection, creation and saving. */
import { useEffect, useId, useState } from "preact/hooks";

import { resolveDoulistMembership } from "@/domains/doulist";
import { IconCheck, IconSearch } from "@/shared/components/common/icons";
import {
  BusyButtonContent,
  LoadingSpinner,
} from "@/shared/components/common/loading-spinner";
import { SafeImage } from "@/shared/components/common/safe-image";
import { ModalCloseButton, ModalShell } from "@/shared/components/modal";
import { useModalClose } from "@/shared/components/modal/modal-close-context";

import type { PersonageProfile } from "../domain";
import {
  createPersonageList,
  readPersonageLists,
  setPersonageCollection,
} from "../runtime/personage-social";
import type { PersonageList } from "../runtime/personage-social";

const usePersonageLists = (id: string, query: string) => {
  const [result, setResult] = useState<{
    query: string;
    rows: PersonageList[];
    next: number | null;
    comment?: string;
    startsAtFirstPage: boolean;
  }>();
  const [request, setRequest] = useState({ query, start: 0, retry: 0 });
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    "loading"
  );
  const active = result?.query === query ? result : undefined;
  const start = request.query === query ? request.start : 0;

  useEffect(() => {
    const controller = new AbortController();
    setStatus("loading");
    const timeout = window.setTimeout(
      async () => {
        const page = await readPersonageLists(
          id,
          query,
          start,
          controller.signal
        ).catch(() => null);
        if (controller.signal.aborted) {
          return;
        }
        if (!page) {
          setStatus("error");
          return;
        }
        setResult((previous) => {
          const preceding =
            start > 0 && previous?.query === query && previous.next === start
              ? previous
              : undefined;
          return {
            query,
            rows: preceding ? [...preceding.rows, ...page.lists] : page.lists,
            next: page.nextStart,
            comment: page.comment ?? "",
            startsAtFirstPage:
              start === 0 || Boolean(preceding?.startsAtFirstPage),
          };
        });
        setStatus("ready");
      },
      query && start === 0 ? 220 : 0
    );
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [id, query, request.retry, start]);

  return {
    active,
    status: active || status === "error" ? status : "loading",
    load: (offset: number) => {
      setStatus("loading");
      setRequest((previous) => ({
        query,
        start: offset,
        retry: previous.retry + 1,
      }));
    },
    start,
  };
};

type CollectionContentProps = {
  profile: PersonageProfile;
  titleId: string;
  onCollected: (collected: boolean) => void;
};

const CollectionContent = ({
  profile,
  titleId,
  onCollected,
}: CollectionContentProps) => {
  const close = useModalClose();
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<PersonageList>();
  const [created, setCreated] = useState<PersonageList[]>([]);
  const [changed, setChanged] = useState<Record<string, boolean>>({});
  const [browsed, setBrowsed] = useState<PersonageList[]>([]);
  const [originalReason, setOriginalReason] = useState("");
  const [reason, setReason] = useState<string>();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [isPrivate, setIsPrivate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ error: boolean; text: string }>();
  const query = search.trim();
  const { active, load, start, status } = usePersonageLists(profile.id, query);
  const updateSearch = (value: string) => {
    if (value.trim() !== query) {
      load(0);
    }
    setSearch(value);
  };
  const rows = [
    ...new Map(
      [...(active?.rows ?? []), ...(query ? [] : created)].map((row) => [
        row.id,
        row,
      ])
    ).values(),
  ];
  const membershipFor = (row: PersonageList) =>
    changed[row.id] ??
    browsed.find((item) => item.id === row.id)?.collected ??
    row.collected;
  const removing = selected ? membershipFor(selected) === true : false;

  useEffect(() => {
    if (query || !active) {
      return;
    }
    setBrowsed((previous) => [
      ...new Map(
        [...previous, ...active.rows].map((row) => [row.id, row])
      ).values(),
    ]);
    if (active.comment !== undefined) {
      setOriginalReason(active.comment);
    }
    if (active.rows.some((row) => changed[row.id] ?? row.collected)) {
      onCollected(true);
    }
  }, [active, changed, onCollected, query]);

  const createList = async () => {
    setBusy(true);
    setFeedback(undefined);
    try {
      const list = await createPersonageList(name.trim(), isPrivate);
      setCreated((previous) => [list, ...previous]);
      updateSearch("");
      setSelected(list);
      setCreating(false);
      setName("");
      setIsPrivate(false);
    } catch {
      setFeedback({ error: true, text: "创建豆列失败，请重试" });
    }
    setBusy(false);
  };

  const save = async () => {
    if (!selected) {
      return;
    }
    setBusy(true);
    setFeedback(undefined);
    try {
      await setPersonageCollection(
        profile.id,
        selected.id,
        !removing,
        reason ?? originalReason
      );
      setChanged((previous) => ({ ...previous, [selected.id]: !removing }));
      const complete =
        !query && active?.next === null && active.startsAtFirstPage;
      const evidence = new Map<string, boolean | undefined>([
        ...(complete ? rows : [...browsed, ...rows]).map(
          (row) => [row.id, membershipFor(row)] as const
        ),
        ...Object.entries(changed),
        [selected.id, !removing],
      ]);
      const collected = resolveDoulistMembership(
        [...evidence.values()],
        complete
      );
      if (collected !== undefined) {
        onCollected(collected);
      }
      setSelected(undefined);
      setReason("");
      setFeedback({
        error: false,
        text: removing
          ? `已从「${selected.name}」移除`
          : `已收藏到「${selected.name}」`,
      });
    } catch {
      setFeedback({
        error: true,
        text: removing ? "移除失败，请重试" : "收藏失败，请重试",
      });
    }
    setBusy(false);
  };

  const next = active?.next ?? null;
  let submitLabel = removing ? "移除收藏" : "保存收藏";
  let busySubmitLabel = removing ? "正在移除收藏" : "正在保存收藏";
  if (creating) {
    submitLabel = "创建豆列";
    busySubmitLabel = "正在创建豆列";
  }

  return (
    <>
      <header class="atv-personage-collection-header">
        {profile.portrait ? <SafeImage alt="" src={profile.portrait} /> : null}
        <div>
          <h2 id={titleId}>收藏到豆列</h2>
          <p>{profile.name}</p>
        </div>
        <ModalCloseButton
          ariaLabel="关闭豆列"
          className="atv-personage-collection-close"
          onClick={close}
        />
      </header>
      <form
        class="atv-personage-collection-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (!busy && (creating ? name.trim() : selected)) {
            void (creating ? createList() : save());
          }
        }}
      >
        <div class="atv-personage-collection-body">
          {creating ? (
            <div class="atv-personage-list-create">
              <label>
                豆列名称
                <input
                  autoFocus
                  maxLength={40}
                  onInput={(event) => setName(event.currentTarget.value)}
                  value={name}
                />
              </label>
              <fieldset>
                <legend>可见范围</legend>
                <label>
                  <input
                    checked={!isPrivate}
                    name="list-visibility"
                    onChange={() => setIsPrivate(false)}
                    type="radio"
                  />{" "}
                  所有人可见
                </label>
                <label>
                  <input
                    checked={isPrivate}
                    name="list-visibility"
                    onChange={() => setIsPrivate(true)}
                    type="radio"
                  />{" "}
                  仅自己可见
                </label>
              </fieldset>
            </div>
          ) : (
            <>
              <div class="atv-personage-collection-toolbar">
                <label>
                  <IconSearch width="16" height="16" />
                  <input
                    aria-label="搜索豆列"
                    maxLength={40}
                    onInput={(event) => updateSearch(event.currentTarget.value)}
                    placeholder="搜索豆列"
                    type="search"
                    value={search}
                  />
                </label>
                <button
                  class="atv-personage-action"
                  disabled={busy}
                  onClick={() => {
                    setFeedback(undefined);
                    setCreating(true);
                  }}
                  type="button"
                >
                  新建豆列
                </button>
              </div>
              <fieldset class="atv-personage-list-choices" disabled={busy}>
                <legend class="atv-sr-only">选择豆列</legend>
                {rows.map((row) => (
                  <label class="atv-personage-list-row" key={row.id}>
                    <input
                      checked={selected?.id === row.id}
                      disabled={row.readOnly}
                      name="personage-list"
                      onChange={() => {
                        setFeedback(undefined);
                        setSelected(row);
                      }}
                      type="radio"
                    />
                    <span>
                      {row.name}
                      {row.private ? <small>仅自己可见</small> : null}
                    </span>
                    {membershipFor(row) ? (
                      <span class="atv-personage-list-saved">
                        <IconCheck width="14" height="14" /> 已收藏
                      </span>
                    ) : null}
                  </label>
                ))}
                {status === "loading" ? (
                  <>
                    <output class="atv-sr-only">正在加载豆列…</output>
                    {rows.length ? (
                      <div
                        aria-hidden="true"
                        class="atv-personage-list-loading"
                      >
                        <LoadingSpinner size="inline" />
                      </div>
                    ) : (
                      <div
                        aria-hidden="true"
                        class="atv-personage-list-skeleton"
                      >
                        <div>
                          <span class="atv-skeleton-block atv-personage-list-skeleton-dot" />
                          <span class="atv-skeleton-block atv-personage-list-skeleton-bar" />
                        </div>
                        <div>
                          <span class="atv-skeleton-block atv-personage-list-skeleton-dot" />
                          <span class="atv-skeleton-block atv-personage-list-skeleton-bar" />
                        </div>
                      </div>
                    )}
                  </>
                ) : null}
                {status === "error" ? (
                  <button
                    class="atv-personage-list-more"
                    onClick={() => load(start)}
                    type="button"
                  >
                    加载失败，重试
                  </button>
                ) : null}
                {status === "ready" && !rows.length ? (
                  <p class="atv-personage-list-status">
                    {query ? "没有匹配的豆列" : "还没有豆列"}
                  </p>
                ) : null}
                {status === "ready" && next !== null ? (
                  <button
                    class="atv-personage-list-more"
                    onClick={() => load(next)}
                    type="button"
                  >
                    加载更多
                  </button>
                ) : null}
              </fieldset>
              {removing ? (
                <p class="atv-personage-list-status">
                  从「{selected?.name}」移除此人物
                </p>
              ) : (
                <label class="atv-personage-list-reason">
                  推荐语 <span>选填</span>
                  <textarea
                    onInput={(event) => setReason(event.currentTarget.value)}
                    placeholder="写下收藏的理由"
                    rows={2}
                    value={reason ?? originalReason}
                  />
                </label>
              )}
            </>
          )}
        </div>
        {feedback ? (
          <p
            class="atv-personage-collection-feedback"
            role={feedback.error ? "alert" : "status"}
          >
            {feedback.text}
          </p>
        ) : null}
        <footer class="atv-personage-collection-footer">
          <button
            class="atv-personage-action"
            disabled={busy}
            onClick={() => {
              if (creating) {
                setCreating(false);
                setFeedback(undefined);
              } else {
                close();
              }
            }}
            type="button"
          >
            {creating ? "返回" : "完成"}
          </button>
          <button
            aria-busy={busy}
            class="atv-personage-action is-primary atv-busy-btn"
            disabled={busy || (creating ? !name.trim() : !selected)}
            type="submit"
          >
            <BusyButtonContent busy={busy} busyLabel={busySubmitLabel}>
              {submitLabel}
            </BusyButtonContent>
          </button>
        </footer>
      </form>
    </>
  );
};

const PersonageCollectionModal = ({
  profile,
  onCollected,
  onClose,
}: Omit<CollectionContentProps, "titleId"> & { onClose: () => void }) => {
  const titleId = useId();
  return (
    <ModalShell
      ariaLabelledBy={titleId}
      className="atv-modal-overlay"
      id="atv-personage-collection-modal"
      onClose={onClose}
      surfaceClassName="atv-personage-collection-modal"
    >
      <CollectionContent
        onCollected={onCollected}
        profile={profile}
        titleId={titleId}
      />
    </ModalShell>
  );
};

export { PersonageCollectionModal };
