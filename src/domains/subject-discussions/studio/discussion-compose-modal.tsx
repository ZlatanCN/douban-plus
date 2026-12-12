import {
  useLayoutEffect,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "preact/hooks";

import { fetchSubjectSuggestions } from "@/domains/review-compose/compose-api";
import { plainTextOfHtml } from "@/domains/review-compose/draft-serializer";
import {
  StudioChromeBar,
  StudioHeaderClose,
  StudioPosterThumb,
} from "@/domains/review-compose/studio-chrome";
import {
  LinkInsertDialog,
  SubjectSearchDialog,
} from "@/domains/review-compose/studio-dialogs";
import { IconKeyboard, IconTrash } from "@/domains/review-compose/studio-icons";
import {
  ShortcutsPopover,
  WordStatsPopover,
} from "@/domains/review-compose/studio-popovers";
import {
  createDiscussionTopic,
  createHobbitRecordWriter,
  DiscussionCaptchaError,
  loadDiscussionComposeSession,
  verifyDiscussionCaptcha,
} from "@/domains/subject-discussions/compose-api";
import type { DiscussionComposeSession } from "@/domains/subject-discussions/compose-api";
import { serializeDiscussionBlocks } from "@/domains/subject-discussions/compose-document";
import { serializeHobbitValues } from "@/domains/subject-discussions/hobbit-record";
import { TencentCaptchaFrame } from "@/shared/components/captcha/tencent-captcha-frame";
import type { CaptchaProof } from "@/shared/components/captcha/tencent-captcha-frame";
import {
  BusyButtonContent,
  LoadingSpinner,
} from "@/shared/components/common/loading-spinner";
import { ModalShell } from "@/shared/components/modal";
import { useModalClose } from "@/shared/components/modal/modal-close-context";

import { useDiscussionDrafts } from "./discussion-drafts";
import type { DiscussionDraft } from "./discussion-drafts";
import { DiscussionEditor } from "./discussion-editor";
import {
  DiscussionSettings,
  DiscussionTags,
  DiscussionTarget,
  dismissDiscussionOptions,
} from "./discussion-options";
import {
  discussionStats,
  errorText,
  useDiscussionDocument,
  validationError,
} from "./use-discussion-document";

type DiscussionComposeTarget = {
  title: string;
  poster: string;
  official: boolean;
  rules: string;
  tab: string;
  episode: string;
  episodes: { label: string; value: string }[];
};
type Props = {
  href: string;
  kind: DiscussionComposeSession["kind"];
  sourceId: string;
  target?: DiscussionComposeTarget | undefined;
  onClose: () => void;
  onPublished: (url: string) => void;
  onLoginRequired: (action: string, resume?: () => void) => void;
};
const titleId = "atv-discussion-compose-title";
const initialSession = (
  session: DiscussionComposeSession,
  target: DiscussionComposeTarget
) => {
  const episodes =
    session.episodes.length || session.kind === "group"
      ? session.episodes
      : target.episodes
          .filter((item) => /^[1-9]\d*$/u.test(item.value))
          .map((item) => ({ id: item.value, label: item.label }));
  const episode = episodes.find((item) => item.id === target.episode);
  const tab = session.tabs.find((item) => item.id === target.tab);
  return {
    ...session,
    title: session.title || target.title,
    episodes,
    ...(tab ? { initialTabId: tab.id } : {}),
    ...(episode && session.kind === "forum"
      ? { initialEpisode: Number(episode.id) }
      : {}),
    ...(episode && session.kind === "group"
      ? { initialEpisodeTagId: episode.id }
      : {}),
  };
};
const DiscussionComposeModal = ({
  href,
  kind,
  sourceId,
  onClose,
  onPublished,
  target,
  onLoginRequired,
}: Props) => {
  const [attempt, setAttempt] = useState(0);
  const [session, setSession] = useState<DiscussionComposeSession>();
  const [failure, setFailure] = useState("");
  const [fullscreen, setFullscreen] = useState(false);
  const guard = useMemo(() => {
    let check = () => false;
    return {
      handleRequest: () => check(),
      register: (handler: () => boolean) => {
        check = handler;
      },
    };
  }, []);
  const destination = useMemo(
    () => (session && target ? initialSession(session, target) : session),
    [session, target]
  );
  const label = { group: "小组发言", forum: "发讨论", note: "写日记" }[kind];
  const reload = () => {
    setFailure("");
    setAttempt((n) => n + 1);
  };
  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      try {
        const result = await loadDiscussionComposeSession(
          href,
          kind,
          sourceId,
          controller.signal
        );
        if (!controller.signal.aborted) {
          setSession(result);
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setFailure(errorText(error, "暂时无法打开编辑器"));
        }
      }
    };
    void load();
    return () => controller.abort();
  }, [attempt, href, kind, sourceId]);
  const login = failure.includes("登录");
  return (
    <ModalShell
      ariaLabelledBy={titleId}
      className={`atv-modal-overlay atv-rc-overlay${fullscreen ? " is-fullscreen" : ""}`}
      id="atv-discussion-compose"
      onClose={onClose}
      onRequestClose={guard.handleRequest}
      surfaceClassName="atv-rc-surface atv-dc-surface"
    >
      {destination ? (
        <DiscussionStudio
          fullscreen={fullscreen}
          registerGuard={guard.register}
          label={label}
          onPublished={onPublished}
          onToggleFullscreen={() => setFullscreen(!fullscreen)}
          session={destination}
          target={target}
        />
      ) : (
        <section class="atv-rc-studio atv-dc-initial">
          <div class="atv-rc-top-accent" />
          <div class="atv-rc-chrome">
            <div class="atv-rc-subject">
              {target && <StudioPosterThumb poster={target.poster} />}
              <span class="atv-rc-subject-title" id={titleId}>
                {target?.title || label}
              </span>
            </div>
            <StudioHeaderClose label={`关闭${label}`} />
          </div>
          <div class="atv-dc-state">
            {failure ? (
              <div class="atv-rc-state-card">
                <p role="alert">{failure}</p>
                <button
                  class="atv-rc-btn-primary"
                  onClick={() =>
                    login ? onLoginRequired(label, reload) : reload()
                  }
                  type="button"
                >
                  {login ? "登录豆瓣" : "重试"}
                </button>
              </div>
            ) : (
              <LoadingSpinner />
            )}
          </div>
        </section>
      )}
    </ModalShell>
  );
};
const Outline = ({
  doc,
  rules,
  onChoose,
}: {
  doc: DiscussionDraft;
  rules: string;
  onChoose: (id: string) => void;
}) => {
  const [showRules, setShowRules] = useState(false);
  const headings = doc.blocks.flatMap((block) =>
    "html" in block && block.type.startsWith("h")
      ? [{ id: block.id, text: plainTextOfHtml(block.html), level: block.type }]
      : []
  );
  return (
    <aside aria-label="文档大纲" class="atv-rc-outline-rail">
      <div class="atv-rc-outline-kicker">
        <button
          aria-pressed={!showRules}
          onClick={() => setShowRules(false)}
          type="button"
        >
          大纲
        </button>
        {rules && (
          <button
            aria-pressed={showRules}
            onClick={() => setShowRules(true)}
            type="button"
          >
            小组组规
          </button>
        )}
      </div>
      {showRules ? (
        <div class="atv-dc-rules">{rules}</div>
      ) : (
        <div class="atv-rc-outline-list">
          {headings.map((h) => (
            <button
              class={`atv-rc-outline-item lvl-${h.level}`}
              key={h.id}
              onClick={() => onChoose(h.id)}
              type="button"
            >
              {h.text || "未命名标题"}
            </button>
          ))}
          {!headings.length && (
            <div class="atv-rc-outline-empty">
              添加小标题后，可以在这里跳转到对应段落。
            </div>
          )}
        </div>
      )}
    </aside>
  );
};
type StudioProps = {
  session: DiscussionComposeSession;
  target?: DiscussionComposeTarget | undefined;
  label: string;
  fullscreen: boolean;
  onToggleFullscreen: () => void;
  onPublished: (url: string) => void;
  registerGuard: (handler: () => boolean) => void;
};
const DraftConfirmation = ({
  blocked,
  leave,
  onCancel,
  onDiscard,
  onSave,
  saving,
}: {
  blocked: boolean;
  leave: boolean;
  onCancel: () => void;
  onDiscard: () => void;
  onSave: () => Promise<void>;
  saving: boolean;
}) => (
  <section
    aria-label="确认草稿操作"

    class="atv-rc-submodal"
  >
    <h3 class="atv-rc-submodal-title">
      {leave ? "关闭前保存草稿？" : "清空当前草稿？"}
    </h3>
    <p class="atv-rc-submodal-hint">
      {leave
        ? "放弃更改会移除本地草稿，豆瓣草稿箱中的内容会保留。"
        : "标题、正文和发布设置都会重置。"}
    </p>
    <div class="atv-rc-submodal-actions">
      <button
        class="atv-rc-btn-ghost"
        disabled={blocked}
        onClick={onCancel}
        type="button"
      >
        继续编辑
      </button>
      <button
        class="atv-rc-btn-ghost is-danger"
        disabled={blocked}
        onClick={onDiscard}
        type="button"
      >
        {leave ? "放弃更改" : "清空"}
      </button>
      {leave && (
        <button
          class="atv-rc-btn-primary"
          disabled={blocked}
          onClick={onSave}
          type="button"
        >
          <BusyButtonContent busy={saving} busyLabel="正在保存">
            保存并关闭
          </BusyButtonContent>
        </button>
      )}
    </div>
  </section>
);
const InsertDialog = ({
  model,
}: {
  model: ReturnType<typeof useDiscussionDocument>;
}) => {
  const { insertion } = model;
  return (
    insertion && (
      <div class="atv-rc-submodal-scrim">
        {insertion.kind === "link" ? (
          <LinkInsertDialog
            hasLink={false}
            initialText={insertion.bookmark?.text ?? ""}
            initialUrl=""
            onApply={(text, url) => model.insertLink(text, url)}
            onClose={() => model.closeInsert()}
            onUnlink={() => model.closeInsert()}
          />
        ) : (
          <SubjectSearchDialog
            onClose={() => model.closeInsert()}
            onPick={(item) => model.insertSubject(item)}
            onSearch={fetchSubjectSuggestions}
          />
        )}
      </div>
    )
  );
};
const studioHeader = (
  session: DiscussionComposeSession,
  label: string,
  visibility: DiscussionDraft["visibility"],
  target?: DiscussionComposeTarget
) => ({
  official: target?.official ?? false,
  poster: target?.poster ?? "",
  rules: target?.rules ?? "",
  displayTitle: session.title || label,
  writeLabel:
    session.kind === "note"
      ? {
          public: "公开",
          following: "公开 · 仅我关注的可回复",
          private: "私密",
        }[visibility ?? "public"]
      : label,
});
const DiscussionStudio = ({
  session,
  target,
  label,
  fullscreen,
  onToggleFullscreen,
  onPublished,
  registerGuard,
}: StudioProps) => {
  const close = useModalClose();
  const studio = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLTextAreaElement>(null);
  const model = useDiscussionDocument(session);
  const { doc, insertion } = model;
  const [preview, setPreview] = useState(false);
  const [outline, setOutline] = useState(false);
  const [focus, setFocus] = useState(false);
  const [typing, setTyping] = useState(false);
  const [panel, setPanel] = useState<"stats" | "keys" | "clear" | "leave">();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [captcha, setCaptcha] = useState<DiscussionCaptchaError>();
  const [publishedUrl, setPublishedUrl] = useState("");
  const done = Boolean(publishedUrl);
  const note = session.kind === "note";
  const { rules, ...header } = studioHeader(
    session,
    label,
    doc.visibility,
    target
  );
  const requests = useMemo(() => new Set<AbortController>(), []);
  const typingTimeout = useMemo(() => {
    let id: number | undefined;
    const cancel = () => window.clearTimeout(id);
    return {
      cancel,
      restart: () => {
        cancel();
        id = window.setTimeout(() => setTyping(false), 1100);
      },
    };
  }, []);
  const userId = session.userId ?? "";
  const options = { session, userId, doc, onChange: model.change };
  const [recordWriter, setRecordWriter] = useState(() =>
    createHobbitRecordWriter(session)
  );
  const drafts = useDiscussionDrafts({
    session,
    userId,
    doc,
    onRestore: (next) => {
      setRecordWriter(() => createHobbitRecordWriter(session));
      model.restore(next);
      setError("");
      setPreview(false);
    },
    disabled: busy || done,
  });
  const blocked = busy || drafts.saving;
  const confirm = panel === "clear" || panel === "leave";
  const suspended = Boolean(confirm || insertion || captcha);
  const stats = useMemo(() => discussionStats(doc.blocks), [doc.blocks]);
  const dismiss = () => {
    if (done) {
      onPublished(publishedUrl);
      return true;
    }
    if (blocked) {
      return true;
    }
    if (dismissDiscussionOptions(studio.current) || drafts.closeOverlay()) {
      return true;
    }
    if (insertion) {
      model.closeInsert();
      return true;
    }
    if (captcha) {
      setCaptcha(undefined);
      return true;
    }
    if (panel) {
      setPanel(undefined);
      return true;
    }
    if (preview) {
      setPreview(false);
      return true;
    }
    if (drafts.dirty && !done) {
      setPanel("leave");
      return true;
    }
    return false;
  };
  useLayoutEffect(() => {
    registerGuard(dismiss);
  });
  useEffect(
    () => () => {
      for (const request of requests) {
        request.abort();
      }
      typingTimeout.cancel();
    },
    [requests, typingTimeout]
  );
  useEffect(() => {
    if (!done) {
      return;
    }
    const id = window.setTimeout(() => onPublished(publishedUrl), 1100);
    return () => window.clearTimeout(id);
  }, [done, onPublished, publishedUrl]);

  const publish = async (proof?: CaptchaProof) => {
    if (requests.size || blocked || done) {
      return;
    }
    const invalid = validationError(doc, note ? "日记" : "讨论");
    if (invalid) {
      setError(invalid);
      if (!doc.title.trim()) {
        title.current?.focus();
      }
      return;
    }
    const controller = new AbortController();
    requests.add(controller);
    setBusy(true);
    setError("");
    setCaptcha(undefined);
    setPanel(undefined);
    try {
      if (proof) {
        await verifyDiscussionCaptcha(session, proof, controller.signal);
      }
      const binding = doc.hobbit;
      const recordId = await recordWriter(
        binding?.id,
        serializeHobbitValues(binding?.values ?? {}),
        controller.signal
      );
      controller.signal.throwIfAborted();
      const result = await createDiscussionTopic(
        session,
        {
          title: doc.title.trim(),
          content: serializeDiscussionBlocks(doc.blocks),
          imageIds: doc.blocks.flatMap((block) =>
            block.type === "image" && block.photoId ? [block.photoId] : []
          ),
          imageLayout: "vertical",
          ...(session.kind === "forum"
            ? { episode: Number(doc.episode) }
            : { episodeTagId: doc.episode, tabId: doc.tab }),
          interestTags: doc.tags,
          ...(binding ? { hobbit: { ...binding, recordId } } : {}),
          ...(doc.anthologyId ? { anthologyId: doc.anthologyId } : {}),
          ...(note && { visibility: doc.visibility ?? "public" }),
          original: doc.original,
          sendStatus: doc.sendStatus,
          explanationTypes: doc.explanations,
        },
        controller.signal
      );
      if (!controller.signal.aborted) {
        setPublishedUrl(result.url);
        drafts.published();
      }
    } catch (error_) {
      if (error_ instanceof DiscussionCaptchaError) {
        setCaptcha(error_);
      } else {
        setError(errorText(error_, "发布失败，请稍后重试"));
      }
    }
    requests.delete(controller);
    setBusy(false);
  };
  useLayoutEffect(() => {
    if (!suspended) {
      return;
    }
    const host = studio.current;
    const previous = host?.ownerDocument.activeElement;
    const first = host?.querySelector<HTMLElement>(
      ".atv-rc-submodal-scrim :is(input,button,iframe):not([disabled])"
    );
    first?.focus({ preventScroll: true });
    return () => {
      if (previous instanceof HTMLElement && previous.isConnected) {
        window.requestAnimationFrame(() =>
          previous.focus({ preventScroll: true })
        );
      }
    };
  }, [suspended]);
  useEffect(() => {
    const host = studio.current;
    const outside = (event: PointerEvent) => {
      const { target: element } = event;
      if (!(element instanceof Element)) {
        return;
      }
      if (!element.closest(".atv-discussion-drafts,[data-draft-trigger]")) {
        drafts.closeOverlay();
      }
      if (
        (panel === "keys" || panel === "stats") &&
        !element.closest(".atv-rc-popover,[data-studio-trigger]")
      ) {
        setPanel(undefined);
      }
    };
    host?.addEventListener("pointerdown", outside, true);
    const keydown = (event: KeyboardEvent) => {
      if (
        event.isComposing ||
        blocked ||
        suspended ||
        !(event.metaKey || event.ctrlKey)
      ) {
        return;
      }
      if (event.key.toLowerCase() === "s") {
        event.preventDefault();
        void drafts.save();
      } else if (event.key === "Enter") {
        event.preventDefault();
        void publish();
      }
    };
    host?.addEventListener("keydown", keydown);
    return () => {
      host?.removeEventListener("keydown", keydown);
      host?.removeEventListener("pointerdown", outside, true);
    };
  });
  if (done) {
    return (
      <output class="atv-dc-state">
        <h2 id={titleId}>发布成功</h2>
        <p>{doc.title}</p>
        <button
          class="atv-rc-btn-ghost"
          onClick={() => onPublished(publishedUrl)}
          type="button"
        >
          {note ? "查看日记" : "返回讨论"}
        </button>
      </output>
    );
  }
  const clickClose = () => {
    if (!dismiss()) {
      close();
    }
  };
  const togglePreview = () => {
    setPanel(undefined);
    setPreview(!preview);
  };
  return (
    <div
      aria-label={label}
      class={`atv-rc-studio atv-dc-studio${focus ? " is-focus-mode" : ""}${focus && typing ? " is-typing" : ""}`}
      onInput={() => {
        setError("");
        if (focus) {
          setTyping(true);
          typingTimeout.restart();
        }
      }}
      ref={studio}
    >
      <div aria-hidden="true" class="atv-rc-top-accent" />
      <div class="atv-dc-content" inert={suspended || busy}>
        <StudioChromeBar
          actions={drafts.button}
          busy={blocked}
          {...header}
          focusMode={focus}
          fullscreenMode={fullscreen}

          onClose={clickClose}
          onToggleFocus={() => setFocus(!focus)}
          onToggleFullscreen={onToggleFullscreen}
          onToggleOutline={() => setOutline(!outline)}
          onTogglePreview={togglePreview}
          outlineLabel={rules ? "大纲与小组组规" : "文档大纲"}
          outlineOpen={outline}

          previewMode={preview}
          savingDot={drafts.saving}
          titleId={titleId}
        />
        <DiscussionEditor
          {...model.editor}
          preview={preview}
          renderBody={(body) => (
            <div class="atv-rc-workspace">
              <div
                class="atv-rc-body"
                onPointerDown={() => {
                  if (!confirm) {
                    setPanel(undefined);
                  }
                }}
              >
                <div class="atv-rc-measure">
                  {preview ? (
                    <h1 class="atv-rc-preview-title">
                      {doc.title || "未填写标题"}
                    </h1>
                  ) : (
                    <>
                      <DiscussionTarget {...options} />
                      <textarea
                        aria-label={note ? "日记标题" : "讨论标题"}
                        class="atv-rc-title-input"
                        maxLength={70}
                        onInput={(event) =>
                          model.change({
                            title: event.currentTarget.value.replaceAll(
                              /\r?\n/gu,
                              ""
                            ),
                          })
                        }
                        onKeyDown={(event) => {
                          if (event.key === "Enter" && !event.isComposing) {
                            event.preventDefault();
                            studio.current
                              ?.querySelector<HTMLElement>("[data-text-id]")
                              ?.focus();
                          }
                        }}
                        placeholder="请输入标题"
                        ref={title}
                        rows={1}
                        value={doc.title}
                      />
                    </>
                  )}
                  {body}
                  {preview ? (
                    <div class="atv-dc-preview-tags">
                      {doc.tags.map((tag) => `#${tag}`).join(" ")}
                    </div>
                  ) : (
                    <DiscussionTags {...options} />
                  )}
                </div>
              </div>
              {outline && (
                <Outline
                  doc={doc}
                  onChoose={(id) => {
                    const node = studio.current?.querySelector<HTMLElement>(
                      `[data-text-id="${CSS.escape(id)}"]`
                    );
                    node?.scrollIntoView({ block: "center" });
                    node?.focus({ preventScroll: true });
                    if (window.innerWidth <= 640) {
                      setOutline(false);
                    }
                  }}
                  rules={[
                    rules,
                    session.tabs.find((tab) => tab.id === doc.tab)?.rule,
                  ]
                    .filter(Boolean)
                    .join("\n\n")}
                />
              )}
            </div>
          )}
        />
        <footer class="atv-rc-dock">
          <div class="atv-rc-dock-left">
            <DiscussionSettings {...options} />
            <button
              aria-label="快捷键"
              data-studio-trigger=""
              aria-pressed={panel === "keys"}
              class="atv-rc-icon-btn atv-rc-hide-mobile"
              onClick={() => setPanel(panel === "keys" ? undefined : "keys")}
              title="快捷键"
              type="button"
            >
              <IconKeyboard />
            </button>
            <button
              aria-label="清空草稿"
              class="atv-rc-icon-btn is-danger"
              onClick={() => setPanel("clear")}
              title="清空草稿"
              type="button"
            >
              <IconTrash />
            </button>
          </div>
          <div class="atv-rc-dock-right">
            <button
              aria-label="字数统计"
              data-studio-trigger=""
              class={`atv-rc-word-ring-btn${stats.charCount ? " is-ready" : ""}`}
              onClick={() => setPanel(panel === "stats" ? undefined : "stats")}
              type="button"
            >
              <svg
                aria-hidden="true"
                height="18"
                viewBox="0 0 20 20"
                width="18"
              >
                <circle
                  cx="10"
                  cy="10"
                  fill="none"
                  r="7.5"
                  stroke="currentColor"
                  stroke-width="2"
                />
              </svg>
              {stats.charCount} 字
            </button>
            <button
              aria-busy={busy}
              class="atv-rc-btn-primary atv-busy-btn"
              disabled={blocked}
              onClick={() => {
                void publish();
              }}
              type="button"
            >
              <BusyButtonContent busy={busy} busyLabel="正在发布">
                {
                  { group: "发布话题", forum: "发布讨论", note: "发布日记" }[
                    session.kind
                  ]
                }
              </BusyButtonContent>
            </button>
          </div>
          <ShortcutsPopover
            onClose={() => setPanel(undefined)}
            open={panel === "keys"}
          />
          <WordStatsPopover
            blocks={doc.blocks}
            charCount={stats.charCount}
            open={panel === "stats"}
            paragraphCount={stats.paragraphs}
            review={false}
          />
          {error && (
            <div class="atv-dc-error" role="alert">
              {error}
            </div>
          )}
        </footer>
      </div>
      {drafts.overlay}
      {insertion && <InsertDialog model={model} />}
      {confirm && (
        <div class="atv-rc-submodal-scrim">
          <DraftConfirmation
            blocked={blocked}
            leave={panel === "leave"}
            onCancel={() => setPanel(undefined)}
            onDiscard={() => {
              if (panel === "leave") {
                drafts.clear();
                close();
              } else {
                drafts.clear(model.reset());
                setError("");
                setPanel(undefined);
                setPreview(false);
              }
            }}
            onSave={async () => {
              if (await drafts.save()) {
                close();
              } else {
                setPanel(undefined);
              }
            }}
            saving={drafts.saving}
          />
        </div>
      )}
      {captcha && (
        <div class="atv-rc-submodal-scrim">
          <div class="atv-rc-submodal">
            <TencentCaptchaFrame
              appId={captcha.appId}
              className="atv-dc-captcha"
              doc={document}
              onFail={() => {
                setCaptcha(undefined);
                setError("验证未完成，请重新发布");
              }}
              onSuccess={(proof) => {
                void publish(proof);
              }}
              scriptUrl={captcha.scriptUrl}
            />
            <button
              class="atv-rc-btn-ghost"
              onClick={() => setCaptcha(undefined)}
              type="button"
            >
              取消验证
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export { DiscussionComposeModal };
export type { DiscussionComposeTarget };
