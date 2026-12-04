import { Fragment } from "preact";
import { useEffect, useState } from "preact/hooks";

import { BusyButtonContent } from "@/shared/components/common/loading-spinner";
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
  shareToBroadcast: snapshot?.isPrivate
    ? false
    : (snapshot?.shareToBroadcast ?? false),
  status:
    snapshot?.status && snapshot.status !== "none"
      ? snapshot.status
      : initialStatus(state),
  tags: snapshot?.tags ?? state.tags,
});

const InterestFormContent = ({
  callbacks,
  onRetry,
  source,
  state,
  subjectTitle,
}: Omit<InterestFormProps, "onClose">) => {
  const handleClose = useModalClose();
  const snapshot = source.kind === "ready" ? source.snapshot : null;
  const [loadedSnapshot, setLoadedSnapshot] = useState(snapshot);
  const [form, setForm] = useState<InterestFormState>(() =>
    formFrom(state, snapshot)
  );
  const [tagDraft, setTagDraft] = useState("");
  const [loading, setLoading] = useState(false);
  const [confirmingRemoval, setConfirmingRemoval] = useState(false);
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
      <div class="atv-modal-accent-bar" />
      <div class="atv-interest-modal-header">
        <div class="atv-interest-modal-header-copy">
          <p class="atv-interest-modal-eyebrow">
            {isExistingMark ? "编辑作品标记" : "标记作品"}
          </p>
          <h2
            class="atv-interest-modal-header-title"
            id="atv-interest-modal-title"
          >
            {subjectTitle}
          </h2>
        </div>
        <ModalCloseButton
          ariaLabel="关闭标记弹窗"
          className="atv-interest-modal-close"
          onClick={handleClose}
        />
      </div>
      <div class="atv-interest-modal-body">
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
        <footer class="atv-interest-modal-footer">
          {confirmingRemoval ? (
            <div class="atv-interest-modal-removal-confirmation" role="alert">
              <span>取消这条作品标记？</span>
              <div>
                <button
                  onClick={() => setConfirmingRemoval(false)}
                  type="button"
                >
                  保留标记
                </button>
                <button
                  aria-busy={loading}
                  class="atv-busy-btn"
                  disabled={disabled}
                  onClick={() => {
                    void remove();
                  }}
                  type="button"
                >
                  <BusyButtonContent busy={loading} busyLabel="正在取消标记">
                    确认取消
                  </BusyButtonContent>
                </button>
              </div>
            </div>
          ) : (
            <div class="atv-interest-modal-actions">
              <button
                aria-busy={loading}
                class="atv-interest-modal-submit atv-busy-btn"
                disabled={disabled}
                onClick={() => {
                  void save();
                }}
                type="button"
              >
                <BusyButtonContent busy={loading} busyLabel="正在保存标记">
                  保存标记
                </BusyButtonContent>
              </button>
              {isExistingMark ? (
                <button
                  class="atv-interest-modal-remove"
                  disabled={disabled}
                  onClick={() => setConfirmingRemoval(true)}
                  type="button"
                >
                  取消标记
                </button>
              ) : null}
            </div>
          )}
          <div aria-live="polite" class="atv-interest-modal-error">
            {error}
          </div>
        </footer>
      </div>
    </>
  );
};

const InterestForm = ({
  callbacks,
  onClose,
  onRetry,
  source,
  state,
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
          subjectTitle={subjectTitle}
        />
      </Fragment>
    </ModalShell>
  );
};

export { initialStatus, InterestForm };
