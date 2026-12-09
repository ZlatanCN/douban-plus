import type { VNode } from "preact";

import { SafeImage } from "@/shared/components/common/safe-image";
import { ModalCloseButton } from "@/shared/components/modal";

type SubjectSocialHeaderProps = {
  closeDisabled?: boolean;
  closeLabel: string;
  meta: string;
  onClose: () => void;
  poster: string | null;
  title: string;
  titleId: string;
  workTitle: string;
};

const SubjectSocialHeader = ({
  closeDisabled,
  closeLabel,
  meta,
  onClose,
  poster,
  title,
  titleId,
  workTitle,
}: SubjectSocialHeaderProps): VNode => (
  <header class="atv-subject-social-header">
    {poster ? (
      <SafeImage alt="" className="atv-subject-social-poster" src={poster} />
    ) : (
      <span
        aria-hidden="true"
        class="atv-subject-social-poster is-placeholder"
      />
    )}
    <div class="atv-subject-social-head-copy">
      <h2 id={titleId}>{title}</h2>
      <p>{[workTitle, meta].filter(Boolean).join(" · ")}</p>
    </div>
    <ModalCloseButton
      ariaLabel={closeLabel}
      className="atv-subject-social-close"
      disabled={Boolean(closeDisabled)}
      onClick={onClose}
    />
  </header>
);

export { SubjectSocialHeader };
