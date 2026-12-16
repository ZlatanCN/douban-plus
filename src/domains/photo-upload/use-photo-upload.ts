import { useEffect, useRef, useState } from "preact/hooks";

import {
  deletePhoto,
  readUploadMetadata,
  readUploadSession,
  showsUploadCountry,
  submitUploadMetadata,
  uploadPhoto,
} from "./upload-api";
import type { UploadEntry, UploadMetadata, UploadSession } from "./upload-api";

type UploadPhase =
  | "loading"
  | "unauthenticated"
  | "error"
  | "select"
  | "annotate"
  | "complete";
type EntryPatch = Partial<
  Pick<UploadEntry, "type" | "country" | "customCountry" | "description">
>;
type UploadFile = {
  key: string;
  name: string;
  size: number;
  src: string;
  width: number;
  height: number;
  status: "checking" | "uploading" | "ready" | "failed" | "removing";
  progress: number;
  error: string;
};
type LocalFile = UploadFile & { file: File; id?: string };

type PhotoUploadModel = {
  phase: UploadPhase;
  focusInvalid: number;
  files: UploadFile[];
  entries: UploadEntry[];
  busy: boolean;
  error: string;
  validation: boolean;
  addFiles: (files: File[]) => void;
  remove: (key: string) => void;
  retryFile: (key: string) => void;
  clear: () => void;
  next: () => void;
  back: () => void;
  submit: () => void;
  reset: () => void;
  retry: () => void;
  setBatchType: (type: string) => void;
  updateEntry: (id: string, patch: EntryPatch) => void;
};

const maxFiles = 10;
const maxFileSize = 15_000_000;
const imageExtension = /\.(?:jpe?g|png|webp|gif|bmp)$/iu;
const imageMime = /^image\/(?:jpeg|png|webp|gif|bmp|x-ms-bmp)$/iu;
const uploadImageAccept =
  "image/jpeg,image/png,image/webp,image/gif,image/bmp,image/x-ms-bmp,.jpg,.jpeg,.png,.webp,.gif,.bmp";
const supportedFile = (file: File): boolean =>
  file.size > 0 &&
  (file.type ? imageMime.test(file.type) : imageExtension.test(file.name));

const DESCRIPTION_LIMIT = 140;

const getEntryErrors = (entry: UploadEntry) => ({
  country:
    showsUploadCountry(entry.type) &&
    entry.country === "add" &&
    !entry.customCountry.trim(),
  description: entry.description.length > DESCRIPTION_LIMIT,
  type:
    !entry.type ||
    !entry.typeGroups.some(({ options }) =>
      options.some(({ value }) => value === entry.type)
    ),
});

const isValidUploadEntry = (entry: UploadEntry) =>
  !Object.values(getEntryErrors(entry)).some(Boolean);

const readSize = async (
  src: string,
  signal: AbortSignal
): Promise<{ width: number; height: number }> => {
  const image = new Image();
  image.src = src;
  await image.decode();
  signal.throwIfAborted();
  if (!image.naturalWidth || !image.naturalHeight) {
    throw new Error("无法读取这张图片");
  }
  return { height: image.naturalHeight, width: image.naturalWidth };
};

