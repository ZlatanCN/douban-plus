import type { RtObjectKind } from "@/modules/subject/domain";
import type { ResolutionContext } from "@/modules/subject/resolve/types";
import { parseHtml } from "@/shared/utils/dom";

import { readStructuredPage, structuredTypes } from "../shared/structured-page";
import { fetchEntityNames } from "../shared/wikidata-client";

type IdentityEvidence = {
  originalTitle: string;
  releaseYear: string;
};

type PageIdentity = {
  creators: string[];
  directors: string[];
  imdbIds: string[];
  releaseYear: string | null;
  title: string | null;
};

const normalizeIdentityText = (value: string): string =>
  value
    .normalize("NFKC")
    .toLowerCase()
    .replaceAll(/[\p{P}\p{Z}\s]/gu, "");

const readPeople = (value: unknown): string[] => {
  if (Array.isArray(value)) {
    return value.flatMap(readPeople);
  }
  if (typeof value === "string") {
    return [value];
  }
  if (value && typeof value === "object") {
    const name = Reflect.get(value, "name");
    return typeof name === "string" ? [name] : [];
  }
  return [];
};

const readImdbId = (value: unknown): string | null => {
  if (typeof value === "string") {
    const id = value.trim().match(/^tt\d{7,}$/iu)?.[0];
    if (id) {
      return id.toLowerCase();
    }
    try {
      const url = new URL(value);
      const match = url.pathname.match(/^\/title\/(?<id>tt\d{7,})\/?$/iu);
      return /(?:^|\.)imdb\.com$/iu.test(url.hostname)
        ? (match?.groups?.id?.toLowerCase() ?? null)
        : null;
    } catch {
      return null;
    }
  }
  if (value && typeof value === "object") {
    const propertyId = Reflect.get(value, "propertyID");
    if (typeof propertyId === "string" && !/imdb/iu.test(propertyId)) {
      return null;
    }
    const identifier = Reflect.get(value, "value");
    return readImdbId(identifier);
  }
  return null;
};

const readImdbIds = (value: unknown): string[] =>
  (Array.isArray(value) ? value : [value])
    .map(readImdbId)
    .filter((id): id is string => id !== null);

const readWorkImdbIds = (work: Record<string, unknown>): string[] => [
  ...new Set([...readImdbIds(work.sameAs), ...readImdbIds(work.identifier)]),
];

const readSemanticMap = (html: string): Map<string, string> => {
  const doc = parseHtml(html);
  const terms = new Map<string, string>();
  for (const candidate of doc.querySelectorAll("dt")) {
    const label = candidate.textContent?.trim();
    if (!label || terms.has(label)) {
      continue;
    }
    terms.set(label, candidate.nextElementSibling?.textContent?.trim() ?? "");
  }
  return terms;
};

const readYear = (value: string | null | undefined): string | null =>
  value?.match(/\b(?<year>\d{4})\b/u)?.groups?.year ?? null;

const readPageIdentity = (
  html: string,
  kind: Extract<RtObjectKind, "movie" | "series">
): PageIdentity | null => {
  const page = readStructuredPage(html);
  const expectedType = kind === "movie" ? "Movie" : "TVSeries";
  const work = page.jsonLd.find((entry) =>
    structuredTypes(entry).includes(expectedType)
  );
  if (!work) {
    return null;
  }
  const semantics = readSemanticMap(html);
  const structuredTitle = typeof work.name === "string" ? work.name : null;
  const movieTitle =
    kind === "movie"
      ? structuredTitle?.match(/^(?<title>.+?)\s+\((?<year>(?:19|20)\d{2})\)$/u)
          ?.groups
      : undefined;
  const title = movieTitle?.title ?? structuredTitle;
  const semanticDate =
    semantics.get(
      kind === "movie" ? "Release Date (Theaters)" : "Release Date"
    ) ?? null;
  const schemaDate =
    kind === "series" && typeof work.startDate === "string"
      ? work.startDate
      : undefined;
  const releaseYear =
    movieTitle?.year ?? readYear(semanticDate) ?? readYear(schemaDate);
  const creatorDetails = semantics.get("Creator") ?? null;
  const directors = [
    ...readPeople(work.director),
    ...readPeople(semantics.get("Director") ?? null),
  ];
  const creators = [
    ...readPeople(work.creator),
    ...readPeople(work.author),
    ...(creatorDetails?.split(/\s*,\s*/u).filter(Boolean) ?? []),
  ];
  const imdbIds = readWorkImdbIds(work);
  return {
    creators,
    directors,
    imdbIds,
    releaseYear,
    title,
  };
};

