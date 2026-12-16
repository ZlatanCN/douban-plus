import type { ComponentChildren } from "preact";

import { SafeImage } from "@/shared/components/common/safe-image";

import { CommentAttachments } from "./comment-attachments";

const CommentByline = ({
  actions,
  avatar,
  badge,
  date,
  href,
  name,
  nested = false,
}: {
  actions?: ComponentChildren;
  avatar?: string | null;
  badge?: ComponentChildren;
  date: string;
  href?: string | null;
  name: string;
  nested?: boolean;
}) => (
  <div class={`atv-photo-comment-author-row${nested ? " is-nested" : ""}`}>
    <SafeImage
      alt=""
      className="atv-photo-comment-avatar"
      fallback={
        <span aria-hidden="true" class="atv-photo-comment-avatar is-fallback">
          {name.slice(0, 1).toUpperCase()}
        </span>
      }
      src={avatar}
    />
    <div class="atv-photo-comment-author-meta">
      <div class="atv-photo-comment-author-line">
        {href ? (
          <a
            class="atv-photo-comment-author"
            href={href}
            rel="noopener noreferrer"
            target="_blank"
          >
            {name}
          </a>
        ) : (
          <span class="atv-photo-comment-author">{name}</span>
        )}
        {badge}
      </div>
      {date ? <time class="atv-photo-comment-time">{date}</time> : null}
    </div>
    {actions ? (
      <div class="atv-photo-comment-row-actions">{actions}</div>
    ) : null}
  </div>
);

const CommentReplyButton = ({
  name,
  onClick,
}: {
  name: string;
  onClick: () => void;
}) => (
  <button
    aria-label={`回应${name}`}
    class="atv-photo-comment-reply-action"
    onClick={onClick}
    type="button"
  >
    回应
  </button>
);

const CommentQuote = ({
  author,
  href,
  images,
  text,
}: {
  author: string;
  href?: string;
  images?: string[] | undefined;
  text: string;
}) => (
  <blockquote class="atv-comment-quote">
    {href ? (
      <a href={href} rel="noopener noreferrer" target="_blank">
        {author}：
      </a>
    ) : (
      <strong>{author}：</strong>
    )}
    {text ? <p>{text}</p> : null}
    {images?.length ? <CommentAttachments images={images} /> : null}
  </blockquote>
);

export { CommentByline, CommentQuote, CommentReplyButton };
