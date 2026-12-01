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
    <svg
      aria-hidden="true"
      fill="none"
      height="16"
      viewBox="0 0 20 20"
      width="16"
    >
      <path
        d="m11.8 5.3 2.9 2.9M4 16l.7-3.7 8-8a2 2 0 0 1 2.9 2.9l-8 8L4 16Z"
        stroke="currentColor"
        stroke-linecap="round"
        stroke-linejoin="round"
        stroke-width="1.4"
      />
    </svg>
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
