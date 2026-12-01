import { useEffect, useState } from "preact/hooks";

import { CommentEntry } from "@/shared/components/media-responses/comment-panel-controls";
import {
  extractLegacyResponses,
  MediaResponseLoginRequiredError,
  postLegacyResponse,
} from "@/shared/components/media-responses/legacy-responses";
import {
  MediaResponseComposer,
  MediaResponsesList,
} from "@/shared/components/media-responses/response-panel";
import type {
  MediaCommentReplyTarget,
  MediaResponseData,
} from "@/shared/components/media-responses/types";
import { getCk } from "@/shared/utils/request";

type TrailerResponsesProps = {
  active: boolean;
  authRevision: number;
  data: MediaResponseData | null;
  error: string;
  href: string;
  onLoginRequired: (action: string) => void;
  updateData: (
    href: string,
    update: (current: MediaResponseData | null) => MediaResponseData
  ) => void;
};

const readTrailerResponses = async (
  href: string,
  signal?: AbortSignal
): Promise<MediaResponseData> => {
  const response = await fetch(href, {
    credentials: "same-origin",
    ...(signal ? { signal } : {}),
  });
  if (!response.ok) {
    throw new Error("暂时无法加载预告片回应");
  }
  const doc = new DOMParser().parseFromString(
    await response.text(),
    "text/html"
  );
  if (!doc.querySelector("#comments, #add_comment")) {
    throw new Error("暂时无法读取预告片回应");
  }
  return extractLegacyResponses(doc, new URL(href));
};

const TrailerResponses = ({
  active,
  authRevision,
  data: detail,
  error,
  href,
  onLoginRequired,
  updateData,
}: TrailerResponsesProps) => {
  const [refreshError, setRefreshError] = useState("");
  const [page, setPage] = useState({ loading: false, error: "" });
  const [editor, setEditor] = useState({
    open: false,
    draft: "",
    sync: false,
    sending: false,
    message: "",
    reply: null as MediaCommentReplyTarget | null,
  });
  const needsLogin = Boolean(detail?.loginHref) || !getCk();
  const login = () => onLoginRequired("回应这支预告片");

  useEffect(() => {
    if (authRevision === 0) {
      return;
    }
    const controller = new AbortController();
    void (async () => {
      try {
        const updated = await readTrailerResponses(href, controller.signal);
        if (!controller.signal.aborted) {
          updateData(href, () => updated);
          setRefreshError("");
        }
      } catch {
        if (!controller.signal.aborted) {
          setRefreshError("登录后暂未能同步回应");
        }
      }
    })();
    return () => controller.abort();
  }, [authRevision, href, updateData]);

  const loadMore = async (nextHref: string): Promise<void> => {
    if (!detail || page.loading) {
      return;
    }
    setPage({ loading: true, error: "" });
    try {
      const next = await readTrailerResponses(nextHref);
      updateData(href, (current) => {
        const previous = current ?? detail;
        const ids = new Set(previous.comments.map(({ id }) => id));
        return {
          ...previous,
          commentForm: next.commentForm ?? previous.commentForm,
          comments: [
            ...previous.comments,
            ...next.comments.filter(({ id }) => !ids.has(id)),
          ],
          pagination: {
            ...next.pagination,
            totalComments:
              next.pagination.totalComments ??
              previous.pagination.totalComments,
          },
        };
      });
      setPage({ loading: false, error: "" });
    } catch {
      setPage({ loading: false, error: "暂时无法载入更多回应" });
    }
  };

  const submit = async (
    text: string,
    sync: boolean,
    reply: MediaCommentReplyTarget | null
  ): Promise<void> => {
    const form = detail?.commentForm;
    if (editor.sending || form?.kind !== "legacy" || !text.trim()) {
      return;
    }
    setEditor((current) => ({ ...current, sending: true, message: "" }));
    try {
      const { html, url } = await postLegacyResponse(
        document,
        form,
        text.trim(),
        sync,
        reply
      );
      const updated = extractLegacyResponses(
        new DOMParser().parseFromString(html, "text/html"),
        url
      );
      updateData(href, () => updated);
      setEditor((current) => ({
        ...current,
        draft: "",
        reply: null,
        open: false,
        sending: false,
        message: "回应已发送",
      }));
    } catch (error_) {
      if (error_ instanceof MediaResponseLoginRequiredError) {
        login();
      }
      setEditor((current) => ({
        ...current,
        sending: false,
        message: error_ instanceof Error ? error_.message : "回应发送失败",
      }));
    }
  };

  const openEditor = (reply: MediaCommentReplyTarget | null = null): void => {
    if (needsLogin) {
      login();
      return;
    }
    setEditor((current) => ({ ...current, open: true, reply, message: "" }));
  };
  const closeEditor = (): void =>
    setEditor((current) => ({ ...current, open: false, reply: null }));

  return (
    <>
      <MediaResponsesList
        active={active}
        detail={detail}
        error={error}
        isNavigating={page.loading}
        onLoadMore={loadMore}
        onReply={(comment) =>
          openEditor({
            author: comment.author,
            cid: comment.id,
            content: comment.content,
            start: comment.start,
          })
        }
        pageError={page.error}
        photoHref={href}
        subjectLabel="这支预告片"
      />
      {detail ? (
        <footer class="atv-photo-comments-dock">
          {editor.open ? (
            <MediaResponseComposer
              detail={detail}
              draft={editor.draft}
              isLoginRequired={needsLogin}
              isSubmitting={editor.sending}
              message={editor.message}
              onCancelComposer={closeEditor}
              onCancelReply={() =>
                setEditor((current) => ({ ...current, reply: null }))
              }
              onDraftChange={(draft) =>
                setEditor((current) => ({ ...current, draft }))
              }
              onLoginRequired={onLoginRequired}
              onSubmit={submit}
              onSyncToBroadcastChange={(sync) =>
                setEditor((current) => ({ ...current, sync }))
              }
              replyTarget={editor.reply}
              subjectLabel="这支预告片"
              syncToBroadcast={editor.sync}
            />
          ) : (
            <CommentEntry label="写下回应" onClick={() => openEditor()} />
          )}
          {!editor.open && (editor.message || refreshError) ? (
            <output class="atv-photo-comment-status">
              {editor.message || refreshError}
            </output>
          ) : null}
        </footer>
      ) : null}
    </>
  );
};

export { readTrailerResponses, TrailerResponses };
