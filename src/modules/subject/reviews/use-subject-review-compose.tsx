import { useState } from "preact/hooks";

import { ReviewComposeModal } from "@/domains/review-compose";
import type { SubjectReview } from "@/domains/subject-reviews";
import { ModalSession } from "@/shared/components/modal";
import { useModalRequest } from "@/shared/hooks/use-modal-request";

type UseSubjectReviewComposeOptions = {
  authRevision: number;
  doc: Document;
  isTV: boolean;
  loggedIn: boolean;
  poster: string | null | undefined;
  requestLogin: (action: string, resume: () => void) => void;
  restoreTrigger: (trigger?: HTMLElement) => void;
  subjectId: string;
  subjectTitle: string;
};

const useSubjectReviewCompose = ({
  authRevision,
  doc,
  isTV,
  loggedIn,
  poster,
  requestLogin,
  restoreTrigger,
  subjectId,
  subjectTitle,
}: UseSubjectReviewComposeOptions) => {
  const composeReview = useModalRequest<HTMLButtonElement>();
  const [optimisticReviews, setOptimisticReviews] = useState<
    readonly SubjectReview[]
  >([]);

  const onWriteReview = (trigger: HTMLButtonElement): void => {
    if (!loggedIn) {
      requestLogin(isTV ? "写剧评" : "写影评", () =>
        composeReview.handleOpen(trigger)
      );
      return;
    }
    composeReview.handleOpen(trigger);
  };

  const reviewComposeModal = composeReview.active ? (
    <ModalSession request={composeReview.active}>
      <ReviewComposeModal
        authRevision={authRevision}
        doc={doc}
        isTV={isTV}
        onClose={() => {
          const trigger = composeReview.active?.value;
          composeReview.handleClose();
          restoreTrigger(trigger);
        }}
        onLoginRequired={requestLogin}
        onPublished={(created) => {
          setOptimisticReviews((prev) => [
            created,
            ...prev.filter((item) => item.id !== created.id),
          ]);
        }}
        subjectId={subjectId}
        subjectPoster={poster ?? ""}
        subjectTitle={subjectTitle}
      />
    </ModalSession>
  ) : null;

  return {
    composeOpen: Boolean(composeReview.active),
    onWriteReview,
    optimisticReviews,
    reviewComposeModal,
  };
};

export { useSubjectReviewCompose };
