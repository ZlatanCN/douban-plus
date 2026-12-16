import { Fragment } from "preact";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";

import { BusyButtonContent } from "@/shared/components/common/loading-spinner";
import { SafeImage } from "@/shared/components/common/safe-image";
import { ModalCloseButton, ModalShell } from "@/shared/components/modal";
import { useModalClose } from "@/shared/components/modal/modal-close-context";
import { useModalSession } from "@/shared/components/modal/modal-session";

import { InterestFormFields } from "./interest-form-fields";
import { normalizeInterestTags } from "./normalize-tags";
import type {
  InterestFormCallbacks,
  InterestFormSnapshot,
  InterestFormSource,
  InterestFormState,
  InterestState,
} from "./types";

type InterestFormProps = {
  callbacks: InterestFormCallbacks;
  onClose: () => void;
  onRetry?: () => void;
  source: InterestFormSource;
  state: InterestState;
  subjectMeta?: string;
  subjectPoster?: string;
  subjectTitle: string;
};

const initialStatus = (state: InterestState): InterestFormState["status"] =>
  state.status === "none" ? "wish" : state.status;

const formFrom = (
  state: InterestState,
  snapshot: InterestFormSnapshot | null
): InterestFormState => ({
  comment: state.comment || "",
  isPrivate: snapshot?.isPrivate ?? false,
  rating: snapshot?.rating ?? state.rating ?? 0,
  shareToBroadcast:
    !snapshot?.isPrivate &&
    (state.marked ? !!snapshot?.shareToBroadcast : true),
  status:
    snapshot?.status && snapshot.status !== "none"
      ? snapshot.status
      : initialStatus(state),
  tags: snapshot?.tags ?? state.tags,
});

const FooterMessage = ({
  error,
  removalPromptId,
}: {
  error: string;
  removalPromptId: string | undefined;
}) => (
  <div class="atv-interest-modal-footer-message">
    {removalPromptId ? (
      <span id={removalPromptId} class={error ? "atv-sr-only" : undefined}>
        取消这条标记？
      </span>
    ) : null}
    {error ? (
      <p class="atv-interest-modal-error" role="alert">
        {error}
      </p>
    ) : null}
  </div>
);

