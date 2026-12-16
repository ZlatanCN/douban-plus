import { useCallback, useLayoutEffect, useState } from "preact/hooks";

import type {
  SubjectCommentsBrowseOption,
  SubjectCommentsPageData,
} from "@/domains/subject-comments";
import { useInterestMarking } from "@/shared/components/interest-form";
import type { InterestState } from "@/shared/components/interest-form";
import { doubanInterestActions } from "@/shared/components/interest-form/douban-interest";
import { extractInterestState } from "@/shared/components/interest-form/extract-douban-interest";
import { StickyNav } from "@/shared/components/layout";
import { LoginModal } from "@/shared/components/login-modal";
import { ModalSession } from "@/shared/components/modal";
import { useAccount } from "@/shared/hooks/use-account";
import { useModalRequest } from "@/shared/hooks/use-modal-request";
import { handleNativeNavigationLink } from "@/shared/runtime/native-navigation";
import type { CommentVoteResult } from "@/shared/voting/post-comment-vote";

import type { SubjectCommentsNavigationState } from "../runtime/navigation";
import { Comment } from "./comment-card";
import { CommentsFilters } from "./filters";
import { CommentsPageHeader } from "./page-header";
import { CommentsPagination } from "./pagination";

type SubjectCommentsPageProps = {
  data?: SubjectCommentsPageData;
  doc: Document;
  navigation?: SubjectCommentsNavigationState;
  onVote: (commentId: string) => Promise<CommentVoteResult>;
};

type LoginRequest = {
  action: string;
  onAuthenticated?: (interest: InterestState) => void;
};