const hasMatchingName = (expected: string[], actual: string[]): boolean =>
  expected.some((expectedName) => {
    const normalizedExpected = normalizeIdentityText(expectedName);
    return (
      normalizedExpected.length > 0 &&
      actual.some(
        (actualName) => normalizeIdentityText(actualName) === normalizedExpected
      )
    );
  });

type RtAliasIdentityInput = {
  evidence: IdentityEvidence | null;
  expectedStableIds: string[];
  html: string;
  imdbId: string | null;
  kind: Extract<RtObjectKind, "movie" | "series">;
};

type AliasProof = "conflict" | "matched" | "unavailable";

const matchesRtImdbIdentity = (
  expectedStableIds: string[],
  pageIds: string[]
): boolean | null => {
  const stableIds = [
    ...new Set(expectedStableIds.map((id) => id.toLowerCase())),
  ];
  if (stableIds.length === 0 || pageIds.length === 0) {
    return null;
  }
  return (
    pageIds.length === 1 &&
    stableIds.length === 1 &&
    pageIds[0] === stableIds[0]
  );
};

const stableIdentityMatch = (
  input: RtAliasIdentityInput,
  page: PageIdentity | null
): AliasProof | null => {
  if (!page) {
    return "unavailable";
  }
  const match = matchesRtImdbIdentity(
    [...input.expectedStableIds, ...(input.imdbId ? [input.imdbId] : [])],
    page.imdbIds
  );
  if (match === null) {
    return null;
  }
  return match ? "matched" : "conflict";
};

const hasRtImdbConflict = (input: RtAliasIdentityInput): boolean =>
  stableIdentityMatch(input, readPageIdentity(input.html, input.kind)) ===
  "conflict";

const hasSeasonImdbConflict = (
  page: ReturnType<typeof readStructuredPage>,
  seasonIds: string[],
  parentIds: string[]
): boolean => {
  const season = page.jsonLd.find((entry) =>
    structuredTypes(entry).includes("TVSeason")
  );
  if (!season) {
    return false;
  }
  const parent = season.partOfSeries;
  return (
    matchesRtImdbIdentity(seasonIds, readWorkImdbIds(season)) === false ||
    (typeof parent === "object" &&
      parent !== null &&
      matchesRtImdbIdentity(
        parentIds,
        readWorkImdbIds(parent as Record<string, unknown>)
      ) === false)
  );
};

const provesRtAlias = (
  input: RtAliasIdentityInput & {
    verifiedNames: string[];
    verifiedTitles: string[];
  },
  page: PageIdentity | null
): AliasProof => {
  const stableMatch = stableIdentityMatch(input, page);
  if (stableMatch !== null) {
    return stableMatch;
  }
  if (!page) {
    return "unavailable";
  }
  const actualNames = input.kind === "movie" ? page.directors : page.creators;
  if (
    !input.evidence?.originalTitle ||
    !input.evidence.releaseYear ||
    !page.title ||
    !page.releaseYear ||
    input.verifiedNames.length === 0 ||
    actualNames.length === 0
  ) {
    return "unavailable";
  }
  if (
    page.releaseYear !== input.evidence.releaseYear ||
    !hasMatchingName(
      [input.evidence.originalTitle, ...input.verifiedTitles],
      [page.title]
    )
  ) {
    return "conflict";
  }
  return hasMatchingName(input.verifiedNames, actualNames)
    ? "matched"
    : "conflict";
};

const verifiesRtAlias = async (
  input: RtAliasIdentityInput & {
    personIds: string[];
    workId?: string | undefined;
  },
  signal: AbortSignal
): Promise<AliasProof> => {
  const page = readPageIdentity(input.html, input.kind);
  const stableMatch = stableIdentityMatch(input, page);
  if (stableMatch !== null) {
    return stableMatch;
  }
  if (input.personIds.length === 0) {
    return "unavailable";
  }
  const { personIds, workId } = input;
  const namesById = await fetchEntityNames(
    workId ? [...personIds, workId] : personIds,
    signal
  );
  return provesRtAlias(
    {
      ...input,
      verifiedNames: personIds.flatMap((id) => namesById[id] ?? []),
      verifiedTitles: workId ? (namesById[workId] ?? []) : [],
    },
    page
  );
};

const contextIdentityEvidence = (
  context: ResolutionContext
): IdentityEvidence | null => {
  const value = Reflect.get(context, "identityEvidence");
  return value && typeof value === "object"
    ? (value as IdentityEvidence)
    : null;
};

export {
  contextIdentityEvidence,
  hasRtImdbConflict,
  hasSeasonImdbConflict,
  verifiesRtAlias,
};
