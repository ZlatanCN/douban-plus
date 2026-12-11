import type {
  AuditStatus,
  DiagnosticRecord,
  NetworkObservation,
  Source,
} from "./live-rating-audit-types";

const sourceHosts: Record<Source, string[]> = {
  imdb: ["imdb.com"],
  letterboxd: ["letterboxd.com"],
  mc: ["metacritic.com"],
  rt: ["rottentomatoes.com"],
  serializd: ["serializd.com", "serializddesktop.onrender.com"],
};
const sharedHosts = ["douban.com", "wikidata.org"];
const providerHosts = [...Object.values(sourceHosts).flat(), ...sharedHosts];
const isHost = (hostname: string, root: string): boolean =>
  hostname === root || hostname.endsWith(`.${root}`);

const hasRestrictedObservation = (
  source: Source,
  observations: NetworkObservation[]
): boolean =>
  observations.some(({ requestUrl, restricted }) => {
    const { hostname } = new URL(requestUrl);
    return (
      restricted &&
      [...sourceHosts[source], ...sharedHosts].some((root) =>
        isHost(hostname, root)
      )
    );
  });

const classifyDiagnostic = (
  record: DiagnosticRecord | undefined,
  observations: NetworkObservation[] = [],
  visibleRating = false
): AuditStatus => {
  if (
    !record ||
    record.reason === "cancelled" ||
    record.reason === "request-error" ||
    record.stage === "cache" ||
    record.stage === "fallback"
  ) {
    return "unverified";
  }
  if (record.reason === "rating") {
    return visibleRating ? "pass" : "fail";
  }
  if (hasRestrictedObservation(record.source, observations)) {
    return "unverified";
  }
  if (record.reason === "source-no-rating") {
    if (!record.target || record.errorCode === "missing-result") {
      return "unverified";
    }
    return visibleRating ? "fail" : "pass";
  }
  return "fail";
};

const responseIsRestricted = (input: {
  finalUrl: string;
  requestUrl: string;
  responseText: string;
  status: number;
}): boolean => {
  if (
    input.status === 0 ||
    input.status === 401 ||
    input.status === 403 ||
    input.status === 407 ||
    input.status === 408 ||
    input.status === 429 ||
    input.status === 451 ||
    input.status >= 500
  ) {
    return true;
  }
  const request = new URL(input.requestUrl);
  const final = new URL(input.finalUrl || input.requestUrl);
  if (
    final.hostname === "sec.douban.com" ||
    /^\/(?:cdn-cgi\/challenge-platform|captcha|challenge)(?:\/|$)/iu.test(
      final.pathname
    )
  ) {
    return true;
  }
  const requestRoot = providerHosts.find((root) =>
    isHost(request.hostname, root)
  );
  if (requestRoot && !isHost(final.hostname, requestRoot)) {
    return true;
  }
  const challenge =
    /(?:captcha|access denied|temporarily blocked|request blocked|verify (?:that )?you are human|unusual traffic|robot check|just a moment)/iu;
  const prefix = input.responseText.slice(0, 10_000).trimStart();
  const heading = prefix.match(
    /<(?<tag>title|h1)\b[^>]*>(?<heading>[^<]*)<\/\k<tag>>/iu
  )?.groups?.heading;
  return challenge.test(
    heading ?? (prefix.startsWith("<") ? "" : prefix.slice(0, 250))
  );
};

export { classifyDiagnostic, hasRestrictedObservation, responseIsRestricted };
