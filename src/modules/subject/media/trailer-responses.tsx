import { useLayoutEffect, useRef, useState } from "preact/hooks";

import { CommentEntry } from "@/shared/components/media-responses/comment-panel-controls";
import {
  applyConfirmedLegacyResponse,
  confirmLegacyResponse,
  extractLegacyResponses,
  MediaResponseLoginRequiredError,
  mergeLegacyResponsePagination,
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
  offerOriginalPage: boolean;
  authRevision: number;
  data: MediaResponseData | null;
  error: string;
  href: string;
  onLoginRequired: (action: string) => void;
  selected: boolean;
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
  offerOriginalPage,
  data: detail,
  error,
  href,
  onLoginRequired,
  selected,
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
  const responseSession = useRef<AbortController | null>(null);
  const busy = useRef(false);
  const syncedAuthRevision = useRef(0);
  const needsLogin = Boolean(detail?.loginHref) || !getCk();
  const login = () => onLoginRequired("回应这支预告片");

  useLayoutEffect(() => {
    const controller = new AbortController();
    // eslint-disable-next-line react/immutability -- Invalidate requests when this trailer loses selection.
    responseSession.current = selected ? controller : null;
    // eslint-disable-next-line react/immutability -- Hold the request guard until the current auth state is loaded.
    busy.current = selected && authRevision !== syncedAuthRevision.current;
    setPage({ loading: false, error: "" });
    setEditor((current) =>
      current.sending ? { ...current, sending: false } : current
    );
    if (!busy.current) {
      return () => controller.abort();
    }
    void (async () => {
      try {
        const updated = await readTrailerResponses(href, controller.signal);
        if (!controller.signal.aborted) {
          // eslint-disable-next-line react/immutability -- Record the auth revision confirmed by this read.
          syncedAuthRevision.current = authRevision;
          updateData(href, () => updated);
          setRefreshError("");
        }
      } catch {
        if (!controller.signal.aborted) {
          setRefreshError("登录后暂未能同步回应");
        }
      }
      if (!controller.signal.aborted) {
        busy.current = false;
      }
    })();
    return () => controller.abort();
  }, [authRevision, href, selected, updateData]);

  const loadMore = async (nextHref: string): Promise<void> => {
    const signal = responseSession.current?.signal;
    if (!detail || !signal || busy.current) {
      return;
    }
    // eslint-disable-next-line react/immutability -- Acquire the guard before another event can load or submit.
    busy.current = true;
    setPage({ loading: true, error: "" });
    try {
      const next = await readTrailerResponses(nextHref, signal);
      signal.throwIfAborted();
      updateData(href, (saved) => {
        const current = saved ?? detail;
        const ids = new Set(current.comments.map(({ id }) => id));
        const comments = [
          ...current.comments,
          ...next.comments.filter(({ id }) => !ids.has(id)),
        ];
        return {
          ...current,
          comments,
          commentForm: next.commentForm ?? current.commentForm,
          pagination: mergeLegacyResponsePagination(
            current.pagination,
            next.pagination,
            comments.length
          ),
        };
      });
      setPage({ loading: false, error: "" });
    } catch {
      if (!signal.aborted) {
        setPage({ loading: false, error: "暂时无法载入更多回应" });
      }
    }
    if (!signal.aborted) {
      busy.current = false;
    }
  };

  const submit = async (
    text: string,
    sync: boolean,
    reply: MediaCommentReplyTarget | null
  ): Promise<void> => {
    const form = detail?.commentForm;
    const signal = responseSession.current?.signal;
    if (
      !detail ||
      !signal ||
      busy.current ||
      form?.kind !== "legacy" ||
      !text.trim()
    ) {
      return;
    }
    // eslint-disable-next-line react/immutability -- Acquire the guard synchronously to prevent a second write.
    busy.current = true;
    setEditor((current) => ({ ...current, sending: true, message: "" }));
    try {
      const confirmed = await confirmLegacyResponse(
        document,
        detail,
        form,
        text.trim(),
        sync,
        reply,
        (pageHref) => readTrailerResponses(pageHref, signal),
        { signal }
      );
      signal.throwIfAborted();
      updateData(href, (current) =>
        applyConfirmedLegacyResponse(current ?? detail, confirmed)
      );
      setEditor((current) => ({
        ...current,
        draft: "",
        reply: null,
        open: false,
        sending: false,
        message: "回应已发送",
      }));
    } catch (error_) {
      if (signal.aborted) {
        return;
      }
      if (error_ instanceof MediaResponseLoginRequiredError) {
        login();
      }
      setEditor((current) => ({
        ...current,
        sending: false,
        message: error_ instanceof Error ? error_.message : "回应发送失败",
      }));
    }
    busy.current = false;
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
        {...(offerOriginalPage ? { photoHref: href } : {})}
        subjectLabel="这支预告片"
      />
      {detail ? (
        <footer class="atv-photo-comments-dock">
          {editor.open ? (
            <MediaResponseComposer
              detail={detail}
              draft={editor.draft}
              offerOriginalPage={offerOriginalPage}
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
