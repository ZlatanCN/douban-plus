import type { TargetedDragEvent } from "preact";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";

import { BusyButtonContent } from "@/shared/components/common/loading-spinner";

import {
  loadLayout,
  moveLayoutModule,
  restoreLayout,
  saveLayout,
  serializeLayout,
  SIDES,
  swapLayoutModules,
} from "./layout";
import type { DropTarget, Layout, Side } from "./layout";

type LayoutSettingsPanelProps = {
  doc: Document;
  profileHref: string;
  onProfileChanged: () => void;
  report: (message: string, error?: boolean) => void;
};

type Move = "up" | "down" | Side;
type DragSource = { id: string; side: Side; verticalOnly: boolean };
type LayoutState = { saved: Layout; draft: Layout };

const COLUMN_TITLES = {
  left: "左侧主栏（大卡展示）",
  right: "右侧辅栏（紧凑列表）",
};

const MOVE_PATHS: Record<Move, string> = {
  down: "m4 6 4 4 4-4",
  left: "M13 8H4m0 0 3-3M4 8l3 3",
  right: "M3 8h9m0 0-3-3m3 3-3 3",
  up: "m4 10 4-4 4 4",
};

const Grip = () => (
  <svg
    aria-hidden="true"
    width="14"
    height="14"
    viewBox="0 0 16 16"
    fill="currentColor"
  >
    <circle cx="5.5" cy="4" r="1.2" />
    <circle cx="10.5" cy="4" r="1.2" />
    <circle cx="5.5" cy="8" r="1.2" />
    <circle cx="10.5" cy="8" r="1.2" />
    <circle cx="5.5" cy="12" r="1.2" />
    <circle cx="10.5" cy="12" r="1.2" />
  </svg>
);

const MoveButton = ({
  direction,
  label,
  title,
  disabled,
  onClick,
}: {
  direction: Move;
  label: string;
  title: string;
  disabled: boolean;
  onClick: () => void;
}) => (
  <button
    aria-label={label}
    class="atv-layout-move"
    data-move={direction}
    disabled={disabled}
    onClick={onClick}
    title={title}
    type="button"
  >
    <svg
      aria-hidden="true"
      width="13"
      height="13"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      stroke-width="1.7"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <path d={MOVE_PATHS[direction]} />
    </svg>
  </button>
);

const getDropTarget = (
  event: TargetedDragEvent<HTMLDivElement>,
  side: Side
): DropTarget => {
  for (const row of event.currentTarget.querySelectorAll<HTMLElement>(
    "[data-layout-id]"
  )) {
    const rect = row.getBoundingClientRect();
    if (event.clientY <= rect.bottom) {
      return {
        after: event.clientY > rect.top + rect.height / 2,
        anchor: row.dataset.layoutId ?? "",
        side,
      };
    }
  }
  return { side };
};

