import { useEffect, useMemo, useState } from "preact/hooks";

import { fetchPeopleIdentity } from "../api/hero-actions";
import { AlbumQueue } from "./queue";
import { AlbumLoginError, loadAlbumSession, saveAlbum } from "./transport";
import type { AlbumMetadata, AlbumPhoto, AlbumSession } from "./types";

const defaults = ({ form }: AlbumSession): AlbumMetadata => {
  const checked = (name: string) =>
    form.querySelector<HTMLInputElement>(`input[name="${name}"]:checked`)
      ?.value ?? "";
  return {
    albumId: "",
    name: "",
    intro: "",
    channels: [],
    order: checked("order"),
    privacy: checked("privacy"),
    replyLimit: checked("reply_limit"),
    watermark: Boolean(checked("need_watermark")),
    original: false,
  };
};
const message = (error: unknown) =>
  error instanceof Error ? error.message : "请求失败，请重试";

const useAlbum = (open: boolean, owner: string, onSaved: () => void) => {
  const [photos, setPhotos] = useState<AlbumPhoto[]>([]);
  const [active, setActive] = useState("");
  const [session, setSession] = useState<AlbumSession | null>(null);
  const [metadata, setMetadata] = useState<AlbumMetadata | null>(null);
  const [login, setLogin] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState("");
  const [dirty, setDirty] = useState(false);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState<"save" | "delete" | null>(null);
  const queue = useMemo(
    () => new AlbumQueue(setPhotos, () => setLogin(true)),
    []
  );
  const photo = photos.find((item) => item.key === active) ?? photos[0];
  const failed = photos.filter((item) => item.status === "failed").length;
  const pending = photos.some(
    (item) => item.status === "queued" || item.status === "uploading"
  );
  useEffect(() => () => queue.dispose(), [queue]);
  useEffect(() => {
    if (!open || session || login) {
      return;
    }
    const request = new AbortController();
    const load = async () => {
      try {
        const { signal } = request;
        if (attempt) {
          const identity = await fetchPeopleIdentity({ id: owner, signal });
          if (identity?.perspective !== "self" || identity.id !== owner) {
            if (!signal.aborted) {
              setLogin(true);
            }
            return;
          }
        }
        const next = await loadAlbumSession(signal);
        if (signal.aborted) {
          return;
        }
        setSession(next);
        setMetadata((current) => current ?? defaults(next));
        queue.connect(next);
      } catch (error_) {
        if (request.signal.aborted) {
          return;
        }
        if (error_ instanceof AlbumLoginError) {
          setLogin(true);
        } else {
          setError(message(error_));
        }
      }
    };
    void load();
    return () => request.abort();
  }, [open, attempt, queue, login, session, owner]);
  const reset = () => {
    queue.dispose();
    setPhotos([]);
    setSession(null);
    setMetadata(null);
    setSaved(false);
    setDirty(false);
    setError("");
    setLogin(false);
    setAttempt(0);
    setActive("");
  };
  const change = (patch: Partial<AlbumMetadata>) => {
    setDirty(true);
    setError("");
    setMetadata((current) => current && { ...current, ...patch });
  };
  const perform = async (
    kind: "save" | "delete",
    operation: () => Promise<void>
  ) => {
    if (busy || saved) {
      return;
    }
    setBusy(kind);
    setError("");
    try {
      await operation();
    } catch (error_) {
      if (error_ instanceof AlbumLoginError) {
        setLogin(true);
      } else {
        setError(message(error_));
      }
    }
    setBusy(null);
  };
  const save = () =>
    perform("save", async () => {
      if (!session || !metadata || pending || failed) {
        return;
      }
      if (!photos.length) {
        throw new Error("请先选择照片");
      }
      if (!metadata.albumId && !metadata.name.trim()) {
        throw new Error("请填写相册名称");
      }
      if (
        metadata.albumId &&
        !session.albums.some((item) => item.id === metadata.albumId)
      ) {
        throw new Error("请重新选择相册");
      }
      await saveAlbum(session, {
        ...metadata,
        name: metadata.name.trim(),
        photos: queue.entries(),
      });
      setSaved(true);
      setDirty(false);
      onSaved();
    });
  return {
    photos,
    photo,
    failed,
    pending,
    session,
    metadata,
    login,
    error,
    dirty,
    saved,
    busy,
    select: setActive,
    change,
    reset,
    save,
    reload: () => {
      setError("");
      setLogin(false);
      setSession(null);
      setAttempt((value) => value + 1);
    },
    requireLogin: () => setLogin(true),
    add: (files: File[]) => {
      const index = queue.photos.length;
      setError(queue.add(files));
      const first = queue.photos[index];
      if (first) {
        setActive(first.key);
        setDirty(true);
      }
    },
    edit: (patch: Partial<Pick<AlbumPhoto, "description" | "tags">>) => {
      if (photo) {
        queue.edit(photo.key, patch);
      }
    },
    retry: (key?: string) => {
      setError("");
      queue.retry(key);
    },
    reorder: (items: AlbumPhoto[]) => queue.reorder(items),
    remove: (key: string) =>
      perform("delete", async () => {
        const index = photos.findIndex((item) => item.key === key);
        await queue.remove(key);
        if (photo?.key === key) {
          setActive(queue.photos[index]?.key ?? queue.photos.at(-1)?.key ?? "");
        }
      }),
    discard: (done: () => void) =>
      perform("delete", async () => {
        await queue.clear();
        done();
      }),
  };
};
export { useAlbum };
