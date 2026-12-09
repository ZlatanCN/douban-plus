import { useId, useState } from "preact/hooks";

import type { SubjectShareForm } from "@/modules/subject/extract/share";
import { BusyButtonContent } from "@/shared/components/common/loading-spinner";
import {
  MAX_SHARE_LENGTH,
  useShareComposer,
} from "@/shared/components/common/share-composer";
import { ModalShell } from "@/shared/components/modal";
import { useModalClose } from "@/shared/components/modal/modal-close-context";

import {
  SubjectShareLoginRequiredError,
  submitSubjectRecommendation,
} from "./subject-share-api";
import { SubjectSocialHeader } from "./subject-social-header";

type SubjectRecommendModalProps = {
  doc: Document;
  form: SubjectShareForm;
  initialDraft?: string;
  isTV?: boolean;
  meta: string;
  onClose: () => void;
  onDraftChange?: (draft: string) => void;
  onLoginRequired: (action: string) => void;
  onRecommended: (shareToBroadcast: boolean) => void;
  poster: string | null;
  title: string;
};

type RecommendModalContentProps = Omit<
  SubjectRecommendModalProps,
  "onClose"
> & {
  composer: ReturnType<typeof useShareComposer>;
  titleId: string;
};

const RecommendModalContent = ({
  composer,
  doc,
  form,
  isTV,
  meta,
  onDraftChange,
  onLoginRequired,
  onRecommended,
  poster,
  title,
  titleId,
}: RecommendModalContentProps) => {
  const close = useModalClose();
  const [shareToBroadcast, setShareToBroadcast] = useState(true);
  const { draft, error, saving, setDraft, submit } = composer;
  const noun = isTV ? "剧集" : "电影";

  const handleSubmit = () =>
    submit(
      async (text) => {
        try {
          await submitSubjectRecommendation(doc, form, {
            shareToBroadcast,
            text,
          });
        } catch (error_) {
          if (error_ instanceof SubjectShareLoginRequiredError) {
            onLoginRequired(`推荐这部${noun}`);
            throw new Error("请先登录豆瓣后再推荐", { cause: error_ });
          }
          throw error_;
        }
      },
      () => {
        onRecommended(shareToBroadcast);
        close();
      }
    );

  return (
    <>
      <div class="atv-subject-sheet-handle" />
      <SubjectSocialHeader
        closeDisabled={saving}
        closeLabel="关闭推荐弹窗"
        meta={meta}
        onClose={close}
        poster={poster}
        title={`推荐这部${noun}`}
        titleId={titleId}
        workTitle={title}
      />
      <div class="atv-subject-social-body">
        <div class="atv-subject-rec-card">
          <div class="atv-subject-rec-card-copy">
            <strong>{form.title || title}</strong>
            {form.desc ? <p>{form.desc}</p> : null}
          </div>
        </div>
        <div>
          <label class="atv-subject-field-label" for="atv-rec-textarea">
            推荐附言（选填）
            <span
              class={
                draft.length > MAX_SHARE_LENGTH - 10 ? "is-near-limit" : ""
              }
            >
              {draft.length}/{MAX_SHARE_LENGTH}
            </span>
          </label>
          <textarea
            class="atv-subject-textarea"
            disabled={saving}
            id="atv-rec-textarea"
            maxLength={MAX_SHARE_LENGTH}
            onInput={(event) => {
              const { value } = event.currentTarget;
              setDraft(value);
              onDraftChange?.(value);
            }}
            placeholder="顺便说点什么，分享给关注你的人…"
            rows={3}
            value={draft}
          />
        </div>
        {error ? (
          <div class="atv-subject-inline-error" role="alert">
            {error}
          </div>
        ) : null}
      </div>
      <footer class="atv-subject-social-footer">
        <label class="atv-subject-checkbox-row">
          <input
            checked={shareToBroadcast}
            disabled={saving}
            onChange={(event) =>
              setShareToBroadcast(event.currentTarget.checked)
            }
            type="checkbox"
          />
          同步到豆瓣广播
        </label>
        <div class="atv-subject-social-footer-actions">
          <button
            class="atv-subject-modal-btn is-ghost"
            disabled={saving}
            onClick={close}
            type="button"
          >
            取消
          </button>
          <button
            aria-busy={saving}
            class="atv-subject-modal-btn is-primary atv-busy-btn"
            data-rec-submit="true"
            disabled={saving}
            onClick={() => {
              handleSubmit();
            }}
            type="button"
          >
            <BusyButtonContent busy={saving} busyLabel="正在推荐作品">
              推荐
            </BusyButtonContent>
          </button>
        </div>
      </footer>
    </>
  );
};

const SubjectRecommendModal = ({
  initialDraft = "",
  onClose,
  ...rest
}: SubjectRecommendModalProps) => {
  const titleId = useId();
  const composer = useShareComposer(initialDraft);
  return (
    <ModalShell
      ariaLabelledBy={titleId}
      className="atv-modal-overlay atv-subject-social-overlay"
      focusSurface
      id="atv-subject-recommend-modal"
      onClose={onClose}
      preventClose={composer.saving}
      surfaceClassName="atv-modal atv-subject-social-surface atv-subject-recommend-surface"
    >
      <RecommendModalContent {...rest} composer={composer} titleId={titleId} />
    </ModalShell>
  );
};

export { SubjectRecommendModal };