const usePhotoUpload = (
  href: string,
  onSubmitted: () => void
): PhotoUploadModel => {
  const [phase, setPhase] = useState<UploadPhase>("loading");
  const [files, setFiles] = useState<LocalFile[]>([]);
  const [entries, setEntries] = useState<UploadEntry[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [validation, setValidation] = useState(false);
  const [focusInvalid, setFocusInvalid] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const filesRef = useRef<LocalFile[]>([]);
  const sessionRef = useRef<UploadSession | null>(null);
  const metadataRef = useRef<UploadMetadata | null>(null);
  const operation = useRef<AbortController | null>(null);
  const fileOperations = useRef(new Map<string, AbortController>());
  const fileSequence = useRef(0);

  useEffect(() => {
    const bootstrap = new AbortController();
    const pendingFiles = fileOperations.current;
    sessionRef.current = null;
    setPhase("loading");
    setError("");
    void (async () => {
      try {
        const session = await readUploadSession(href, bootstrap.signal);
        if (!bootstrap.signal.aborted) {
          sessionRef.current = session;
          setPhase(session ? "select" : "unauthenticated");
        }
      } catch {
        if (!bootstrap.signal.aborted) {
          setPhase("error");
        }
      }
    })();
    return () => {
      bootstrap.abort();
      operation.current?.abort();
      for (const request of pendingFiles.values()) {
        request.abort();
      }
      pendingFiles.clear();
      for (const file of filesRef.current) {
        URL.revokeObjectURL(file.src);
      }
      filesRef.current = [];
    };
  }, [attempt, href]);

  const replaceFiles = (nextFiles: LocalFile[]) => {
    filesRef.current = nextFiles;
    setFiles(nextFiles);
  };

  const updateFile = (key: string, patch: Partial<LocalFile>) => {
    replaceFiles(
      filesRef.current.map((item) =>
        item.key === key ? { ...item, ...patch } : item
      )
    );
  };

  const discardFile = (item: LocalFile) => {
    replaceFiles(filesRef.current.filter(({ key }) => key !== item.key));
    URL.revokeObjectURL(item.src);
  };

  const deleteDraft = async (
    session: UploadSession,
    item: LocalFile,
    id: string,
    signal: AbortSignal
  ) => {
    try {
      await deletePhoto(session, id, signal);
      if (!signal.aborted) {
        discardFile(item);
      }
    } catch {
      if (!signal.aborted) {
        updateFile(item.key, {
          id,
          error: "移除失败，请重试",
          status: "ready",
        });
      }
    }
  };

  const isRemoving = (key: string) =>
    filesRef.current.some(
      (file) => file.key === key && file.status === "removing"
    );

  const startUpload = async (item: LocalFile) => {
    const session = sessionRef.current;
    if (!session || fileOperations.current.has(item.key)) {
      return;
    }
    const request = new AbortController();
    fileOperations.current.set(item.key, request);
    updateFile(item.key, { error: "", progress: 0, status: "checking" });
    let failure = "无法读取这张图片";
    try {
      const size = item.width
        ? { height: item.height, width: item.width }
        : await readSize(item.src, request.signal);
      updateFile(item.key, { ...size, status: "uploading" });
      failure = "上传失败，请重试";
      const id = await uploadPhoto(
        session,
        item.file,
        request.signal,
        (progress) => {
          if (!request.signal.aborted) {
            updateFile(item.key, { progress });
          }
        }
      );
      if (!request.signal.aborted) {
        if (isRemoving(item.key)) {
          await deleteDraft(session, item, id, request.signal);
        } else {
          updateFile(item.key, { id, progress: 100, status: "ready" });
        }
      }
    } catch {
      if (!request.signal.aborted) {
        if (isRemoving(item.key)) {
          discardFile(item);
          setError("移除期间未收到上传结果，请核对豆瓣上传页");
        } else {
          updateFile(item.key, { error: failure, status: "failed" });
        }
      }
    }
    if (fileOperations.current.get(item.key) === request) {
      fileOperations.current.delete(item.key);
    }
  };

  const addFiles = (incoming: File[]) => {
    if (phase !== "select" || operation.current) {
      return;
    }
    const allowed = incoming.filter(
      (file) => supportedFile(file) && file.size <= maxFileSize
    );
    const room = maxFiles - filesRef.current.length;
    const nextFiles = allowed.slice(0, room).map<LocalFile>((file) => {
      fileSequence.current += 1;
      return {
        error: "",
        file,
        height: 0,
        key: String(fileSequence.current),
        name: file.name,
        progress: 0,
        size: file.size,
        src: URL.createObjectURL(file),
        status: "checking",
        width: 0,
      };
    });
    const notices = [];
    if (allowed.length < incoming.length) {
      notices.push("部分文件格式不支持或超过 15 MB");
    }
    if (allowed.length > room) {
      notices.push("每次最多上传 10 张图片");
    }
    setError(notices.join("。"));
    replaceFiles([...filesRef.current, ...nextFiles]);
    for (const item of nextFiles) {
      void startUpload(item);
    }
  };

  const remove = async (key: string) => {
    const session = sessionRef.current;
    const item = filesRef.current.find((file) => file.key === key);
    if (!session || !item || operation.current || item.status === "removing") {
      return;
    }
    setError("");
    const upload = fileOperations.current.get(key);
    if (item.status === "uploading" && upload) {
      updateFile(key, { status: "removing" });
      return;
    }
    upload?.abort();
    if (!item.id) {
      discardFile(item);
      return;
    }
    const request = new AbortController();
    fileOperations.current.set(key, request);
    updateFile(key, { error: "", status: "removing" });
    await deleteDraft(session, item, item.id, request.signal);
    fileOperations.current.delete(key);
  };

  const runOperation = async (
    failure: string,
    run: (signal: AbortSignal) => Promise<void>
  ) => {
    if (operation.current) {
      return;
    }
    const request = new AbortController();
    // eslint-disable-next-line react/immutability -- Claim the request before the next event.
    operation.current = request;
    setBusy(true);
    setError("");
    try {
      await run(request.signal);
    } catch {
      if (!request.signal.aborted) {
        setError(failure);
      }
    }
    if (operation.current === request) {
      operation.current = null;
      if (!request.signal.aborted) {
        setBusy(false);
      }
    }
  };

  const next = () => {
    const session = sessionRef.current;
    const selected = filesRef.current;
    if (
      !session ||
      !selected.length ||
      selected.some(({ status }) => status !== "ready")
    ) {
      return;
    }
    void runOperation("无法载入图片信息，请重试", async (signal) => {
      const ids = selected.flatMap(({ id }) => (id ? [id] : []));
      const metadata = await readUploadMetadata(session, ids, signal);
      signal.throwIfAborted();
      metadataRef.current = metadata;
      setEntries((drafts) =>
        metadata.entries.map((entry) => {
          const previous = drafts.find(({ id }) => id === entry.id);
          return {
            ...entry,
            ...(previous
              ? {
                  country: previous.country,
                  customCountry: previous.customCountry,
                  description: previous.description,
                  type: previous.type,
                }
              : {}),
            name:
              selected.find(({ id }) => id === entry.id)?.name ?? entry.name,
          };
        })
      );
      setValidation(false);
      setPhase("annotate");
    });
  };

  const submit = () => {
    const metadata = metadataRef.current;
    if (!metadata || !entries.length) {
      return;
    }
    setValidation(true);
    if (!entries.every(isValidUploadEntry)) {
      setFocusInvalid((current) => current + 1);
      setError("");
      return;
    }
    void runOperation(
      "提交结果未确认，请核对豆瓣图集后再试",
      async (signal) => {
        await submitUploadMetadata(metadata, entries, signal);
        signal.throwIfAborted();
        onSubmitted();
        setPhase("complete");
      }
    );
  };

  const retry = () => setAttempt((current) => current + 1);

  return {
    addFiles,
    back: () => {
      if (!operation.current) {
        setError("");
        setPhase("select");
      }
    },
    busy,
    clear: () => {
      for (const { key } of filesRef.current) {
        void remove(key);
      }
    },
    entries,
    error,
    files,
    focusInvalid,
    next,
    phase,
    remove: (key) => {
      void remove(key);
    },
    reset: () => {
      for (const { src } of filesRef.current) {
        URL.revokeObjectURL(src);
      }
      replaceFiles([]);
      setEntries([]);
      setValidation(false);
      metadataRef.current = null;
      retry();
    },
    retry,
    retryFile: (key) => {
      const item = filesRef.current.find((file) => file.key === key);
      if (item?.status === "failed") {
        void startUpload(item);
      }
    },
    setBatchType: (type) => {
      setEntries((current) =>
        current.map((entry) =>
          entry.typeGroups.some(({ options }) =>
            options.some(({ value }) => value === type)
          )
            ? { ...entry, type }
            : entry
        )
      );
    },
    submit,
    updateEntry: (id, patch) => {
      setEntries((current) =>
        current.map((entry) =>
          entry.id === id ? { ...entry, ...patch } : entry
        )
      );
    },
    validation,
  };
};

export {
  DESCRIPTION_LIMIT,
  getEntryErrors,
  isValidUploadEntry,
  uploadImageAccept,
  usePhotoUpload,
};
export type { PhotoUploadModel };
