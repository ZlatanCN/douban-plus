import { AlbumLoginError, removePhoto, uploadPhoto } from "./transport";
import type { AlbumPhoto, AlbumSession } from "./types";

const imageExtension = /\.(?:jpe?g|png|gif|bmp|heic|heif)$/iu;
const invalidFile = (file: File) => {
  if (!imageExtension.test(file.name) || !file.size) {
    return "请选择支持的图片文件";
  }
  if (file.size > 10 * 1024 * 1024) {
    return "单张照片不能超过 10 MB";
  }
  return "";
};

// Douban uploads serially. Editing and reordering must not replace an in-flight file.
class AlbumQueue {
  photos: AlbumPhoto[] = [];
  private session?: AlbumSession | undefined;
  private task: { key: string; controller: AbortController } | null = null;
  private sequence = 0;
  private readonly changed: (photos: AlbumPhoto[]) => void;
  private readonly login: () => void;
  constructor(changed: (photos: AlbumPhoto[]) => void, login: () => void) {
    this.changed = changed;
    this.login = login;
  }
  connect(session: AlbumSession) {
    this.session = session;
    this.next();
  }
  private replace(photos: AlbumPhoto[]) {
    this.photos = photos;
    this.changed(photos);
  }
  private patch(key: string, patch: Partial<AlbumPhoto>) {
    this.replace(
      this.photos.map((photo) =>
        photo.key === key ? { ...photo, ...patch } : photo
      )
    );
  }
  edit(key: string, patch: Partial<Pick<AlbumPhoto, "description" | "tags">>) {
    this.patch(key, patch);
  }
  add(files: File[]) {
    const errors = new Set<string>();
    const photos = [...this.photos];
    for (const file of files) {
      if (photos.length >= 30) {
        errors.add("一次最多上传 30 张照片");
        break;
      }
      const error = invalidFile(file);
      if (error) {
        errors.add(`${file.name} · ${error}`);
        continue;
      }
      this.sequence += 1;
      photos.push({
        file,
        key: String(this.sequence),
        url: URL.createObjectURL(file),
        progress: 0,
        status: "queued",
        description: "",
        tags: [],
      });
    }
    this.replace(photos);
    this.next();
    return [...errors].join("\n");
  }
  reorder(order: AlbumPhoto[]) {
    const positions = new Map(order.map(({ key }, index) => [key, index]));
    this.replace(
      this.photos.toSorted(
        (a, b) =>
          (positions.get(a.key) ?? order.length) -
          (positions.get(b.key) ?? order.length)
      )
    );
  }
  retry(key?: string) {
    this.replace(
      this.photos.map((photo) =>
        photo.status === "failed" && (!key || photo.key === key)
          ? { ...photo, status: "queued", progress: 0, error: "" }
          : photo
      )
    );
    this.next();
  }
  async remove(key: string) {
    const item = this.photos.find((photo) => photo.key === key);
    if (!item) {
      return;
    }
    if (item.id) {
      if (!this.session) {
        throw new AlbumLoginError();
      }
      await removePhoto(this.session, item.id);
    }
    if (this.task?.key === key) {
      this.task.controller.abort();
      this.task = null;
    }
    URL.revokeObjectURL(item.url);
    this.replace(this.photos.filter((photo) => photo.key !== key));
    this.next();
  }
  private next() {
    if (this.task || !this.session) {
      return;
    }
    const item = this.photos.find((photo) => photo.status === "queued");
    if (!item) {
      return;
    }
    const controller = new AbortController();
    this.task = { key: item.key, controller };
    this.patch(item.key, { status: "uploading" });
    void this.upload(this.session, item, controller.signal);
  }
  private async upload(
    session: AlbumSession,
    { key, file }: AlbumPhoto,
    signal: AbortSignal
  ) {
    try {
      const id = await uploadPhoto(session, file, signal, (progress) => {
        if (!signal.aborted) {
          this.patch(key, { progress });
        }
      });
      if (signal.aborted) {
        await removePhoto(session, id);
        return;
      }
      this.patch(key, { status: "done", id, progress: 100 });
    } catch (error) {
      if (signal.aborted) {
        return;
      }
      if (error instanceof AlbumLoginError) {
        this.session = undefined;
        this.patch(key, { status: "queued", progress: 0 });
        this.login();
      } else {
        this.patch(key, {
          status: "failed",
          error: error instanceof Error ? error.message : "照片上传失败",
        });
      }
    } finally {
      if (!signal.aborted) {
        this.task = null;
        this.next();
      }
    }
  }
  entries() {
    return this.photos.map(({ id, description, tags }) => {
      if (!id) {
        throw new Error("请先完成照片上传");
      }
      return { id, description, tags };
    });
  }
  async clear() {
    const removals = this.photos
      .toReversed()
      .map((item) => this.remove(item.key));
    const results = await Promise.allSettled(removals);
    const failed = results.find((result) => result.status === "rejected");
    if (failed) {
      throw failed.reason;
    }
  }
  dispose() {
    this.task?.controller.abort();
    this.task = null;
    this.session = undefined;
    for (const photo of this.photos) {
      URL.revokeObjectURL(photo.url);
    }
    this.photos = [];
  }
}
export { AlbumQueue };
