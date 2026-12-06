import { extractNoteId, NoteContentModal } from "@/domains/note-reader";
import type { NoteSeed } from "@/domains/note-reader";
import { postReviewVote, ReviewContentModal } from "@/domains/review-reader";
import type { Review } from "@/domains/review-reader";
import { Stars } from "@/shared/components/common/stars";
import { Section } from "@/shared/components/layout/section";
import { ModalSession } from "@/shared/components/modal";
import { useModalRequest } from "@/shared/hooks/use-modal-request";
import { isPlainPrimaryClick } from "@/shared/utils/click";

import type {
  PeopleIdentity,
  PeopleNoteItem,
  PeopleNotesSection,
  PeopleReviewItem,
  PeopleReviewsSection,
} from "../domain";
import { buildPeopleProfileUrl, extractSubjectIdFromHref } from "../domain";
import { ArtifactArtwork } from "./shelves";

const IconComment = () => (
  <svg
    aria-hidden="true"
    fill="none"
    height="13"
    stroke="currentColor"
    stroke-linecap="round"
    stroke-linejoin="round"
    stroke-width="1.65"
    viewBox="0 0 24 24"
    width="13"
  >
    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
  </svg>
);

const toReviewArtworkItem = (review: PeopleReviewItem) => ({
  cover: review.poster,
  isDefaultCover: review.isDefaultCover,
  subtitle: null,
  title: review.subjectTitle || review.title,
});

const toReaderReview = (
  item: PeopleReviewItem,
  identity: PeopleIdentity
): Review => ({
  avatar: identity.avatar ?? "",
  content: item.excerpt,
  id: item.id,
  link: buildPeopleProfileUrl(identity),
  name: identity.name,
  ratingWord: "",
  reply:
    item.replyCount === null
      ? null
      : { href: item.reviewUrl, label: `${item.replyCount}回应` },
  reviewUrl: item.reviewUrl,
  spoiler: false,
  stars: item.stars ?? 0,
  time: "",
  title: item.title,
  usefulCount: 0,
  uselessCount: 0,
});

const ReplyCountChip = ({ count }: { count: number | null }) => {
  if (count === null) {
    return null;
  }
  return (
    <div class="atv-people-writing-foot">
      <span aria-label={`${count} 条回应`} class="atv-people-count-chip">
        <IconComment />
        <span>{count}</span>
      </span>
    </div>
  );
};

const ReviewSubjectMeta = ({ review }: { review: PeopleReviewItem }) => {
  if (!review.subjectTitle) {
    return null;
  }
  return (
    <span class="atv-people-review-subject">
      评《
      {review.subjectHref ? (
        <a
          class="atv-people-review-inline-link"
          href={review.subjectHref}
          rel="noopener noreferrer"
          target="_blank"
        >
          {review.subjectTitle}
        </a>
      ) : (
        review.subjectTitle
      )}
      》
    </span>
  );
};

type ReviewBookletCardProps = {
  onOpenReview: (review: PeopleReviewItem) => void;
  review: PeopleReviewItem;
};

const ReviewBookletCard = ({
  onOpenReview,
  review,
}: ReviewBookletCardProps) => (
  <article class="atv-people-booklet-card">
    <button
      aria-label={`阅读评论：${review.title}`}
      class="atv-people-booklet-open-btn"
      onClick={() => onOpenReview(review)}
      type="button"
    />
    <div class="atv-people-mini-case-wrap">
      <div aria-hidden="true" class="atv-people-mini-disc-peek" />
      <div class="atv-people-mini-case">
        <div class="atv-people-phys-cover-inlay">
          <ArtifactArtwork item={toReviewArtworkItem(review)} />
        </div>
      </div>
    </div>
    <div class="atv-people-review-body-col">
      <h4 class="atv-people-review-title">{review.title}</h4>
      <div class="atv-people-review-meta">
        <ReviewSubjectMeta review={review} />
        {review.stars && review.stars > 0 ? (
          <Stars
            className="atv-people-review-stars"
            outOfFive
            score={review.stars}
          />
        ) : null}
        <a
          class="atv-people-review-native-link"
          href={review.reviewUrl}
          rel="noopener noreferrer"
          target="_blank"
        >
          原文
        </a>
      </div>
      {review.excerpt ? (
        <p class="atv-people-writing-excerpt">{review.excerpt}</p>
      ) : null}
      <ReplyCountChip count={review.replyCount} />
    </div>
  </article>
);

const ReviewsColumn = ({
  onOpenReview,
  reviews,
  showColumnAll,
}: {
  onOpenReview: (review: PeopleReviewItem) => void;
  reviews: PeopleReviewsSection;
  showColumnAll: boolean;
}) => (
  <div>
    <h3 class="atv-people-writing-col-title">
      <span>评论</span>
      <span class="atv-people-writing-col-meta">
        {reviews.totalCount === null ? null : (
          <span class="atv-section-h-meta">{reviews.totalCount}</span>
        )}
        {showColumnAll && reviews.allHref ? (
          <a
            class="atv-section-more"
            href={reviews.allHref}
            rel="noopener noreferrer"
            target="_blank"
          >
            全部
          </a>
        ) : null}
      </span>
    </h3>
    <div class="atv-people-booklet-stack">
      {reviews.items.map((review) => (
        <ReviewBookletCard
          key={review.id}
          onOpenReview={onOpenReview}
          review={review}
        />
      ))}
    </div>
  </div>
);

