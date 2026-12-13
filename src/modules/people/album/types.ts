import type { AlbumProtocol } from "./transport";

type Choice = { id: string; name: string };
type AlbumSession = AlbumProtocol & {
  albums: Choice[];
  declaration: string;
};
type AlbumMetadata = {
  albumId: string;
  name: string;
  intro: string;
  channels: Choice[];
  order: string;
  privacy: string;
  replyLimit: string;
  watermark: boolean;
  original: boolean;
};
type AlbumPhoto = {
  key: string;
  file: File;
  url: string;
  status: "queued" | "uploading" | "failed" | "done";
  progress: number;
  id?: string;
  error?: string;
  description: string;
  tags: string[];
};
type AlbumInput = AlbumMetadata & {
  photos: { id: string; description: string; tags: string[] }[];
};
export type { AlbumInput, AlbumMetadata, AlbumPhoto, AlbumSession, Choice };
