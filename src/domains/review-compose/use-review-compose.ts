import { useCallback, useEffect, useRef, useState } from "preact/hooks";

import type { SubjectReview } from "@/domains/subject-reviews";

import {
  fetchReviewCaptcha,
  fetchReviewVideoInfo,
  fetchSubjectSuggestions,
  readReviewComposeSession,
  submitReview,
  uploadReviewImage,
} from "./compose-api";
import type {
  ReviewComposeBlock,
  ReviewComposeDocument,
  ReviewComposeSession,
  ReviewImageBlock,
  ReviewTextBlockType,
  SubjectSuggestItem,
} from "./domain";
import {
  isReviewDocumentBlank,
  isTextBlock,
  plainTextOfHtml,
  validateReviewDocument,
} from "./draft-serializer";

const STAR_VERDICTS = ["", "很差", "较差", "还行", "推荐", "力荐"] as const;
const DRAFT_KEY_PREFIX = "atv:review-draft:";
const MAX_HISTORY = 40;

type ComposePhase =
  | "loading"
  | "unauthenticated"
  | "error"
  | "editing"
  | "submitting"
  | "success";

type ActiveSubmodal =
  | null
  | { kind: "video" }
  | { kind: "subject" }
  | { kind: "link"; initialText: string; initialUrl: string; hasLink: boolean }
  | { kind: "confirm-intro" }
  | { kind: "confirm-clear" };

let blockSequence = 0;
const createBlockId = () => {
  blockSequence += 1;
  return `blk${blockSequence}`;
};

const createEmptyDocument = (): ReviewComposeDocument => ({
  aiGenerated: false,
  blocks: [{ html: "", id: createBlockId(), type: "p" }],
  donate: false,
  intro: "",
  original: false,
  rating: 0,
  showIntro: false,
  spoiler: false,
  title: "",
});

const cloneDocument = (doc: ReviewComposeDocument): ReviewComposeDocument => ({
  ...doc,
  blocks: doc.blocks.map((block) => ({ ...block })),
});

const readStoredDraft = (subjectId: string): ReviewComposeDocument | null => {
  try {
    const raw = window.localStorage.getItem(`${DRAFT_KEY_PREFIX}${subjectId}`);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<ReviewComposeDocument>;
    if (!Array.isArray(parsed.blocks) || parsed.blocks.length === 0) {
      return null;
    }
    const normalizedBlocks = parsed.blocks.map((blk) => {
      const idMatch = /^blk(?<seq>\d+)$/u.exec(blk.id);
      if (idMatch?.groups?.seq) {
        blockSequence = Math.max(blockSequence, Number(idMatch.groups.seq));
      }
      return blk.type === "image"
        ? {
            ...blk,
            status:
              blk.status === "uploading" ? ("error" as const) : blk.status,
          }
        : blk;
    });
    return {
      aiGenerated: Boolean(parsed.aiGenerated),
      blocks: normalizedBlocks,
      donate: Boolean(parsed.donate),
      intro: typeof parsed.intro === "string" ? parsed.intro : "",
      original: Boolean(parsed.original),
      rating: typeof parsed.rating === "number" ? parsed.rating : 0,
      showIntro: Boolean(parsed.showIntro),
      spoiler: Boolean(parsed.spoiler),
      title: typeof parsed.title === "string" ? parsed.title : "",
    };
  } catch {
    return null;
  }
};

const writeStoredDraft = (
  subjectId: string,
  doc: ReviewComposeDocument
): void => {
  try {
    if (!doc.title.trim() && !doc.intro.trim() && isReviewDocumentBlank(doc)) {
      window.localStorage.removeItem(`${DRAFT_KEY_PREFIX}${subjectId}`);
      return;
    }
    const persistable: ReviewComposeDocument = {
      ...doc,
      blocks: doc.blocks.map((block) =>
        block.type === "image" && block.src.startsWith("blob:")
          ? { ...block, src: "" }
          : block
      ),
    };
    window.localStorage.setItem(
      `${DRAFT_KEY_PREFIX}${subjectId}`,
      JSON.stringify(persistable)
    );
  } catch {
    // Ignore storage quota errors cleanly.
  }
};

