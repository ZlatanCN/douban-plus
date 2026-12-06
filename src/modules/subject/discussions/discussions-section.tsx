import { classifyDiscussions } from "@/domains/subject-discussions";
import type { DiscussionSource } from "@/domains/subject-discussions";
import type {
  DiscussionActivity,
  DiscussionAuthor,
  DiscussionData,
  DiscussionTopic,
} from "@/modules/subject/domain";
import { Section } from "@/shared/components/layout/section";
import { ModalSession } from "@/shared/components/modal/modal-session";
import { useModalRequest } from "@/shared/hooks/use-modal-request";
import { handleNativeNavigationLink } from "@/shared/runtime/native-navigation";

import { getSubjectSectionCopy } from "../navigation/section-copy";
import { DiscussionModal } from "./discussion-modal";

type DiscussionBoardProps = {
  discussions: DiscussionData;
  onOpenTopic: (topic: DiscussionTopic, trigger: HTMLAnchorElement) => void;
  onOpenAll: (source: DiscussionSource, trigger: HTMLAnchorElement) => void;
};

const DiscussionAuthorLink = ({ author }: { author: DiscussionAuthor }) =>
  author.href ? (
    <a
      class="atv-discussion-author"
      href={author.href}
      rel="noopener"
      target="_blank"
    >
      {author.name}
    </a>
  ) : (
    <span class="atv-discussion-author">{author.name}</span>
  );

const DiscussionActivityTime = ({
  activity,
}: {
  activity: DiscussionActivity;
}) =>
  activity.date && activity.dateTime && activity.time ? (
    <time
      class="atv-discussion-time"
      dateTime={activity.dateTime}
      title={activity.raw}
    >
      <span>{activity.date}</span>
      <span>{activity.time}</span>
    </time>
  ) : (
    <time class="atv-discussion-time" title={activity.raw}>
      {activity.raw}
    </time>
  );

const DiscussionMetadata = ({
  activity,
  author,
  replies,
}: {
  activity?: DiscussionActivity;
  author?: DiscussionAuthor;
  replies?: number;
}) =>
  author || replies !== undefined || activity ? (
    <div class="atv-discussion-meta">
      {author ? <DiscussionAuthorLink author={author} /> : null}
      {replies !== undefined || activity ? (
        <div class="atv-discussion-activity">
          {replies === undefined ? null : (
            <span class="atv-discussion-replies">{`${replies} 回应`}</span>
          )}
          {activity ? <DiscussionActivityTime activity={activity} /> : null}
        </div>
      ) : null}
    </div>
  ) : null;

const DiscussionBoard = ({
  discussions,
  onOpenAll,
  onOpenTopic,
}: DiscussionBoardProps) => {
  const collection = discussions.allDiscussions;
  const source = collection && classifyDiscussions(collection.href);
  return discussions.topics.length || source ? (
    <Section
      actions={
        source && collection ? (
          <a
            aria-haspopup="dialog"
            class="atv-section-more"
            href={collection.href}
            onClick={(event) => {
              const trigger = event.currentTarget;
              handleNativeNavigationLink(event, false, () =>
                onOpenAll(source, trigger)
              );
            }}
            rel="noopener"
            target="_blank"
          >
            查看全部 →
          </a>
        ) : null
      }
      id="atv-discussions"
      {...(collection && !source
        ? { moreLink: { href: collection.href, text: "查看全部 →" } }
        : {})}
      title={getSubjectSectionCopy("discussions")}
    >
      <div class="atv-discussion-board">
        {discussions.topics.map((topic, index) => (
          <article class="atv-discussion-row" key={`${topic.href}-${index}`}>
            <a
              aria-haspopup="dialog"
              aria-label={`打开讨论：${topic.title}`}
              class="atv-discussion-topic-link"
              href={topic.href}
              onClick={(event) => {
                if (
                  event.button !== 0 ||
                  event.metaKey ||
                  event.ctrlKey ||
                  event.shiftKey ||
                  event.altKey
                ) {
                  return;
                }
                event.preventDefault();
                onOpenTopic(topic, event.currentTarget);
              }}
              rel="noopener"
              target="_blank"
            />
            <div class="atv-discussion-copy">
              <div class="atv-discussion-title-row">
                <h3 class="atv-discussion-title">{topic.title}</h3>
                <span aria-hidden="true" class="atv-discussion-arrow">
                  ›
                </span>
              </div>
              <DiscussionMetadata
                {...(topic.activity ? { activity: topic.activity } : {})}
                {...(topic.author ? { author: topic.author } : {})}
                {...(topic.replies === undefined
                  ? {}
                  : { replies: topic.replies })}
              />
            </div>
          </article>
        ))}
      </div>
    </Section>
  ) : null;
};

const DiscussionsSection = ({
  authRevision,
  discussions,
  loggedIn,
  onLoginRequired,
  onOpenAll,
}: {
  authRevision: number;
  discussions: DiscussionData;
  loggedIn: boolean;
  onLoginRequired: (action: string) => void;
  onOpenAll: DiscussionBoardProps["onOpenAll"];
}) => {
  const { active, handleClose, handleOpen } = useModalRequest<{
    topic: DiscussionTopic;
    trigger: HTMLAnchorElement;
  }>();
  return (
    <>
      <DiscussionBoard
        discussions={discussions}
        onOpenAll={onOpenAll}
        onOpenTopic={(topic, trigger) => handleOpen({ topic, trigger })}
      />
      {active ? (
        <ModalSession request={active}>
          <DiscussionModal
            authRevision={authRevision}
            key={active.value.topic.href}
            loggedIn={loggedIn}
            onClose={() => {
              handleClose();
              requestAnimationFrame(() =>
                active.value.trigger.focus({ preventScroll: true })
              );
            }}
            onLoginRequired={onLoginRequired}
            topic={active.value.topic}
          />
        </ModalSession>
      ) : null}
    </>
  );
};

export { DiscussionsSection };