const InterestFormContent = ({
  callbacks,
  onRetry,
  source,
  state,
  subjectMeta,
  subjectPoster,
  subjectTitle,
}: Omit<InterestFormProps, "onClose">) => {
  const handleClose = useModalClose();
  const bodyRef = useRef<HTMLDivElement>(null);
  const fieldsRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const body = bodyRef.current;
    if (!body) {
      return;
    }
    const measure = () => {
      body.dataset.atEnd = String(
        body.scrollHeight - body.scrollTop - body.clientHeight <= 1
      );
    };
    const Observer = body.ownerDocument.defaultView?.ResizeObserver;
    const observer = Observer ? new Observer(measure) : null;
    observer?.observe(body);
    if (fieldsRef.current) {
      observer?.observe(fieldsRef.current);
    }
    body.addEventListener("scroll", measure, { passive: true });
    measure();
    return () => {
      observer?.disconnect();
      body.removeEventListener("scroll", measure);
    };
  }, []);
  const snapshot = source.kind === "ready" ? source.snapshot : null;
  const [loadedSnapshot, setLoadedSnapshot] = useState(snapshot);
  const [form, setForm] = useState<InterestFormState>(() =>
    formFrom(state, snapshot)
  );
  const [tagDraft, setTagDraft] = useState("");
  const [loading, setLoading] = useState(false);
  const [confirmingRemoval, setConfirmingRemoval] = useState(false);
  const removalPromptId = confirmingRemoval
    ? "atv-interest-removal-prompt"
    : undefined;
  const [error, setError] = useState("");
  const [unconfirmed, setUnconfirmed] = useState(false);
  const disabled =
    loading ||
    unconfirmed ||
    source.kind !== "ready" ||
    snapshot !== loadedSnapshot;
  const isExistingMark = snapshot ? snapshot.status !== "none" : state.marked;

  useEffect(() => {
    if (snapshot && snapshot !== loadedSnapshot) {
      setForm(formFrom(state, snapshot));
      setTagDraft("");
      setLoadedSnapshot(snapshot);
    }
  }, [loadedSnapshot, snapshot, state]);

  const updateForm = (patch: Partial<InterestFormState>): void => {
    setForm((current) => ({ ...current, ...patch }));
  };
  const updateTags = (update: (tags: string[]) => string[]): void => {
    setForm((current) => ({ ...current, tags: update(current.tags) }));
  };
  const save = async (): Promise<void> => {
    if (disabled) {
      return;
    }
    setLoading(true);
    setError("");
    const result = await callbacks.onSave({
      ...form,
      comment: form.comment.trim(),
      tags: normalizeInterestTags([...form.tags, tagDraft]),
    });
    if (result.ok) {
      handleClose();
      return;
    }
    setError(result.error || "保存失败");
    setUnconfirmed(result.unconfirmed === true);
    setLoading(false);
  };
  const remove = async (): Promise<void> => {
    if (disabled) {
      return;
    }
    setLoading(true);
    setError("");
    const result = await callbacks.onRemove(form.status);
    if (result.ok) {
      handleClose();
      return;
    }
    setError(result.error || "取消标记失败");
    setUnconfirmed(result.unconfirmed === true);
    setLoading(false);
  };

  return (
    <>
      <div class="atv-interest-modal-header">
        {subjectPoster ? (
          <SafeImage
            alt=""
            className="atv-interest-modal-poster"
            fallback={
              <span aria-hidden="true" class="atv-interest-modal-poster" />
            }
            loading="eager"
            src={subjectPoster}
          />
        ) : null}
        <div class="atv-interest-modal-header-copy">
          <p class="atv-interest-modal-eyebrow">
            {isExistingMark ? "编辑标记" : "标记作品"}
          </p>
          <h2 class="atv-interest-modal-title" id="atv-interest-modal-title">
            {subjectTitle}
          </h2>
          {subjectMeta ? (
            <p class="atv-interest-modal-meta">{subjectMeta}</p>
          ) : null}
        </div>
        <ModalCloseButton
          ariaLabel="关闭标记弹窗"
          className="atv-interest-modal-close"
          onClick={handleClose}
          size={18}
        />
      </div>
      <div class="atv-interest-modal-body" ref={bodyRef}>
        <div ref={fieldsRef}>
          <InterestFormFields
            disabled={disabled}
            form={form}
            onFormChange={updateForm}
            {...(onRetry ? { onRetry } : {})}
            onTagDraftChange={setTagDraft}
            onTagsChange={updateTags}
            source={source}
            state={state}
            tagDraft={tagDraft}
          />
        </div>
      </div>
      <footer class="atv-interest-modal-footer">
        {isExistingMark ? (
          <button
            aria-describedby={removalPromptId}
            class={`atv-interest-modal-footer-text-button${confirmingRemoval ? "" : " atv-interest-modal-remove"}`}
            disabled={confirmingRemoval ? loading : disabled}
            onClick={(event) => {
              event.currentTarget.focus({ preventScroll: true });
              setConfirmingRemoval(!confirmingRemoval);
            }}
            type="button"
          >
            {confirmingRemoval ? "保留标记" : "取消标记"}
          </button>
        ) : null}
        <FooterMessage error={error} removalPromptId={removalPromptId} />
        <button
          aria-busy={loading}
          aria-describedby={removalPromptId}
          class={`atv-interest-modal-footer-primary atv-busy-btn ${confirmingRemoval ? "is-danger" : "atv-interest-modal-submit"}`}
          disabled={disabled}
          onClick={() => {
            void (confirmingRemoval ? remove() : save());
          }}
          type="button"
        >
          <BusyButtonContent
            busy={loading}
            busyLabel={confirmingRemoval ? "正在取消标记" : "正在保存标记"}
          >
            {confirmingRemoval ? "确认取消" : "保存标记"}
          </BusyButtonContent>
        </button>
      </footer>
    </>
  );
};

const InterestForm = ({
  callbacks,
  onClose,
  onRetry,
  source,
  state,
  subjectMeta,
  subjectPoster,
  subjectTitle,
}: InterestFormProps) => {
  const session = useModalSession();
  return (
    <ModalShell
      ariaLabelledBy="atv-interest-modal-title"
      className="atv-interest-modal"
      id="atv-interest-modal"
      onClose={onClose}
      surfaceClassName="atv-interest-modal-inner"
    >
      <Fragment key={session}>
        <InterestFormContent
          callbacks={callbacks}
          {...(onRetry ? { onRetry } : {})}
          source={source}
          state={state}
          {...(subjectMeta ? { subjectMeta } : {})}
          {...(subjectPoster ? { subjectPoster } : {})}
          subjectTitle={subjectTitle}
        />
      </Fragment>
    </ModalShell>
  );
};

export { initialStatus, InterestForm };