const removeStoredDraft = (subjectId: string): void => {
  try {
    window.localStorage.removeItem(`${DRAFT_KEY_PREFIX}${subjectId}`);
  } catch {
    // Ignore storage errors cleanly.
  }
};

const toOptimisticSubjectReview = (
  session: ReviewComposeSession,
  doc: ReviewComposeDocument,
  reviewId: string,
  reviewUrl: string
): SubjectReview => {
  const firstText = doc.blocks.find(
    (block) => isTextBlock(block) && plainTextOfHtml(block.html).trim()
  );
  const excerptSource =
    (doc.showIntro && doc.intro.trim()) ||
    (firstText && isTextBlock(firstText)
      ? plainTextOfHtml(firstText.html).trim()
      : "");
  const content =
    excerptSource.length > 140
      ? `${excerptSource.slice(0, 140)}…`
      : excerptSource;
  const stars = session.subject.isReleased ? doc.rating : 0;
  return {
    author: {
      avatar: session.user.avatar || null,
      href: session.user.id
        ? `https://www.douban.com/people/${session.user.id}/`
        : null,
      name: session.user.name,
    },
    content,
    href:
      reviewUrl ||
      `https://movie.douban.com/review/${encodeURIComponent(reviewId)}/`,
    id: reviewId,
    ratingWord: STAR_VERDICTS[stars] ?? "",
    reply: null,
    spoiler: doc.spoiler,
    stars,
    time: "刚刚",
    title: doc.title.trim(),
    usefulCount: 0,
    uselessCount: 0,
  };
};

type EditorState = {
  activeBlockId: string;
  doc: ReviewComposeDocument;
  future: ReviewComposeDocument[];
  past: ReviewComposeDocument[];
  saveVersion: number;
};

const createInitialEditorState = (
  initialDoc = createEmptyDocument()
): EditorState => ({
  activeBlockId: initialDoc.blocks[0]?.id ?? "",
  doc: initialDoc,
  future: [],
  past: [],
  saveVersion: 0,
});

