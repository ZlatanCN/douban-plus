import { useRef, useState } from "preact/hooks";

import { BusyButtonContent } from "./loading-spinner";

const MAX_SHARE_LENGTH = 140;

const useShareComposer = (initialDraft = "") => {
  const [draft, setDraft] = useState(initialDraft);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef(false);
  const reset = () => {
    setDraft("");
    setError("");
  };
  const submit = async (
    onShare: (text: string) => Promise<void>,
    onSuccess: () => void
  ) => {
    if (inFlight.current) {
      return;
    }
    // eslint-disable-next-line react/immutability -- Prevent repeat activation before the busy render.
    inFlight.current = true;
    setSaving(true);
    setError("");
    try {
      await onShare(draft);
      onSuccess();
    } catch (error_) {
      setError(error_ instanceof Error ? error_.message : "提交失败，请重试");
    }
    // eslint-disable-next-line react/immutability -- Release the synchronous submission guard.
    inFlight.current = false;
    setSaving(false);
  };
  return { draft, error, reset, saving, setDraft, submit };
};

const ShareComposer = ({
  composer,
  action,
  objectLabel,
  onCancel,
  onShare,
  onSuccess = onCancel,
}: {
  composer: ReturnType<typeof useShareComposer>;
  action: string;
  objectLabel: string;
  onCancel: () => void;
  onShare: (text: string) => Promise<void>;
  onSuccess?: () => void;
}) => {
  const { draft, error, saving, setDraft, submit } = composer;
  return (
    <>
      <div class="atv-discussion-collection-body">
        <textarea
          aria-label={`${action}附言（选填）`}
          class="atv-discussion-collection-input"
          disabled={saving}
          maxLength={MAX_SHARE_LENGTH}
          onInput={(event) => setDraft(event.currentTarget.value)}
          placeholder="顺便说点什么（选填）"
          rows={3}
          value={draft}
        />
        <div class="atv-share-composer-count">
          {draft.length}/{MAX_SHARE_LENGTH}
        </div>
        {error ? (
          <output class="atv-discussion-collection-error">{error}</output>
        ) : null}
      </div>
      <footer class="atv-discussion-collection-buttons">
        <button
          class="atv-discussion-collection-secondary"
          disabled={saving}
          onClick={onCancel}
          type="button"
        >
          取消
        </button>
        <button
          aria-busy={saving}
          class="atv-discussion-collection-primary atv-busy-btn"
          disabled={saving}
          onClick={() => submit(onShare, onSuccess)}
          type="button"
        >
          <BusyButtonContent
            busy={saving}
            busyLabel={`正在${action}${objectLabel}`}
          >
            {action}
          </BusyButtonContent>
        </button>
      </footer>
    </>
  );
};

export { MAX_SHARE_LENGTH, ShareComposer, useShareComposer };
