import type { ResolutionContext } from "@/modules/subject/resolve/types";

import { fetchEntityNames } from "../shared/wikidata-client";
import type { ParsedLetterboxdPage } from "./page";
import type { ResolvedLetterboxdTarget } from "./snapshot";

type LetterboxdIdentityResult =
  | { status: "aborted" }
  | { status: "identity-conflict" }
  | { status: "identity-unavailable" }
  | { status: "matched" };

const normalizeIdentityText = (value: string): string =>
  value
    .normalize("NFKC")
    .toLowerCase()
    .replaceAll(/[\p{P}\p{Z}\s]/gu, "");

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

const expectedImdbIdsFor = (
  context: ResolutionContext,
  target: ResolvedLetterboxdTarget
): string[] => [
  ...new Set([
    ...target.identityImdbIds.map((id) => id.toLowerCase()),
    ...(context.imdbId ? [context.imdbId.toLowerCase()] : []),
  ]),
];

const compareImdbIds = (
  expectedIds: string[],
  pageIds: string[]
): "conflict" | "matched" | null => {
  if (expectedIds.length === 0 || pageIds.length === 0) {
    return null;
  }
  return expectedIds.length === 1 &&
    pageIds.length === 1 &&
    expectedIds[0] === pageIds[0]
    ? "matched"
    : "conflict";
};

const verifyRedirectByMetadata = async (
  context: ResolutionContext,
  target: ResolvedLetterboxdTarget,
  page: ParsedLetterboxdPage,
  signal: AbortSignal
): Promise<LetterboxdIdentityResult> => {
  if (
    !context.identityEvidence.originalTitle ||
    !context.identityEvidence.releaseYear ||
    !page.title ||
    !page.releaseYear ||
    page.directors.length === 0 ||
    target.identityPersonIds.length === 0
  ) {
    return { status: "identity-unavailable" };
  }
  if (
    page.releaseYear !== context.identityEvidence.releaseYear ||
    normalizeIdentityText(page.title) !==
      normalizeIdentityText(context.identityEvidence.originalTitle)
  ) {
    return { status: "identity-conflict" };
  }
  let namesById: Record<string, string[]>;
  try {
    namesById = await fetchEntityNames(target.identityPersonIds, signal);
  } catch {
    return signal.aborted
      ? { status: "aborted" }
      : { status: "identity-unavailable" };
  }
  if (signal.aborted) {
    return { status: "aborted" };
  }
  const verifiedNames = [
    ...new Set(target.identityPersonIds.flatMap((id) => namesById[id] ?? [])),
  ];
  if (verifiedNames.length === 0) {
    return { status: "identity-unavailable" };
  }
  return hasMatchingName(verifiedNames, page.directors)
    ? { status: "matched" }
    : { status: "identity-conflict" };
};

const validateLetterboxdIdentity = (
  context: ResolutionContext,
  target: ResolvedLetterboxdTarget,
  page: ParsedLetterboxdPage,
  signal: AbortSignal
): Promise<LetterboxdIdentityResult> => {
  if (signal.aborted) {
    return Promise.resolve({ status: "aborted" });
  }
  const expectedIds = expectedImdbIdsFor(context, target);
  if (target.source === "imdb-redirect") {
    if (expectedIds.length !== 1 || page.imdbIds.length === 0) {
      return Promise.resolve({ status: "identity-unavailable" });
    }
    return Promise.resolve(
      compareImdbIds(expectedIds, page.imdbIds) === "matched"
        ? { status: "matched" }
        : { status: "identity-conflict" }
    );
  }

  const imdbComparison = compareImdbIds(expectedIds, page.imdbIds);
  if (imdbComparison === "conflict") {
    return Promise.resolve({ status: "identity-conflict" });
  }
  if (imdbComparison === "matched") {
    return Promise.resolve({ status: "matched" });
  }
  if (page.canonicalSlug === target.letterboxdId) {
    return Promise.resolve({ status: "matched" });
  }
  return verifyRedirectByMetadata(context, target, page, signal);
};

export { validateLetterboxdIdentity, type LetterboxdIdentityResult };
