import { readSeasonUrl, SEASON_RATING_HASH, SERIALIZD_ORIGIN } from "./urls";

const DOUBAN_ORIGIN = "https://movie.douban.com";
const RATING_MESSAGE = "douban-plus:serializd-season-rating";
const TIMEOUT_MS = 12_000;

type SeasonAggregate = {
  count: number | null;
  displayCount: string | null;
  score: number;
};
type SeasonResult =
  | (SeasonAggregate & { status: "rating" })
  | { status: "conflict" | "unavailable" };

type SeasonPage = NonNullable<ReturnType<typeof readSeasonUrl>>;

const isDisplayCount = (value: unknown): value is string =>
  typeof value === "string" &&
  /^(?:\d+|\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?[KMB])$/iu.test(value);

const readRatingsLinkCount = (
  aggregate: Element,
  season: SeasonPage
): string | null => {
  const reviewsPath = new URL(season.url).pathname.replace(
    /\/season\/.*$/u,
    "/reviews"
  );
  const counts = new Set<string>();
  for (const link of aggregate.querySelectorAll("a[href]")) {
    const url = URL.parse(link.getAttribute("href") ?? "", season.url);
    const label = link.firstElementChild?.textContent;
    const count = link.lastElementChild?.textContent?.trim();
    if (
      url?.origin === SERIALIZD_ORIGIN &&
      url.pathname === reviewsPath &&
      url.searchParams.get("seasonId") === season.seasonId &&
      label?.trim().endsWith("Ratings") &&
      isDisplayCount(count)
    ) {
      counts.add(count);
    }
  }
  return counts.size === 1 ? ([...counts][0] ?? null) : null;
};

const readSeasonRating = (
  doc: Document,
  season: SeasonPage
): SeasonAggregate | null => {
  const aggregates = doc.querySelectorAll('[itemprop="aggregateRating"]');
  const scores = [...aggregates].flatMap((element) => [
    ...element.querySelectorAll('[itemprop="ratingValue"]'),
  ]);
  const [scoreNode] = scores;
  const raw =
    scoreNode?.getAttribute("content") ?? scoreNode?.textContent?.trim();
  if (scores.length !== 1 || !raw || !/^\d+(?:\.\d+)?$/u.test(raw)) {
    return null;
  }
  const score = Number(raw);
  const aggregate = scoreNode?.closest('[itemprop="aggregateRating"]');
  if (!aggregate || score > 5) {
    return null;
  }
  const countNode = aggregate.querySelector('[itemprop="ratingCount"]');
  const visibleCount = countNode?.textContent?.trim();
  const displayCount = isDisplayCount(visibleCount)
    ? visibleCount
    : readRatingsLinkCount(aggregate, season);
  const count = Number(
    (countNode?.getAttribute("content") ?? displayCount)?.replaceAll(",", "")
  );
  return {
    count: Number.isSafeInteger(count) && count > 0 ? count : null,
    displayCount,
    score,
  };
};

const publishSerializdSeasonRating = (): void => {
  if (
    window.parent === window ||
    location.origin !== SERIALIZD_ORIGIN ||
    location.hash !== SEASON_RATING_HASH ||
    document.referrer !== `${DOUBAN_ORIGIN}/`
  ) {
    return;
  }
  const url = readSeasonUrl(`${location.origin}${location.pathname}`);
  if (!url) {
    return;
  }
  const publish = (result: SeasonResult): void => {
    window.parent.postMessage(
      { kind: RATING_MESSAGE, result, url: url.url },
      DOUBAN_ORIGIN
    );
  };
  let partialScore: number | undefined;
  const inspect = (): void => {
    const canonical = document
      .querySelector('link[rel="canonical"]')
      ?.getAttribute("href");
    if (!canonical) {
      return;
    }
    if (readSeasonUrl(canonical)?.url !== url.url) {
      stop();
      publish({ status: "conflict" });
      return;
    }
    const rating = readSeasonRating(document, url);
    if (!rating) {
      return;
    }
    if (rating.count !== null || rating.displayCount !== null) {
      stop();
    } else if (rating.score === partialScore) {
      return;
    } else {
      partialScore = rating.score;
    }
    publish({ ...rating, status: "rating" });
  };
  const observer = new MutationObserver(inspect);
  const timeout = window.setTimeout(() => observer.disconnect(), TIMEOUT_MS);
  const stop = (): void => {
    observer.disconnect();
    window.clearTimeout(timeout);
  };
  observer.observe(document, {
    attributes: true,
    characterData: true,
    childList: true,
    subtree: true,
  });
  inspect();
};

const readReply = (data: unknown, url: string): SeasonResult | null => {
  if (
    !data ||
    typeof data !== "object" ||
    Reflect.get(data, "kind") !== RATING_MESSAGE
  ) {
    return null;
  }
  if (Reflect.get(data, "url") !== url) {
    return { status: "conflict" };
  }
  const result: unknown = Reflect.get(data, "result");
  if (!result || typeof result !== "object") {
    return null;
  }
  if (Reflect.get(result, "status") === "conflict") {
    return { status: "conflict" };
  }
  const score: unknown = Reflect.get(result, "score");
  const count: unknown = Reflect.get(result, "count");
  const displayCount: unknown = Reflect.get(result, "displayCount");
  return typeof score === "number" &&
    Number.isFinite(score) &&
    score >= 0 &&
    score <= 5
    ? {
        count:
          typeof count === "number" && Number.isSafeInteger(count) && count > 0
            ? count
            : null,
        displayCount: isDisplayCount(displayCount) ? displayCount : null,
        score,
        status: "rating",
      }
    : null;
};

const requestRenderedSeasonRating = (
  url: string,
  signal: AbortSignal
): Promise<SeasonResult> => {
  if (signal.aborted) {
    return Promise.resolve({ status: "unavailable" });
  }
  const { promise, resolve } = Promise.withResolvers<SeasonResult>();
  const frame = document.createElement("iframe");
  frame.hidden = true;
  frame.referrerPolicy = "origin";
  frame.setAttribute("sandbox", "allow-scripts allow-same-origin");
  frame.src = `${url}${SEASON_RATING_HASH}`;

  const finish = (result: SeasonResult): void => {
    window.clearTimeout(timeout);
    window.removeEventListener("message", onMessage);
    signal.removeEventListener("abort", cancel);
    frame.remove();
    resolve(result);
  };
  let partialRating: SeasonResult | undefined;
  const cancel = (): void => finish({ status: "unavailable" });
  const onMessage = (event: MessageEvent<unknown>): void => {
    if (
      event.origin !== SERIALIZD_ORIGIN ||
      event.source !== frame.contentWindow
    ) {
      return;
    }
    const result = readReply(event.data, url);
    if (
      result?.status === "rating" &&
      result.count === null &&
      result.displayCount === null
    ) {
      partialRating = result;
    } else if (result) {
      finish(result);
    }
  };
  const timeout = window.setTimeout(
    () => finish(partialRating ?? { status: "unavailable" }),
    TIMEOUT_MS
  );
  window.addEventListener("message", onMessage);
  signal.addEventListener("abort", cancel, { once: true });
  document.body.append(frame);
  return promise;
};

export {
  isDisplayCount,
  publishSerializdSeasonRating,
  readSeasonRating,
  requestRenderedSeasonRating,
};
