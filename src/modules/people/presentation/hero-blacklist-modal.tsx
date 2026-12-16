import { useEffect, useId, useState } from "preact/hooks";

import { ModalCloseButton, ModalShell } from "@/shared/components/modal";
import { useModalClose } from "@/shared/components/modal/modal-close-context";

type PeopleBlacklistModalProps = {
  isBlocked: boolean;
  name: string;
  onClose: () => void;
  onConfirm: () => Promise<void> | void;
};

const BlacklistConfirmContent = ({
  descId,
  isBlocked,
  name,
  onConfirm,
  setSubmitting,
  submitting,
  titleId,
}: Omit<PeopleBlacklistModalProps, "onClose"> & {
  descId: string;
  setSubmitting: (value: boolean) => void;
  submitting: boolean;
  titleId: string;
}) => {
  const handleClose = useModalClose();
  const title = isBlocked ? "移出黑名单" : "加入黑名单";
  const confirmLabel = isBlocked ? "确认移出" : "确认拉黑";

  const handleConfirm = async () => {
    if (submitting) {
      return;
    }
    setSubmitting(true);
    try {
      await onConfirm();
      setSubmitting(false);
      handleClose();
    } catch {
      setSubmitting(false);
      handleClose();
    }
  };

  return (
    <>
      <header class="atv-people-confirm-header">
        <h2 class="atv-people-confirm-title" id={titleId}>
          {title}
        </h2>
        <ModalCloseButton
          ariaLabel="关闭确认弹窗"
          className="atv-people-confirm-close"
          onClick={() => {
            if (!submitting) {
              handleClose();
            }
          }}
        />
      </header>
      <div class="atv-people-confirm-body" id={descId}>
        {isBlocked ? (
          <p>
            确认将 <strong>{name}</strong> 移出黑名单吗？
          </p>
        ) : (
          <p>
            确认将 <strong>{name}</strong>{" "}
            加入黑名单？对方将无法关注你、发豆邮或回应你的内容。
          </p>
        )}
      </div>
      <footer class="atv-people-confirm-footer">
        <button
          class="atv-people-pill-btn is-ghost"
          disabled={submitting}
          onClick={handleClose}
          type="button"
        >
          取消
        </button>
        <button
          class="atv-people-pill-btn is-danger-solid"
          disabled={submitting}
          onClick={() => {
            void handleConfirm();
          }}
          type="button"
        >
          {confirmLabel}
        </button>
      </footer>
    </>
  );
};

const PeopleBlacklistModal = ({
  isBlocked,
  name,
  onClose,
  onConfirm,
}: PeopleBlacklistModalProps) => {
  const titleId = useId();
  const descId = useId();
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setSubmitting(false);
  }, [isBlocked]);

  return (
    <ModalShell
      ariaDescribedBy={descId}
      ariaLabelledBy={titleId}
      className="atv-modal-overlay"
      id="atv-people-blacklist-modal"
      onClose={onClose}
      onEscape={() => submitting}
      surfaceClassName="atv-people-confirm-modal"
    >
      <BlacklistConfirmContent
        descId={descId}
        isBlocked={isBlocked}
        name={name}
        onConfirm={onConfirm}
        setSubmitting={setSubmitting}
        submitting={submitting}
        titleId={titleId}
      />
    </ModalShell>
  );
};

export { PeopleBlacklistModal };