const toNoteSeed = (
  item: PeopleNoteItem,
  identity: PeopleIdentity
): NoteSeed | null => {
  const id = extractNoteId(item.href);
  if (!id) {
    return null;
  }
  return {
    author: identity.name,
    authorHref: buildPeopleProfileUrl(identity),
    avatar: identity.avatar ?? "",
    date: item.date ?? "",
    href: item.href,
    id,
    replyCount: item.replyCount,
    title: item.title,
  };
};

const ManuscriptNoteCard = ({
  note,
  onOpenNote,
}: {
  note: PeopleNoteItem;
  onOpenNote: (note: PeopleNoteItem) => void;
}) => {
  const canOpenInModal = Boolean(extractNoteId(note.href));
  return (
    <a
      class="atv-people-manuscript-sheet"
      href={note.href}
      onClick={
        canOpenInModal
          ? (event) => {
              if (isPlainPrimaryClick(event)) {
                event.preventDefault();
                onOpenNote(note);
              }
            }
          : undefined
      }
      rel="noopener noreferrer"
      target="_blank"
    >
      <div class="atv-people-manuscript-top">
        <h4 class="atv-people-note-title">{note.title}</h4>
        {note.date ? (
          <span class="atv-people-note-date">{note.date}</span>
        ) : null}
      </div>
      {note.excerpt ? (
        <p class="atv-people-writing-excerpt">{note.excerpt}</p>
      ) : null}
      <ReplyCountChip count={note.replyCount} />
    </a>
  );
};

const NotesColumn = ({
  notes,
  onOpenNote,
  showColumnAll,
}: {
  notes: PeopleNotesSection;
  onOpenNote: (note: PeopleNoteItem) => void;
  showColumnAll: boolean;
}) => (
  <div>
    <h3 class="atv-people-writing-col-title">
      <span>日记</span>
      {showColumnAll && notes.allHref ? (
        <span class="atv-people-writing-col-meta">
          <a
            class="atv-section-more"
            href={notes.allHref}
            rel="noopener noreferrer"
            target="_blank"
          >
            全部
          </a>
        </span>
      ) : null}
    </h3>
    <div class="atv-people-manuscript-stack">
      {notes.items.map((note) => (
        <ManuscriptNoteCard
          key={note.href}
          note={note}
          onOpenNote={onOpenNote}
        />
      ))}
    </div>
  </div>
);

type WritingSectionProps = {
  authRevision?: number;
  canVote: () => boolean;
  isAuthenticated: boolean;
  notes: PeopleNotesSection | null;
  onRequireLogin: (action: string, onAuthenticated?: () => void) => void;
  profileIdentity: PeopleIdentity;
  reviews: PeopleReviewsSection | null;
};

const WritingSection = ({
  authRevision = 0,
  canVote,
  isAuthenticated,
  notes,
  onRequireLogin,
  profileIdentity,
  reviews,
}: WritingSectionProps) => {
  const activeReview = useModalRequest<PeopleReviewItem>();
  const activeNote = useModalRequest<NoteSeed>();
  const hasReviews = Boolean(reviews?.items.length);
  const hasNotes = Boolean(notes?.items.length);
  const hasBothColumns = hasReviews && hasNotes;
  const singleColumnMoreHref = hasBothColumns
    ? null
    : (reviews?.allHref ?? notes?.allHref ?? null);
  const selected = activeReview.active;
  const selectedNote = activeNote.active;

  const handleOpenNote = (item: PeopleNoteItem): void => {
    const seed = toNoteSeed(item, profileIdentity);
    if (seed) {
      activeNote.handleOpen(seed);
    }
  };

  return (
    <>
      <Section
        id="atv-people-writing"
        {...(singleColumnMoreHref
          ? { moreLink: { href: singleColumnMoreHref, text: "全部" } }
          : {})}
        title="评论与日记"
      >
        <div
          class={
            hasBothColumns
              ? "atv-people-writing-grid"
              : "atv-people-writing-grid is-single"
          }
        >
          {hasReviews && reviews ? (
            <ReviewsColumn
              onOpenReview={activeReview.handleOpen}
              reviews={reviews}
              showColumnAll={hasBothColumns}
            />
          ) : null}
          {hasNotes && notes ? (
            <NotesColumn
              notes={notes}
              onOpenNote={handleOpenNote}
              showColumnAll={hasBothColumns}
            />
          ) : null}
        </div>
      </Section>

      {selected ? (
        <ModalSession request={selected}>
          <ReviewContentModal
            canVote={canVote}
            isAuthenticated={isAuthenticated}
            key={selected.value.id}
            onAuthenticationRequired={(_review, _direction, resumeVote) =>
              onRequireLogin("给影评投票", resumeVote)
            }
            onClose={activeReview.handleClose}
            onCommentLoginRequired={(action) => onRequireLogin(action)}
            onVote={(rid, direction) =>
              postReviewVote(
                extractSubjectIdFromHref(selected.value.subjectHref),
                rid,
                direction,
                selected.value.reviewUrl
              )
            }
            review={toReaderReview(selected.value, profileIdentity)}
          />
        </ModalSession>
      ) : null}

      {selectedNote ? (
        <ModalSession request={selectedNote}>
          <NoteContentModal
            authRevision={authRevision}
            isAuthenticated={isAuthenticated}
            key={selectedNote.value.id}
            note={selectedNote.value}
            onClose={activeNote.handleClose}
            onLoginRequired={onRequireLogin}
          />
        </ModalSession>
      ) : null}
    </>
  );
};

export { WritingSection };