const SubjectCommentsPage = ({
  data: initialData,
  doc,
  navigation: commentsNavigation,
  onVote,
}: SubjectCommentsPageProps) => {
  const data = commentsNavigation?.data ?? initialData;
  if (!data) {
    throw new Error("短评页缺少阅读数据");
  }
  const [interest, setInterest] = useState(() => extractInterestState(doc));
  const loginAction = useModalRequest<LoginRequest>();
  const account = useAccount(doc, interest.loggedIn);
  const {
    active: activeLogin,
    handleClose: handleCloseLogin,
    handleOpen: handleOpenLogin,
  } = loginAction;
  const requestLogin = useCallback(
    (
      action: string,
      onAuthenticated?: (interest: InterestState) => void
    ): void => {
      handleOpenLogin({
        action,
        ...(onAuthenticated ? { onAuthenticated } : {}),
      });
    },
    [handleOpenLogin]
  );
  const refreshComments = commentsNavigation?.refresh;
  const interestMarking = useInterestMarking({
    adapters: doubanInterestActions,
    loggedIn: interest.loggedIn,
    onInterestChange: setInterest,
    onInterestWritten: () => {
      void refreshComments?.();
    },
    onLoginRequired: requestLogin,
    subjectId: data.subjectId,
    subjectTitle: data.title,
  });
  const pending = commentsNavigation?.pending ?? null;
  const isBrowsingLocked = pending !== null;
  const isBrowseSelected = (option: SubjectCommentsBrowseOption): boolean =>
    pending ? pending.href === option.href : option.active;
  const navigationVersion = commentsNavigation?.version ?? 0;
  const handleRetry = commentsNavigation?.retry;
  const handleDismissNavigationFailure = commentsNavigation?.dismissFailure;
  const handleLoginAuthenticated = useCallback(async (): Promise<void> => {
    let nextInterest: InterestState;
    try {
      const [refreshedInterest] = await Promise.all([
        doubanInterestActions.read(data.subjectId),
        refreshComments?.() ?? Promise.resolve(),
      ]);
      nextInterest = refreshedInterest;
    } catch {
      nextInterest = extractInterestState(doc);
    }
    setInterest(nextInterest);
    activeLogin?.value.onAuthenticated?.(nextInterest);
    handleCloseLogin();
  }, [activeLogin, data.subjectId, doc, handleCloseLogin, refreshComments]);

  const navigateBrowse = (
    event: MouseEvent,
    option: SubjectCommentsBrowseOption
  ): void => {
    if (!commentsNavigation) {
      return;
    }
    handleNativeNavigationLink(event, isBrowsingLocked, () => {
      if (option.active) {
        return;
      }
      if (option.requiresLogin && !interest.loggedIn) {
        requestLogin(`查看${option.label}短评`, () => {
          commentsNavigation.navigate(option.href, option.label);
        });
        return;
      }
      commentsNavigation.navigate(option.href, option.label);
    });
  };

  useLayoutEffect(() => {
    if (navigationVersion === 0) {
      return;
    }
    (doc.defaultView ?? window).scrollTo({ behavior: "auto", top: 0 });
  }, [doc, navigationVersion]);

  const allCommentsHref = `https://movie.douban.com/subject/${data.subjectId}/comments`;

  return (
    <>
      <StickyNav
        controls={{
          account,
          loginOpen: Boolean(activeLogin),
          onLogin: () => requestLogin("查看个人主页"),
        }}
        className="atv-subject-comments-nav"
        doc={doc}
        sections={[]}
        title={data.title}
      />
      <main class="atv-subject-comments">
        <CommentsPageHeader
          isBrowseSelected={isBrowseSelected}
          isBrowsingLocked={isBrowsingLocked}
          navigateBrowse={navigateBrowse}
          onWriteClick={() =>
            interestMarking.callbacks.handleOpenInterest(interest, {
              action: "写短评",
              status: "collect",
            })
          }
          statuses={data.statuses}
          subjectHref={data.subjectHref}
          title={data.title}
          writeActionAvailable={data.writeActionAvailable}
        />
        <div class="atv-subject-comments-layout">
          <CommentsFilters
            isBrowseSelected={isBrowseSelected}
            isBrowsingLocked={isBrowsingLocked}
            navigateBrowse={navigateBrowse}
            scoreFilters={data.scoreFilters}
            sorts={data.sorts}
          />
          <section
            aria-busy={isBrowsingLocked}
            aria-label="短评列表"
            class={`atv-subject-comments-stream atv-progress-rail${isBrowsingLocked ? " is-loading" : ""}`}
          >
            <p aria-live="polite" class="atv-sr-only">
              {pending ? `正在加载${pending.label}短评` : ""}
            </p>
            {commentsNavigation?.failure ? (
              <output class="atv-subject-comments-navigation-failure">
                <span>短评暂未更新，当前结果仍可继续阅读。</span>
                <button onClick={handleRetry} type="button">
                  重试
                </button>
                <button
                  aria-label="关闭提示"
                  onClick={handleDismissNavigationFailure}
                  type="button"
                >
                  ×
                </button>
              </output>
            ) : null}
            <div class="atv-subject-comments-results" key={navigationVersion}>
              {data.comments.length > 0 ? (
                data.comments.map((comment) => (
                  <Comment
                    comment={comment}
                    doc={doc}
                    key={comment.id}
                    onLoginRequired={() => requestLogin("给短评投票")}
                    onVote={onVote}
                  />
                ))
              ) : (
                <div class="atv-subject-comments-empty">
                  <p>这个筛选下暂时没有短评。</p>
                  <a
                    aria-disabled={isBrowsingLocked ? "true" : undefined}
                    href={allCommentsHref}
                    onClick={(event) =>
                      navigateBrowse(event, {
                        active: false,
                        href: allCommentsHref,
                        label: "全部",
                      })
                    }
                  >
                    查看全部短评
                  </a>
                </div>
              )}
              <CommentsPagination
                isBrowsingLocked={isBrowsingLocked}
                navigateBrowse={navigateBrowse}
                pagination={data.pagination}
              />
            </div>
          </section>
        </div>
      </main>
      {activeLogin ? (
        <ModalSession request={activeLogin}>
          <LoginModal
            onAuthenticated={handleLoginAuthenticated}
            onClose={handleCloseLogin}
          />
        </ModalSession>
      ) : null}
      {interestMarking.form}
    </>
  );
};

export { SubjectCommentsPage };
