import type { JSX } from "preact";
import { useCallback, useEffect, useRef, useState } from "preact/hooks";

import { ModalSession } from "@/shared/components/modal";
import { useModalRequest } from "@/shared/hooks/use-modal-request";

import { InterestForm } from "./interest-form";
import type {
  InterestActionResult,
  InterestFormCallbacks,
  InterestFormSource,
  InterestFormState,
  InterestMarkingActions,
  InterestState,
  InterestWriteOptions,
} from "./types";

type UseInterestMarkingOptions = {
  adapters: InterestMarkingActions;
  loggedIn: boolean;
  onLoginRequired: (
    action: string,
    onAuthenticated: (interest: InterestState) => void
  ) => void;
  onInterestChange: (interest: InterestState) => void;
  onInterestWritten?: () => void;
  subjectId: string;
  subjectMeta?: string;
  subjectPoster?: string | null;
  subjectTitle: string;
};

type OpenInterestOptions = {
  action?: string;
  status?: InterestFormState["status"];
  trigger?: HTMLElement;
};

type InterestMarking = {
  callbacks: {
    handleOpenInterest: (
      state: InterestState,
      options?: OpenInterestOptions
    ) => void;
  };
  form: JSX.Element | null;
};

const saveOptionsFromForm = (
  form: InterestFormState
): InterestWriteOptions => ({
  comment: form.comment,
  isPrivate: form.isPrivate,
  ...(form.status === "collect" && form.rating > 0
    ? { rating: form.rating }
    : {}),
  shareToBroadcast: form.isPrivate ? false : form.shareToBroadcast,
  tags: form.tags,
});

const doubanDate = new Intl.DateTimeFormat("sv-SE", {
  dateStyle: "short",
  timeZone: "Asia/Shanghai",
});

const interestFromSavedForm = (
  interest: InterestState,
  form: InterestFormState
): InterestState => ({
  ...interest,
  comment: form.comment,
  date: interest.date || (interest.marked ? "" : doubanDate.format()),
  marked: true,
  rating: form.status === "collect" ? form.rating : 0,
  status: form.status,
  tags: form.tags,
  usefulCount: interest.comment === form.comment ? interest.usefulCount : "",
});

const interestAfterRemoval = (interest: InterestState): InterestState => ({
  ...interest,
  comment: "",
  date: "",
  marked: false,
  rating: 0,
  status: "none",
  tags: [],
  usefulCount: "",
});

const useInterestMarking = ({
  adapters,
  loggedIn,
  onLoginRequired,
  onInterestChange,
  onInterestWritten,
  subjectId,
  subjectMeta,
  subjectPoster,
  subjectTitle,
}: UseInterestMarkingOptions): InterestMarking => {
  const activeInterest = useModalRequest<{
    initialStatus?: InterestFormState["status"];
    state: InterestState;
    trigger?: HTMLElement;
  }>();
  const { fetch, post, read, remove } = adapters;
  const writingRef = useRef(false);
  const writeSequence = useRef(0);
  const [source, setSource] = useState<InterestFormSource>({
    kind: "loading",
  });
  const [retrySequence, setRetrySequence] = useState(0);

  useEffect(() => {
    if (!activeInterest.active) {
      return;
    }
    let cancelled = false;
    const loadSnapshot = async (): Promise<void> => {
      try {
        const snapshot = await fetch(subjectId);
        if (!cancelled) {
          setSource({ kind: "ready", snapshot });
        }
      } catch (error) {
        if (!cancelled) {
          setSource({
            kind: "error",
            message:
              error instanceof Error ? error.message : "无法读取完整标记",
          });
        }
      }
    };
    void loadSnapshot();
    return () => {
      cancelled = true;
    };
  }, [activeInterest.active, fetch, retrySequence, subjectId]);

  const openInterest = useCallback(
    (state: InterestState, options: OpenInterestOptions): void => {
      if (writingRef.current) {
        return;
      }
      setSource({ kind: "loading" });
      activeInterest.handleOpen({
        ...(!state.marked && options.status
          ? { initialStatus: options.status }
          : {}),
        state,
        ...(options.trigger ? { trigger: options.trigger } : {}),
      });
    },
    [activeInterest]
  );

  const callbacks: InterestMarking["callbacks"] = {
    handleOpenInterest: (state, options = {}) => {
      const action = options.action || "标记这部作品";
      if (!loggedIn) {
        onLoginRequired(action, (interest) => openInterest(interest, options));
        return;
      }
      openInterest(state, options);
    },
  };

  const retry = (): void => {
    setSource({ kind: "loading" });
    setRetrySequence((current) => current + 1);
  };

  const synchronizeMark = async (
    next: InterestState,
    sequence: number
  ): Promise<void> => {
    try {
      const saved = await read(subjectId);
      if (
        sequence === writeSequence.current &&
        saved.marked &&
        saved.status === next.status
      ) {
        const date = saved.date || next.date;
        const usefulCount =
          saved.comment === next.comment ? saved.usefulCount : next.usefulCount;
        if (date !== next.date || usefulCount !== next.usefulCount) {
          onInterestChange({ ...next, date, usefulCount });
        }
      }
    } catch {
      // Keep the confirmed submission visible when the follow-up read fails.
    }
  };

  const writeInterest = async (
    previous: InterestState,
    next: InterestState,
    perform: () => Promise<InterestActionResult>
  ): Promise<InterestActionResult> => {
    if (writingRef.current) {
      return { error: "正在提交作品标记", ok: false };
    }
    writingRef.current = true;
    const sequence = writeSequence.current + 1;
    // eslint-disable-next-line react/immutability -- Sequence writes from the modal event handler.
    writeSequence.current = sequence;
    onInterestChange(next);
    let result: InterestActionResult;
    try {
      result = await perform();
    } catch {
      result = { error: "提交作品标记失败", ok: false };
    }
    writingRef.current = false;
    if (result.ok) {
      if (next.marked) {
        void synchronizeMark(next, sequence);
      }
      onInterestWritten?.();
    } else {
      onInterestChange(previous);
    }
    return result;
  };

  const request = activeInterest.active;
  const formCallbacks: InterestFormCallbacks = {
    onRemove: (status) => {
      if (!request) {
        return Promise.resolve({ ok: false });
      }
      return writeInterest(
        request.value.state,
        interestAfterRemoval(request.value.state),
        () => remove(subjectId, status)
      );
    },
    onSave: (form) => {
      if (!request) {
        return Promise.resolve({ ok: false });
      }
      return writeInterest(
        request.value.state,
        interestFromSavedForm(request.value.state, form),
        () => post(subjectId, form.status, saveOptionsFromForm(form))
      );
    },
  };

  return {
    callbacks,
    form: request ? (
      <ModalSession request={request}>
        <InterestForm
          callbacks={formCallbacks}
          onClose={() => {
            activeInterest.handleClose();
            const { trigger } = request.value;
            if (trigger) {
              requestAnimationFrame(() =>
                trigger.focus({ preventScroll: true })
              );
            }
          }}
          onRetry={retry}
          source={source}
          state={
            request.value.initialStatus
              ? { ...request.value.state, status: request.value.initialStatus }
              : request.value.state
          }
          {...(subjectMeta ? { subjectMeta } : {})}
          {...(subjectPoster ? { subjectPoster } : {})}
          subjectTitle={subjectTitle}
        />
      </ModalSession>
    ) : null,
  };
};

export {
  interestAfterRemoval,
  interestFromSavedForm,
  saveOptionsFromForm,
  useInterestMarking,
};
