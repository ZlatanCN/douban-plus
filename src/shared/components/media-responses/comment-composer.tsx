import type { Ref } from "preact";
import { useEffect, useId, useRef, useState } from "preact/hooks";

import {
  IconCheck,
  IconClose,
  IconImage,
} from "@/shared/components/common/icons";
import { BusyButtonContent } from "@/shared/components/common/loading-spinner";

type CommentAttachment = {
  accept: string;
  file: File | null;
  onChange: (file: File | null) => void;
};

const AttachmentPreview = ({
  disabled,
  image,
  onRemove,
}: {
  disabled: boolean;
  image: File;
  onRemove: () => void;
}) => {
  const [preview, setPreview] = useState("");
  useEffect(() => {
    const url = URL.createObjectURL(image);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [image]);

  return (
    <div class="atv-comment-composer-image-preview">
      {preview ? <img alt="" src={preview} /> : null}
      <span title={image.name}>{image.name}</span>
      <button
        aria-label="移除图片"
        class="atv-comment-composer-image-remove"
        disabled={disabled}
        onClick={onRemove}
        title="移除图片"
        type="button"
      >
        <IconClose aria-hidden="true" size={14} />
      </button>
    </div>
  );
};

const AttachmentPicker = ({
  attachment,
  disabled,
}: {
  attachment: CommentAttachment;
  disabled: boolean;
}) => {
  const input = useRef<HTMLInputElement>(null);
  const unavailable = disabled || Boolean(attachment.file);
  return (
    <>
      <button
        aria-label="添加图片"
        class="atv-comment-composer-image-button"
        disabled={unavailable}
        onClick={() => input.current?.click()}
        title="添加图片"
        type="button"
      >
        <IconImage />
      </button>
      <input
        accept={attachment.accept}
        aria-hidden="true"
        class="atv-sr-only"
        disabled={unavailable}
        onChange={(event) => {
          attachment.onChange(event.currentTarget.files?.[0] ?? null);
          event.currentTarget.value = "";
        }}
        ref={input}
        tabIndex={-1}
        type="file"
      />
    </>
  );
};

const CommentComposer = ({
  attachment,
  broadcast,
  draft,
  draftId,
  isSubmitting,
  label,
  message,
  onCancel,
  onCancelReply,
  onDraftChange,
  onSubmit,
  placeholder,
  reply,
  submitFailed,
  textareaRef,
}: {
  attachment?: CommentAttachment | null;
  broadcast?: {
    checked: boolean;
    onChange: (checked: boolean) => void;
  } | null;
  draft: string;
  draftId?: string;
  isSubmitting: boolean;
  label: "评论" | "回应";
  message: string;
  onCancel: () => void;
  onCancelReply: () => void;
  onDraftChange: (value: string) => void;
  onSubmit: () => Promise<void>;
  placeholder: string;
  reply: { author: string; content: string } | null;
  submitFailed?: boolean;
  textareaRef?: Ref<HTMLTextAreaElement>;
}) => {
  const generatedId = useId();
  const textareaId = draftId ?? generatedId;
  const replyLabel = label === "评论" ? "回复" : label;
  const inputLabel = `写下你的${reply ? replyLabel : label}`;

  return (
    <form
      class="atv-photo-comment-composer atv-comment-composer"
      onSubmit={(event) => {
        event.preventDefault();
        return onSubmit();
      }}
    >
      <div class="atv-photo-comment-composer-heading">
        <span>{reply ? `${replyLabel} ${reply.author}` : `写下${label}`}</span>
        <button disabled={isSubmitting} onClick={onCancel} type="button">
          收起
        </button>
      </div>
      <div class="atv-comment-composer-fields">
        {reply ? (
          <div class="atv-photo-comment-reply-context">
            <div>
              <span>{replyLabel}</span>
              <strong>{reply.author}</strong>
            </div>
            <p>{reply.content}</p>
            <button
              disabled={isSubmitting}
              onClick={onCancelReply}
              type="button"
            >
              取消{replyLabel}
            </button>
          </div>
        ) : null}
        <label class="atv-sr-only" htmlFor={textareaId}>
          {inputLabel}
        </label>
        <textarea
          disabled={isSubmitting}
          id={textareaId}
          onInput={(event) => onDraftChange(event.currentTarget.value)}
          placeholder={reply ? `${inputLabel}…` : placeholder}
          ref={textareaRef ?? null}
          rows={3}
          value={draft}
        />
        {attachment?.file ? (
          <AttachmentPreview
            disabled={isSubmitting}
            image={attachment.file}
            onRemove={() => attachment.onChange(null)}
          />
        ) : null}
      </div>
      <div class="atv-photo-comment-composer-footer">
        <div class="atv-comment-composer-options">
          {attachment ? (
            <AttachmentPicker attachment={attachment} disabled={isSubmitting} />
          ) : null}
          {broadcast ? (
            <label class="atv-comment-composer-broadcast">
              <input
                checked={broadcast.checked}
                class="atv-sr-only"
                disabled={isSubmitting}
                onChange={(event) =>
                  broadcast.onChange(event.currentTarget.checked)
                }
                type="checkbox"
              />
              <span class="atv-comment-composer-check">
                <IconCheck height="11" width="11" />
              </span>
              转发到广播
            </label>
          ) : null}
        </div>
        <div class="atv-photo-comment-composer-actions">
          <button
            class="is-secondary"
            disabled={isSubmitting}
            onClick={onCancel}
            type="button"
          >
            取消
          </button>
          <button
            aria-busy={isSubmitting}
            class="atv-busy-btn"
            disabled={isSubmitting || (!draft.trim() && !attachment?.file)}
            type="submit"
          >
            <BusyButtonContent
              busy={isSubmitting}
              busyLabel={`正在发送${label}`}
            >
              {`发送${label}`}
            </BusyButtonContent>
          </button>
        </div>
      </div>
      {message ? (
        <output
          aria-live={submitFailed ? "assertive" : "polite"}
          class={`atv-photo-comment-status${submitFailed ? " is-error" : ""}`}
        >
          {message}
        </output>
      ) : null}
    </form>
  );
};

export { CommentComposer };
