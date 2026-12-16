import { entityReference } from "./wikidata-client";

type WikidataSnak = { datavalue?: { value?: unknown }; snaktype?: string };

type WikidataClaim = {
  mainsnak?: WikidataSnak;
  qualifiers?: Record<string, WikidataSnak[]>;
  rank?: string;
  references?: { snaks?: Record<string, WikidataSnak[]> }[];
};

type WikidataEntity = {
  claims?: Record<string, WikidataClaim[]>;
  id: string;
  labels?: Record<string, { value?: unknown }>;
};

const ACTIVE_RANKS = new Set(["normal", "preferred"]);
const EPISODE_TYPES = new Set(["Q21191270"]);
const SEASON_TYPES = new Set(["Q3464665"]);
const STANDARD_SERIES_TYPES = new Set(["Q5398426", "Q15416", "Q1259759"]);
const RT_SERIES_TYPES = new Set(["Q5398426", "Q1259759"]);

const snakValue = (snak: WikidataSnak | undefined): unknown =>
  snak?.snaktype === "value" ? snak.datavalue?.value : undefined;

type BasicClaim = {
  mainsnak?: WikidataSnak;
  rank?: string;
};

const activeClaims = <T extends BasicClaim>(
  claims: readonly T[] | undefined,
  defaultRank = ""
): T[] =>
  (claims ?? []).filter(
    (claim) =>
      ACTIVE_RANKS.has(claim.rank ?? defaultRank) &&
      claim.mainsnak?.snaktype === "value"
  );

const activeClaimValues = (
  claims: readonly BasicClaim[] | undefined,
  defaultRank = ""
): unknown[] =>
  activeClaims(claims, defaultRank)
    .map((claim) => claim.mainsnak?.datavalue?.value)
    .filter((value) => value !== undefined);

const nonDeprecatedClaimValues = (
  claims: readonly BasicClaim[] | undefined
): unknown[] =>
  (claims ?? [])
    .filter(
      (claim) =>
        claim.rank !== "deprecated" && claim.mainsnak?.snaktype === "value"
    )
    .map((claim) => claim.mainsnak?.datavalue?.value)
    .filter((value) => value !== undefined);

const entityIdsFromSnaks = (
  snaks: readonly WikidataSnak[] | undefined
): string[] => [
  ...new Set(
    (snaks ?? [])
      .map(snakValue)
      .map(entityReference)
      .filter((id): id is string => id !== null)
  ),
];

export {
  ACTIVE_RANKS,
  EPISODE_TYPES,
  RT_SERIES_TYPES,
  SEASON_TYPES,
  STANDARD_SERIES_TYPES,
  activeClaims,
  activeClaimValues,
  entityIdsFromSnaks,
  nonDeprecatedClaimValues,
  snakValue,
};
export type { WikidataClaim, WikidataEntity, WikidataSnak };
