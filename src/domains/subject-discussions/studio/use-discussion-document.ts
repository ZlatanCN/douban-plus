import { useEffect, useMemo, useRef, useState } from "preact/hooks";

import type {
  SubjectSuggestItem,
  ReviewImageBlock,
} from "@/domains/review-compose/domain";
import { plainTextOfHtml } from "@/domains/review-compose/draft-serializer";
import type { DiscussionComposeSession } from "@/domains/subject-discussions/compose-api";
import { uploadDiscussionImage } from "@/domains/subject-discussions/compose-api";

import type { DiscussionDraft } from "./discussion-drafts";
import {
  insertDiscussionLink,
  newDiscussionParagraph,
} from "./discussion-editor";
import type { DiscussionBookmark } from "./discussion-editor";

type Blocks = DiscussionDraft["blocks"];
type Insertion = {
  kind: "card" | "link" | "item";
  anchor: string | undefined;
  bookmark: DiscussionBookmark | undefined;
};
const emptyDoc = (session: DiscussionComposeSession): DiscussionDraft => ({
  title: "",
  blocks: [newDiscussionParagraph()],
  episode: String(session.initialEpisodeTagId ?? session.initialEpisode ?? ""),
  tab: session.initialTabId ?? "",
  original: false,
  sendStatus: true,
  explanations: [],
  tags: [],
  anthologyId: "",
});
const errorText = (cause: unknown, fallback: string) =>
  cause instanceof Error ? cause.message : fallback;
