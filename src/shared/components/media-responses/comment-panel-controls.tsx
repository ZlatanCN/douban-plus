import { IconPencil } from "@/shared/components/common/icons";

const CommentEntry = ({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) => (
  <button
    aria-label={label}
    class="atv-photo-comment-entry"
    onClick={onClick}
    type="button"
  >
    <span>{label}…</span>
    <IconPencil />
  </button>
);

const CommentPanelHeading = ({
  title,
  summary,
}: {
  title: string;
  summary?: string;
}) => (
  <header class="atv-photo-comments-header">
    <h2>{title}</h2>
    {summary ? <span>{summary}</span> : null}
  </header>
);

export { CommentEntry, CommentPanelHeading };