const LayoutSettingsPanel = ({
  doc,
  profileHref,
  onProfileChanged,
  report,
}: LayoutSettingsPanelProps) => {
  const [state, setState] = useState<LayoutState | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [showEmpty, setShowEmpty] = useState(false);
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [pending, setPending] = useState<"save" | "restore" | null>(null);
  const [drag, setDrag] = useState<DragSource | null>(null);
  const [drop, setDrop] = useState<DropTarget | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const board = useRef<HTMLDivElement>(null);
  const restoreButton = useRef<HTMLButtonElement>(null);
  const confirmButton = useRef<HTMLButtonElement>(null);
  const focusMove = useRef<{ id: string; direction: Move } | undefined>(
    undefined
  );
  const focusRestore = useRef(false);
  const writing = useRef(false);
  const mounted = useRef(false);

  useEffect(() => {
    // eslint-disable-next-line react/immutability -- Track whether the panel can receive write results.
    mounted.current = true;
    return () => {
      // eslint-disable-next-line react/immutability -- Ignore results once the panel closes.
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setState(null);
    setLoadFailed(false);
    const read = async () => {
      try {
        const layout = await loadLayout(profileHref, controller.signal);
        if (!controller.signal.aborted) {
          setState({ draft: layout, saved: layout });
        }
      } catch {
        if (!controller.signal.aborted) {
          setLoadFailed(true);
        }
      }
    };
    read();
    return () => controller.abort();
  }, [profileHref, loadAttempt]);

  // eslint-disable-next-line react/immutability -- Consume the focus request after the reordered row commits.
  useLayoutEffect(() => {
    const move = focusMove.current;
    if (!move) {
      return;
    }
    // eslint-disable-next-line react/immutability -- Focus requests are consumed once.
    focusMove.current = undefined;
    const rows =
      board.current?.querySelectorAll<HTMLElement>("[data-layout-id]");
    const row =
      rows && [...rows].find((item) => item.dataset.layoutId === move.id);
    const button =
      row?.querySelector<HTMLButtonElement>(
        `button[data-move="${move.direction}"]:not([disabled])`
      ) ?? row?.querySelector<HTMLButtonElement>("button:not([disabled])");
    (button ?? row)?.focus();
  }, [state]);

  // eslint-disable-next-line react/immutability -- Restore focus after the confirmation closes.
  useLayoutEffect(() => {
    if (confirmRestore && !pending) {
      confirmButton.current?.focus();
    } else if (focusRestore.current && !pending) {
      // eslint-disable-next-line react/immutability -- Focus requests are consumed once.
      focusRestore.current = false;
      restoreButton.current?.focus();
    }
  }, [confirmRestore, pending]);

  if (!state) {
    return loadFailed ? (
      <div class="atv-layout-load">
        <output>无法读取豆瓣主页布局。</output>
        <button
          class="atv-people-pill-btn is-ghost is-compact"
          onClick={() => setLoadAttempt(loadAttempt + 1)}
          type="button"
        >
          重试
        </button>
      </div>
    ) : (
      <div aria-busy="true" class="atv-layout-panel">
        <output class="atv-sr-only">正在读取页面布局</output>
        <div aria-hidden="true" class="atv-layout-group">
          <span class="atv-skeleton-block atv-settings-skeleton-title" />
          <div class="atv-layout-board">
            <div class="atv-layout-column">
              <div class="atv-layout-list">
                {[0, 1, 2, 3].map((tile) => (
                  <span
                    class="atv-skeleton-block atv-settings-skeleton-tile"
                    key={tile}
                  />
                ))}
              </div>
            </div>
            <div class="atv-layout-column">
              <div class="atv-layout-list">
                {[0, 1].map((tile) => (
                  <span
                    class="atv-skeleton-block atv-settings-skeleton-tile"
                    key={tile}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const { draft, saved } = state;
  const busy = pending !== null;
  const dirty = serializeLayout(draft) !== serializeLayout(saved);
  const total = draft.left.length + draft.right.length;
  const hasEmpty = [...draft.left, ...draft.right].some((item) => item.empty);
  const stopDragging = () => {
    setDrag(null);
    setDrop(null);
  };
  const changeDraft = (next: Layout, side: Side, id: string) => {
    if (serializeLayout(next) === serializeLayout(draft)) {
      return;
    }
    const index = next[side]
      .filter((item) => showEmpty || !item.empty)
      .findIndex((item) => item.id === id);
    const label = next[side].find((item) => item.id === id)?.label;
    setAnnouncement(
      `${label}已移至${side === "left" ? "左侧主栏" : "右侧辅栏"}第 ${index + 1} 项`
    );
    setState({ draft: next, saved });
  };

  const persist = async (action: "save" | "restore") => {
    if (writing.current) {
      return;
    }
    // eslint-disable-next-line react/immutability -- Lock the write before another event can submit.
    writing.current = true;
    stopDragging();
    setPending(action);
    const confirmed = await (
      action === "save"
        ? saveLayout(doc, profileHref, draft)
        : restoreLayout(doc, profileHref)
    ).catch(() => null);
    // eslint-disable-next-line react/immutability -- Release the write lock after the request settles.
    writing.current = false;
    if (!mounted.current) {
      return;
    }
    setPending(null);
    setConfirmRestore(false);
    if (confirmed) {
      setState({ draft: confirmed, saved: confirmed });
      report(action === "save" ? "已保存页面布局" : "已恢复豆瓣初始页面布局");
      onProfileChanged();
    } else {
      report(
        action === "save"
          ? "未能确认保存，已保留布局草稿"
          : "恢复初始布局失败，请重试",
        true
      );
    }
  };

  return (
    <>
      <div class="atv-layout-panel">
        <section class="atv-layout-group">
          <header class="atv-layout-heading">
            <h3 class="atv-settings-group-title">自定义左右双栏顺序</h3>
            {hasEmpty && (
              <button
                class="atv-layout-visibility"
                disabled={busy}
                onClick={() => setShowEmpty(!showEmpty)}
                type="button"
              >
                {showEmpty ? "隐藏空模块" : `显示全部 ${total} 个模块`}
              </button>
            )}
          </header>
          <div class="atv-layout-board" ref={board}>
            {SIDES.map((side) => {
              const items = draft[side].filter(
                (item) => showEmpty || !item.empty
              );
              const otherSide = side === "left" ? "right" : "left";
              const moveTitle = side === "left" ? "移至右侧栏" : "移至左侧主栏";
              const isTarget = drop?.side === side;
              const canDrop =
                drag && (!drag.verticalOnly || drag.side === side) && !busy;
              return (
                <div
                  class={`atv-layout-column${isTarget ? " is-drop-target" : ""}`}
                  key={side}
                  onDragLeave={(event) => {
                    if (
                      isTarget &&
                      !event.currentTarget.contains(
                        event.relatedTarget as Node | null
                      )
                    ) {
                      setDrop(null);
                    }
                  }}
                  onDragOver={(event) => {
                    if (!canDrop) {
                      return;
                    }
                    event.preventDefault();
                    if (event.dataTransfer) {
                      event.dataTransfer.dropEffect = "move";
                    }
                    const target = getDropTarget(event, side);
                    if (
                      drop?.side !== side ||
                      drop.anchor !== target.anchor ||
                      drop.after !== target.after
                    ) {
                      setDrop(target);
                    }
                  }}
                  onDrop={(event) => {
                    if (!(canDrop && drag)) {
                      return;
                    }
                    event.preventDefault();
                    changeDraft(
                      moveLayoutModule(
                        draft,
                        drag.side,
                        drag.id,
                        getDropTarget(event, side)
                      ),
                      side,
                      drag.id
                    );
                    stopDragging();
                  }}
                >
                  <div class="atv-layout-col-head">
                    <span class="atv-layout-col-title">
                      {COLUMN_TITLES[side]}
                    </span>
                    <span class="atv-layout-col-count">{items.length} 项</span>
                  </div>
                  <ul aria-label={COLUMN_TITLES[side]} class="atv-layout-list">
                    {items.map((item, index) => {
                      const before = items[index - 1];
                      const after = items[index + 1];
                      let marker = "";
                      if (
                        isTarget &&
                        drop.anchor === item.id &&
                        drag?.id !== item.id
                      ) {
                        marker = drop.after
                          ? " is-drop-after"
                          : " is-drop-before";
                      }
                      const move = (
                        direction: Move,
                        targetSide: Side,
                        neighbor?: string
                      ) => {
                        // eslint-disable-next-line react/immutability -- Locate the moved item after it changes columns.
                        focusMove.current = { direction, id: item.id };
                        const next = neighbor
                          ? swapLayoutModules(draft, side, item.id, neighbor)
                          : moveLayoutModule(draft, side, item.id, {
                              side: targetSide,
                            });
                        changeDraft(next, targetSide, item.id);
                      };
                      return (
                        // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- Native drag supplements the row’s keyboard buttons.
                        <li
                          class={`atv-layout-item${item.empty ? " is-empty" : ""}${drag?.id === item.id ? " is-dragging" : ""}${marker}`}
                          data-layout-id={item.id}
                          draggable={!busy}
                          key={item.id}
                          onDragEnd={stopDragging}
                          onDragStart={(event) => {
                            if (
                              busy ||
                              (event.target as Element).closest("button")
                            ) {
                              event.preventDefault();
                              return;
                            }
                            if (event.dataTransfer) {
                              event.dataTransfer.effectAllowed = "move";
                              event.dataTransfer.setData("text/plain", item.id);
                            }
                            setDrag({
                              id: item.id,
                              side,
                              verticalOnly: item.verticalOnly,
                            });
                          }}
                          tabIndex={-1}
                        >
                          <span class="atv-layout-grip">
                            <Grip />
                          </span>
                          <span class="atv-layout-item-label">
                            <span
                              class="atv-layout-item-name"
                              title={item.label}
                            >
                              {item.label}
                            </span>
                            {item.empty && (
                              <span class="atv-layout-item-tag">空</span>
                            )}
                            {item.verticalOnly && (
                              <span class="atv-layout-item-tag">仅限本栏</span>
                            )}
                          </span>
                          <span class="atv-layout-item-tools">
                            <MoveButton
                              direction="up"
                              disabled={busy || !before}
                              label={`上移 ${item.label}`}
                              onClick={() => move("up", side, before?.id)}
                              title="上移"
                            />
                            <MoveButton
                              direction="down"
                              disabled={busy || !after}
                              label={`下移 ${item.label}`}
                              onClick={() => move("down", side, after?.id)}
                              title="下移"
                            />
                            <MoveButton
                              direction={otherSide}
                              disabled={busy || item.verticalOnly}
                              label={`将 ${item.label} ${moveTitle}`}
                              onClick={() => move(otherSide, otherSide)}
                              title={moveTitle}
                            />
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </div>
          <p class="atv-layout-description">
            保存后同步豆瓣原生「我的豆瓣」的双栏布局。Douban Plus
            按固定顺序展示各分区，书影音游的封面或书脊样式将在刷新主页后更新。
          </p>
          <output class="atv-layout-announcement">{announcement}</output>
        </section>

        <section class="atv-layout-restore">
          <div>
            <h3 class="atv-settings-group-title">恢复到初始布局设置</h3>
            <p class="atv-layout-description">
              一键还原为豆瓣默认顺序（日记和评论 / 相册 / 书影音在左栏，豆列 /
              小组在右栏）
            </p>
          </div>
          {confirmRestore ? (
            <div class="atv-layout-actions">
              <button
                aria-busy={pending === "restore"}
                class="atv-people-pill-btn is-compact atv-layout-confirm atv-busy-btn"
                disabled={busy}
                onClick={() => {
                  // eslint-disable-next-line react/immutability -- Return focus when the restore button remounts.
                  focusRestore.current = true;
                  persist("restore");
                }}
                ref={confirmButton}
                type="button"
              >
                <BusyButtonContent
                  busy={pending === "restore"}
                  busyLabel="正在恢复初始布局"
                >
                  确认恢复
                </BusyButtonContent>
              </button>
              <button
                class="atv-people-pill-btn is-ghost is-compact"
                disabled={busy}
                onClick={() => {
                  // eslint-disable-next-line react/immutability -- Return focus when the restore button remounts.
                  focusRestore.current = true;
                  setConfirmRestore(false);
                }}
                type="button"
              >
                取消
              </button>
            </div>
          ) : (
            <button
              class="atv-people-pill-btn is-ghost is-compact"
              disabled={busy}
              onClick={() => setConfirmRestore(true)}
              ref={restoreButton}
              type="button"
            >
              恢复初始布局
            </button>
          )}
        </section>
      </div>
      <footer
        class={`atv-account-settings-dock atv-progress-rail${busy ? " is-loading" : ""}`}
      >
        <output class="atv-settings-status" data-dirty={dirty}>
          {dirty ? "布局顺序已调整，尚未保存" : "已与豆瓣同步"}
        </output>
        <div class="atv-layout-actions">
          {dirty && (
            <button
              class="atv-people-pill-btn is-ghost is-compact"
              disabled={busy}
              onClick={() => {
                stopDragging();
                setState({ draft: saved, saved });
              }}
              type="button"
            >
              撤销
            </button>
          )}
          <button
            aria-busy={pending === "save"}
            class="atv-people-pill-btn is-primary is-compact atv-busy-btn"
            disabled={!dirty || busy || confirmRestore}
            onClick={() => {
              persist("save");
            }}
            type="button"
          >
            <BusyButtonContent
              busy={pending === "save"}
              busyLabel="正在保存页面布局"
            >
              保存更改
            </BusyButtonContent>
          </button>
        </div>
      </footer>
    </>
  );
};

export { LayoutSettingsPanel };