const discussionStats = (blocks: Blocks) => {
  let charCount = 0;
  let paragraphs = 0;
  for (const block of blocks) {
    if ("html" in block) {
      const text = plainTextOfHtml(block.html).replaceAll(/\s/gu, "");
      charCount += text.length;
      if (text) {
        paragraphs += 1;
      }
    } else if ("caption" in block) {
      charCount += block.caption.length;
    }
  }
  return { charCount, paragraphs };
};
const validationError = (doc: DiscussionDraft, label: string) => {
  if (!doc.title.trim()) {
    return `请填写${label}标题`;
  }
  if (doc.title.length > 70) {
    return "标题最多 70 字";
  }
  if (
    doc.blocks.every((block) =>
      "html" in block
        ? !plainTextOfHtml(block.html).trim()
        : block.type === "separator"
    )
  ) {
    return `请填写${label}正文`;
  }
  if (
    doc.blocks.some(
      (block) =>
        block.type === "image" && (block.status !== "done" || !block.photoId)
    )
  ) {
    return "请先完成图片上传或移除失败的图片";
  }
  return "";
};
const createHistory = (initial: DiscussionDraft) => {
  let value = initial;
  const past: Blocks[] = [];
  const future: Blocks[] = [];
  let lastEdit = { at: 0, id: "" };
  return {
    past,
    future,
    get: () => value,
    patch: (patch: Partial<DiscussionDraft>) => {
      value = { ...value, ...patch };
      return value;
    },
    record: (before: Blocks, id: string) => {
      const now = Date.now();
      if (!id || lastEdit.id !== id || now - lastEdit.at > 600) {
        past.push(before);
        if (past.length > 100) {
          past.shift();
        }
      }
      lastEdit = { at: now, id };
      future.length = 0;
    },
    reset: () => {
      past.length = 0;
      future.length = 0;
      lastEdit.id = "";
    },
    split: () => {
      lastEdit.id = "";
    },
  };
};
const useDiscussionDocument = (session: DiscussionComposeSession) => {
  const historyState = useMemo(
    () => createHistory(emptyDoc(session)),
    [session]
  );
  const [doc, setDoc] = useState(historyState.get);
  const [nonce, setNonce] = useState(0);
  const [insertion, setInsertion] = useState<Insertion>();
  const uploads = useRef(
    new Map<
      string,
      {
        file: File;
        src: string;
        request?: AbortController;
        result?: Partial<ReviewImageBlock>;
      }
    >()
  );
  const release = () => {
    for (const entry of uploads.current.values()) {
      entry.request?.abort();
      URL.revokeObjectURL(entry.src);
    }
    uploads.current.clear();
  };
  useEffect(() => release, []);
  const change = (patch: Partial<DiscussionDraft>) => {
    setDoc(historyState.patch(patch));
  };
  const update = (fn: (blocks: Blocks) => Blocks) => {
    const before = historyState.get().blocks;
    const next = fn(before);
    if (next === before) {
      return;
    }
    const changed = before.filter((b, i) => b !== next[i]);
    const only =
      changed.length === 1 && before.length === next.length
        ? changed[0]
        : undefined;
    const id =
      only &&
      "html" in only &&
      next.some((b) => b.id === only.id && b.type === only.type)
        ? only.id
        : "";
    historyState.record(before, id);
    change({ blocks: next });
  };
  const history = (undo: boolean) => {
    const { past, future } = historyState;
    const from = undo ? past : future;
    const to = undo ? future : past;
    const next = from.pop();
    if (!next) {
      return;
    }
    to.push(historyState.get().blocks);
    historyState.split();
    change({
      blocks: next.map((block) =>
        block.type === "image"
          ? { ...block, ...uploads.current.get(block.id)?.result }
          : block
      ),
    });
    setNonce((n) => n + 1);
  };
  const restore = (next: DiscussionDraft) => {
    release();
    historyState.reset();
    change(next);
    setNonce((n) => n + 1);
  };
  const insert = (items: Blocks, anchor?: string) => {
    update((blocks) => {
      const i = blocks.findIndex((block) => block.id === anchor);
      const at = i === -1 ? blocks.length : i + 1;
      return [...blocks.slice(0, at), ...items, ...blocks.slice(at)];
    });
  };
  const retryImage = async (id: string) => {
    const entry = uploads.current.get(id);
    if (!entry) {
      return;
    }
    entry.request?.abort();
    const request = new AbortController();
    entry.request = request;
    const patch = (result: Partial<ReviewImageBlock>) => {
      if (request.signal.aborted) {
        return;
      }
      entry.result = result;
      change({
        blocks: historyState
          .get()
          .blocks.map((block) =>
            block.type === "image" && block.id === id
              ? { ...block, ...result }
              : block
          ),
      });
    };
    patch({ status: "uploading", progress: 0, error: "" });
    try {
      const image = await uploadDiscussionImage(
        session,
        entry.file,
        request.signal
      );
      patch({
        status: "done",
        progress: 100,
        photoId: image.id,
        src: image.url,
        error: "",
      });
    } catch (error) {
      patch({ status: "error", error: errorText(error, "图片上传失败") });
    }
  };
  const upload = (files: readonly File[], anchor?: string) => {
    const images = files
      .filter((file) => file.type.startsWith("image/"))
      .map((file): ReviewImageBlock => {
        const id = crypto.randomUUID();
        const src = URL.createObjectURL(file);
        uploads.current.set(id, { file, src });
        return {
          id,
          src,
          type: "image",
          layout: "standard",
          status: "uploading",
          progress: 0,
          caption: "",
        };
      });
    if (!images.length) {
      return;
    }
    insert(images, anchor);
    for (const image of images) {
      void retryImage(image.id);
    }
  };
  const insertLink = (text: string, url: string, item?: SubjectSuggestItem) => {
    update((blocks) =>
      insertDiscussionLink(
        blocks,
        insertion?.anchor,
        text,
        url,
        item,
        insertion?.bookmark
      )
    );
    setNonce((n) => n + 1);
    setInsertion(undefined);
  };
  const insertSubject = (item: SubjectSuggestItem) => {
    if (insertion?.kind === "item") {
      insertLink(`《${item.title}》`, item.url, item);
      return;
    }
    insert(
      [
        {
          type: "subject",
          id: crypto.randomUUID(),
          cover: item.cover,
          ratingReason: item.rating?.reason ?? "",
          ratingValue: item.rating?.value ?? null,
          subjectId: item.id,
          subjectType: item.type,
          summary: item.summary,
          title: item.title,
          url: item.url,
        },
      ],
      insertion?.anchor
    );
    setInsertion(undefined);
  };
  return {
    doc,
    change,
    restore,
    reset: () => {
      const next = emptyDoc(session);
      restore(next);
      return next;
    },
    insertion,
    insertLink,
    insertSubject,
    closeInsert: () => setInsertion(undefined),
    editor: {
      blocks: doc.blocks,
      nonce,
      onChange: update,
      onInsert: (
        kind: Insertion["kind"],
        anchor?: string,
        bookmark?: DiscussionBookmark
      ) => setInsertion({ kind, anchor, bookmark }),
      onUpload: upload,
      onRetryImage: retryImage,
      canUndo: historyState.past.length > 0,
      canRedo: historyState.future.length > 0,
      onUndo: () => history(true),
      onRedo: () => history(false),
    },
  };
};
export { discussionStats, errorText, useDiscussionDocument, validationError };
