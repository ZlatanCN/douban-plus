import type { MovieHomeSubjectAbstract } from "@/modules/movie-home/domain";
import { isRecord } from "@/shared/utils/dom";

type Result = MovieHomeSubjectAbstract | null;
type RequestEntry = {
  controller: AbortController;
  subscribers: Set<(result: Result) => void>;
};
const pending = new Map<string, RequestEntry>();
const cache = new Map<string, Result>();
const subjectId = (href: string) =>
  /^(?:https:\/\/movie\.douban\.com)?\/subject\/(?<id>\d+)\/?(?:[?#].*)?$/u.exec(
    href
  )?.groups?.id;
const text = (value: unknown) =>
  typeof value === "string" ? value.trim() : "";
const strings = (value: unknown): string[] =>
  Array.isArray(value) ? Array.from(value, text).filter(Boolean) : [];

const parse = (data: unknown): MovieHomeSubjectAbstract | null => {
  if (!isRecord(data) || data.r !== 0 || !isRecord(data.subject)) {
    return null;
  }
  const { subject } = data;
  const comment = isRecord(subject.short_comment)
    ? subject.short_comment
    : null;
  const content = text(comment?.content);
  return {
    actors: strings(subject.actors),
    directors: strings(subject.directors),
    duration: text(subject.duration),
    playable: subject.playable === true,
    region: Array.isArray(subject.region)
      ? strings(subject.region).join(" / ")
      : text(subject.region),
    shortComment: content ? { author: text(comment?.author), content } : null,
    types: strings(subject.types),
    year:
      typeof subject.release_year === "number"
        ? String(subject.release_year)
        : text(subject.release_year),
  };
};

const readSubjectAbstract = (href: string) => {
  const id = subjectId(href);
  return id ? cache.get(id) : null;
};

const requestAbstract = async (id: string, signal: AbortSignal) => {
  try {
    const response = await fetch(
      `https://movie.douban.com/j/subject_abstract?subject_id=${id}`,
      { credentials: "include", signal }
    );
    return response.ok ? parse(await response.json()) : null;
  } catch {
    return null;
  }
};

const populate = async (id: string, entry: RequestEntry) => {
  const result = await requestAbstract(id, entry.controller.signal);
  if (entry.controller.signal.aborted) {
    return;
  }
  pending.delete(id);
  cache.set(id, result);
  for (const finish of entry.subscribers) {
    finish(result);
  }
};

const loadSubjectAbstract = (
  href: string,
  signal: AbortSignal
): Promise<Result> => {
  const id = subjectId(href);
  if (!id || signal.aborted) {
    return Promise.resolve(null);
  }
  const cached = cache.get(id);
  if (cached !== undefined) {
    return Promise.resolve(cached);
  }

  const existing = pending.get(id);
  const entry: RequestEntry = existing ?? {
    controller: new AbortController(),
    subscribers: new Set(),
  };
  const { promise, resolve } = Promise.withResolvers<Result>();
  const finish = (result: Result) => {
    signal.removeEventListener("abort", cancel);
    resolve(result);
  };
  const cancel = () => {
    entry.subscribers.delete(finish);
    if (entry.subscribers.size === 0) {
      pending.delete(id);
      entry.controller.abort();
    }
    resolve(null);
  };
  entry.subscribers.add(finish);
  signal.addEventListener("abort", cancel, { once: true });
  if (!existing) {
    pending.set(id, entry);
    void populate(id, entry);
  }
  return promise;
};

export { loadSubjectAbstract, readSubjectAbstract };