const useReviewCompose = ({
  authRevision = 0,
  onPublished,
  subjectId,
}: {
  authRevision?: number;
  onPublished?: (review: SubjectReview) => void;
  subjectId: string;
}) => {
  const [phase, setPhase] = useState<ComposePhase>("loading");
  const [session, setSession] = useState<ReviewComposeSession | null>(null);
  const [editor, setEditor] = useState<EditorState>(() =>
    createInitialEditorState()
  );
  const [validationMsg, setValidationMsg] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [restoredDraftBanner, setRestoredDraftBanner] = useState(false);
  const [savingDot, setSavingDot] = useState(false);
  const [captchaRequired, setCaptchaRequired] = useState(false);
  const [captchaId, setCaptchaId] = useState("");
  const [captchaImage, setCaptchaImage] = useState("");
  const [captchaInput, setCaptchaInput] = useState("");
  const [focusRequest, setFocusRequest] = useState<{
    blockId: string;
    nonce: number;
    position: "start" | "end";
  } | null>(null);
  const [domSyncNonce, setDomSyncNonce] = useState(0);
  const [submodal, setSubmodal] = useState<ActiveSubmodal>(null);
  const [attempt, setAttempt] = useState(0);

  const uploadControllers = useRef(new Map<string, AbortController>());
  const uploadFilesMap = useRef(new Map<string, File>());
  const submitControllers = useRef(new Set<AbortController>());

  useEffect(() => {
    const controller = new AbortController();
    const activeUploads = uploadControllers.current;
    const activeSubmits = submitControllers.current;
    setPhase("loading");
    setSubmitError("");

    void (async () => {
      try {
        const nextSession = await readReviewComposeSession(
          subjectId,
          controller.signal
        );
        if (controller.signal.aborted) {
          return;
        }
        if (!nextSession) {
          setSession(null);
          setPhase("unauthenticated");
          return;
        }
        setSession(nextSession);
        setCaptchaRequired(nextSession.needCaptcha);
        let initCapId = nextSession.captchaId;
        let initCapImg = nextSession.captchaImage;
        if (nextSession.needCaptcha && (!initCapId || !initCapImg)) {
          try {
            const cap = await fetchReviewCaptcha(
              controller.signal,
              `https://movie.douban.com/subject/${subjectId}/new_review`
            );
            initCapId = cap.token;
            initCapImg = cap.url;
          } catch {
            // Keep placeholder if initial captcha fetch fails.
          }
          if (controller.signal.aborted) {
            return;
          }
        }
        setCaptchaId(initCapId);
        setCaptchaImage(initCapImg);
        const restored = readStoredDraft(subjectId);
        const initialDoc = restored ?? createEmptyDocument();
        setEditor(createInitialEditorState(initialDoc));
        setRestoredDraftBanner(Boolean(restored));
        setDomSyncNonce((n) => n + 1);
        setPhase("editing");
      } catch {
        if (!controller.signal.aborted) {
          setPhase("error");
        }
      }
    })();

    return () => {
      controller.abort();
      for (const req of activeSubmits) {
        req.abort();
      }
      activeSubmits.clear();
      for (const req of activeUploads.values()) {
        req.abort();
      }
      activeUploads.clear();
    };
  }, [attempt, authRevision, subjectId]);

  useEffect(() => {
    if (editor.saveVersion === 0 || phase !== "editing") {
      return;
    }
    writeStoredDraft(subjectId, editor.doc);
    setSavingDot(true);
    const timerId = window.setTimeout(() => setSavingDot(false), 650);
    return () => window.clearTimeout(timerId);
  }, [editor.doc, editor.saveVersion, phase, subjectId]);

  const setActiveBlockId = useCallback((blockId: string) => {
    setEditor((prev) =>
      prev.activeBlockId === blockId
        ? prev
        : { ...prev, activeBlockId: blockId }
    );
  }, []);

  const commitDoc = useCallback(
    (
      updater: (prev: ReviewComposeDocument) => ReviewComposeDocument,
      options?: {
        nextActiveBlockId?: string;
        recordHistory?: boolean;
        syncDom?: boolean;
      }
    ) => {
      setEditor((prev) => {
        const nextDoc = updater(prev.doc);
        const recordHistory = options?.recordHistory !== false;
        return {
          activeBlockId: options?.nextActiveBlockId ?? prev.activeBlockId,
          doc: nextDoc,
          future: recordHistory ? [] : prev.future,
          past: recordHistory
            ? [...prev.past.slice(-(MAX_HISTORY - 1)), cloneDocument(prev.doc)]
            : prev.past,
          saveVersion: prev.saveVersion + 1,
        };
      });
      if (options?.syncDom) {
        setDomSyncNonce((n) => n + 1);
      }
    },
    []
  );

  const requestFocus = useCallback(
    (blockId: string, position: "start" | "end" = "end") => {
      setActiveBlockId(blockId);
      setFocusRequest((prev) => ({
        blockId,
        nonce: (prev?.nonce ?? 0) + 1,
        position,
      }));
    },
    [setActiveBlockId]
  );

  const undo = useCallback(() => {
    setEditor((prev) => {
      const last = prev.past.at(-1);
      if (!last) {
        return prev;
      }
      const nextActive = last.blocks.some((b) => b.id === prev.activeBlockId)
        ? prev.activeBlockId
        : (last.blocks.find(isTextBlock)?.id ?? last.blocks[0]?.id ?? "");
      return {
        activeBlockId: nextActive,
        doc: last,
        future: [cloneDocument(prev.doc), ...prev.future],
        past: prev.past.slice(0, -1),
        saveVersion: prev.saveVersion + 1,
      };
    });
    setDomSyncNonce((n) => n + 1);
  }, []);

  const redo = useCallback(() => {
    setEditor((prev) => {
      const [first, ...rest] = prev.future;
      if (!first) {
        return prev;
      }
      const nextActive = first.blocks.some((b) => b.id === prev.activeBlockId)
        ? prev.activeBlockId
        : (first.blocks.find(isTextBlock)?.id ?? first.blocks[0]?.id ?? "");
      return {
        activeBlockId: nextActive,
        doc: first,
        future: rest,
        past: [...prev.past, cloneDocument(prev.doc)],
        saveVersion: prev.saveVersion + 1,
      };
    });
    setDomSyncNonce((n) => n + 1);
  }, []);

  const insertAtomicAfterActive = useCallback(
    (block: ReviewComposeBlock, options?: { syncDom?: boolean }) => {
      const tailId = createBlockId();
      commitDoc(
        (prev) => {
          const idx = prev.blocks.findIndex(
            (b) => b.id === editor.activeBlockId
          );
          const pos = idx === -1 ? prev.blocks.length : idx + 1;
          const tail: ReviewComposeBlock = { html: "", id: tailId, type: "p" };
          const blocks = [...prev.blocks];
          blocks.splice(pos, 0, block, tail);
          return { ...prev, blocks };
        },
        { nextActiveBlockId: tailId, syncDom: options?.syncDom ?? false }
      );
      requestFocus(tailId, "start");
    },
    [commitDoc, editor.activeBlockId, requestFocus]
  );

  const patchImageBlock = useCallback(
    (blockId: string, patch: Partial<ReviewImageBlock>) => {
      setEditor((prev) => ({
        ...prev,
        doc: {
          ...prev.doc,
          blocks: prev.doc.blocks.map((blk) =>
            blk.id === blockId && blk.type === "image"
              ? { ...blk, ...patch }
              : blk
          ),
        },
        saveVersion: prev.saveVersion + 1,
      }));
    },
    []
  );

  const startUploadForBlock = useCallback(
    (blockId: string, file: File) => {
      if (!session) {
        return;
      }
      uploadControllers.current.get(blockId)?.abort();
      const ctrl = new AbortController();
      uploadControllers.current.set(blockId, ctrl);
      uploadFilesMap.current.set(blockId, file);

      void (async () => {
        try {
          const uploaded = await uploadReviewImage(
            session,
            file,
            ctrl.signal,
            (progress) => {
              patchImageBlock(blockId, { progress });
            }
          );
          uploadControllers.current.delete(blockId);
          if (!ctrl.signal.aborted) {
            patchImageBlock(blockId, {
              error: "",
              photoId: uploaded.photoId,
              progress: 100,
              src: uploaded.src,
              status: "done",
            });
            setValidationMsg((msg) => (msg === "还有图片没传完" ? "" : msg));
          }
        } catch (error) {
          uploadControllers.current.delete(blockId);
          if (!ctrl.signal.aborted) {
            patchImageBlock(blockId, {
              error: error instanceof Error ? error.message : "上传失败",
              status: "error",
            });
          }
        }
      })();
    },
    [patchImageBlock, session]
  );

  const addImageFiles = useCallback(
    (files: readonly File[]) => {
      const valid = files.filter((file) => file.type.startsWith("image/"));
      if (valid.length === 0) {
        return;
      }
      const pending: { file: File; id: string }[] = [];
      const inserted: ReviewComposeBlock[] = [];
      for (const file of valid) {
        const id = createBlockId();
        const previewSrc =
          typeof URL.createObjectURL === "function"
            ? URL.createObjectURL(file)
            : "";
        inserted.push({
          caption: "",
          id,
          layout: "standard",
          progress: 5,
          src: previewSrc,
          status: "uploading",
          type: "image",
        });
        pending.push({ file, id });
      }
      const tailId = createBlockId();
      commitDoc(
        (prev) => {
          const idx = prev.blocks.findIndex(
            (b) => b.id === editor.activeBlockId
          );
          const pos = idx === -1 ? prev.blocks.length : idx + 1;
          const blocks = [...prev.blocks];
          blocks.splice(pos, 0, ...inserted, {
            html: "",
            id: tailId,
            type: "p",
          });
          return { ...prev, blocks };
        },
        { nextActiveBlockId: tailId }
      );
      requestFocus(tailId, "start");
      for (const item of pending) {
        startUploadForBlock(item.id, item.file);
      }
    },
    [commitDoc, editor.activeBlockId, requestFocus, startUploadForBlock]
  );

  const retryImageUpload = useCallback(
    (blockId: string) => {
      const file = uploadFilesMap.current.get(blockId);
      if (!file) {
        return;
      }
      patchImageBlock(blockId, { error: "", progress: 8, status: "uploading" });
      startUploadForBlock(blockId, file);
    },
    [patchImageBlock, startUploadForBlock]
  );

  const deleteBlock = useCallback((blockId: string) => {
    uploadControllers.current.get(blockId)?.abort();
    uploadControllers.current.delete(blockId);
    uploadFilesMap.current.delete(blockId);
    setEditor((prev) => {
      const filtered = prev.doc.blocks.filter((b) => b.id !== blockId);
      let nextBlocks = filtered;
      let nextFocus: string;
      if (filtered.length === 0) {
        const fallbackId = createBlockId();
        nextFocus = fallbackId;
        nextBlocks = [{ html: "", id: fallbackId, type: "p" }];
      } else {
        const firstText = filtered.find(isTextBlock);
        nextFocus = firstText?.id ?? filtered[0]?.id ?? "";
      }
      return {
        activeBlockId: nextFocus,
        doc: { ...prev.doc, blocks: nextBlocks },
        future: [],
        past: [...prev.past.slice(-(MAX_HISTORY - 1)), cloneDocument(prev.doc)],
        saveVersion: prev.saveVersion + 1,
      };
    });
    setDomSyncNonce((n) => n + 1);
  }, []);

  const setBlockType = useCallback(
    (blockId: string, nextType: ReviewTextBlockType) => {
      commitDoc(
        (prev) => ({
          ...prev,
          blocks: prev.blocks.map((blk) =>
            blk.id === blockId && isTextBlock(blk)
              ? { ...blk, type: nextType }
              : blk
          ),
        }),
        { syncDom: true }
      );
      requestFocus(blockId, "end");
    },
    [commitDoc, requestFocus]
  );

  const insertVideoByUrl = useCallback(
    async (videoUrl: string) => {
      const ck = session?.ck ?? "";
      const info = await fetchReviewVideoInfo(
        ck,
        videoUrl,
        new AbortController().signal,
        subjectId
      );
      insertAtomicAfterActive({
        caption: info.caption,
        cover: info.cover,
        flashHtml: info.flashHtml,
        html5VideoUrl: info.html5VideoUrl,
        id: createBlockId(),
        mp4VideoUrl: info.mp4VideoUrl,
        poster: info.poster,
        siteNameCn: info.siteNameCn,
        supportHttps: info.supportHttps,
        title: info.title,
        type: "video",
        url: info.url,
      });
    },
    [insertAtomicAfterActive, session?.ck, subjectId]
  );

  const searchSubjects = useCallback(
    (
      query: string,
      type: string,
      signal: AbortSignal
    ): Promise<SubjectSuggestItem[]> =>
      fetchSubjectSuggestions(query, type, signal, subjectId),
    [subjectId]
  );

  const insertSubjectItem = useCallback(
    (item: SubjectSuggestItem) => {
      insertAtomicAfterActive({
        cover: item.cover,
        id: createBlockId(),
        ratingReason: item.rating?.reason ?? "",
        ratingValue: item.rating?.value ?? null,
        subjectId: item.id,
        subjectType: item.type,
        summary: item.summary,
        title: item.title,
        type: "subject",
        url: item.url,
      });
    },
    [insertAtomicAfterActive]
  );

  const refreshCaptcha = useCallback(async () => {
    try {
      const next = await fetchReviewCaptcha(
        new AbortController().signal,
        `https://movie.douban.com/subject/${subjectId}/new_review`
      );
      setCaptchaId(next.token);
      setCaptchaImage(next.url);
    } catch {
      // Keep previous captcha challenge if refresh fails transiently.
    }
  }, [subjectId]);

  const toggleIntro = useCallback(() => {
    if (!editor.doc.showIntro) {
      commitDoc((prev) => ({ ...prev, showIntro: true }));
      return "opened";
    }
    if (editor.doc.intro.trim()) {
      setSubmodal({ kind: "confirm-intro" });
      return "confirm";
    }
    commitDoc((prev) => ({ ...prev, showIntro: false }));
    return "closed";
  }, [commitDoc, editor.doc.intro, editor.doc.showIntro]);

  const confirmRemoveIntro = useCallback(() => {
    commitDoc((prev) => ({ ...prev, intro: "", showIntro: false }));
    setSubmodal(null);
  }, [commitDoc]);

  const clearDraft = useCallback(() => {
    const fresh = createEmptyDocument();
    setEditor((prev) => ({
      activeBlockId: fresh.blocks[0]?.id ?? "",
      doc: fresh,
      future: [],
      past: [...prev.past.slice(-(MAX_HISTORY - 1)), cloneDocument(prev.doc)],
      saveVersion: 0,
    }));
    setDomSyncNonce((n) => n + 1);
    setValidationMsg("");
    setRestoredDraftBanner(false);
    setSavingDot(false);
    removeStoredDraft(subjectId);
    setSubmodal(null);
  }, [subjectId]);

  const validateForSubmit = useCallback((): string => {
    const err = validateReviewDocument(editor.doc, {
      captchaInput,
      requireCaptcha: captchaRequired,
    });
    setValidationMsg(err);
    return err;
  }, [captchaInput, captchaRequired, editor.doc]);

  const submit = useCallback(async (): Promise<{
    needsCaptcha?: boolean;
    validationErr?: string;
  }> => {
    if (!session) {
      return {};
    }
    const err = validateForSubmit();
    if (err) {
      return {
        needsCaptcha: err === "请输入安全验证码",
        validationErr: err,
      };
    }

    for (const active of submitControllers.current) {
      active.abort();
    }
    const controller = new AbortController();
    submitControllers.current.add(controller);
    setPhase("submitting");
    setSubmitError("");

    try {
      const result = await submitReview(
        session,
        editor.doc,
        captchaRequired
          ? { id: captchaId, solution: captchaInput.trim() }
          : null,
        controller.signal
      );
      submitControllers.current.delete(controller);
      if (controller.signal.aborted) {
        return {};
      }
      if (result.status === "captcha") {
        setCaptchaRequired(true);
        if (result.captchaId) {
          setCaptchaId(result.captchaId);
        }
        if (result.captchaImage) {
          setCaptchaImage(result.captchaImage);
        }
        setValidationMsg(result.message);
        setPhase("editing");
        return { needsCaptcha: true };
      }
      if (result.status === "error") {
        setSubmitError(result.message);
        setPhase("error");
        return {};
      }
      removeStoredDraft(subjectId);
      setPhase("success");
      onPublished?.(
        toOptimisticSubjectReview(
          session,
          editor.doc,
          result.reviewId,
          result.url
        )
      );
      return {};
    } catch {
      submitControllers.current.delete(controller);
      if (!controller.signal.aborted) {
        setSubmitError("网络异常，请重试发表");
        setPhase("error");
      }
      return {};
    }
  }, [
    captchaId,
    captchaInput,
    captchaRequired,
    editor.doc,
    onPublished,
    session,
    subjectId,
    validateForSubmit,
  ]);

  const resetForAnother = useCallback(() => {
    setEditor(createInitialEditorState());
    setDomSyncNonce((n) => n + 1);
    setValidationMsg("");
    setSubmitError("");
    setPhase("editing");
  }, []);

  return {
    activeBlockId: editor.activeBlockId,
    addImageFiles,
    canRedo: editor.future.length > 0,
    canUndo: editor.past.length > 0,
    captchaImage,
    captchaInput,
    captchaRequired,
    clearDraft,
    commitDoc,
    confirmRemoveIntro,
    createBlockId,
    deleteBlock,
    dismissRestoredDraftBanner: () => setRestoredDraftBanner(false),
    dismissValidationMsg: () => setValidationMsg(""),
    doc: editor.doc,
    domSyncNonce,
    focusRequest,
    insertAtomicAfterActive,
    insertSubjectItem,
    insertVideoByUrl,
    phase,
    redo,
    refreshCaptcha,
    reloadSession: () => setAttempt((a) => a + 1),
    requestFocus,
    resetForAnother,
    restoredDraftBanner,
    retryImageUpload,
    returnToEditing: () => {
      setSubmitError("");
      setPhase("editing");
    },
    savingDot,
    searchSubjects,
    session,
    setActiveBlockId,
    setBlockType,
    setCaptchaInput,
    setSubmodal,
    setValidationMsg,
    submit,
    submitError,
    submodal,
    toggleIntro,
    undo,
    validationMsg,
  };
};

type ReviewComposeController = ReturnType<typeof useReviewCompose>;

export { STAR_VERDICTS, useReviewCompose };
export type { ActiveSubmodal, ComposePhase, ReviewComposeController };
