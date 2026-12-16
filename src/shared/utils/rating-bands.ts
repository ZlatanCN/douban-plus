type ScoreFilterKey = "all" | "h" | "m" | "l";

const scoreOf = (rating: number | null): ScoreFilterKey => {
  if (
    rating === null ||
    !Number.isInteger(rating) ||
    rating < 1 ||
    rating > 5
  ) {
    return "all";
  }
  if (rating >= 4) {
    return "h";
  }
  return rating === 3 ? "m" : "l";
};

const colors = {
  1: "var(--atv-danger)",
  2: "rgb(255 69 58 / 40%)",
  3: "var(--atv-rating-gold)",
  4: "rgb(76 217 122 / 40%)",
  5: "var(--atv-accent-bright)",
} as const;

const bands = {
  all: [
    { label: "好评", stars: [5, 4], color: colors[5] },
    { label: "一般", stars: [3], color: colors[3] },
    { label: "差评", stars: [2, 1], color: colors[1] },
  ],
  h: [
    { label: "5 星", stars: [5], color: colors[5] },
    { label: "4 星", stars: [4], color: colors[4] },
  ],
  m: [{ label: "3 星", stars: [3], color: colors[3] }],
  l: [
    { label: "2 星", stars: [2], color: colors[2] },
    { label: "1 星", stars: [1], color: colors[1] },
  ],
};

const ratingScoreCounts = (comments: readonly { rating: number | null }[]) => {
  const counts = { all: comments.length, h: 0, l: 0, m: 0 };
  for (const { rating } of comments) {
    const score = scoreOf(rating);
    if (score !== "all") {
      counts[score] += 1;
    }
  }
  return counts;
};

const ratingDistribution = (
  comments: readonly { rating: number | null }[],
  score: ScoreFilterKey
) => {
  const segments = bands[score].map(({ stars, ...segment }) => ({
    ...segment,
    count: comments.filter(
      ({ rating }) => rating !== null && stars.includes(rating)
    ).length,
  }));
  const total = segments.reduce((sum, { count }) => sum + count, 0);
  if (!total) {
    return [];
  }
  const shares = segments.map(({ count, ...segment }) => ({
    ...segment,
    fraction: count / total,
    percent: Math.floor((count * 100) / total),
    remainder: (count * 100) % total,
  }));
  const remaining = 100 - shares.reduce((sum, { percent }) => sum + percent, 0);
  for (const share of shares
    .toSorted((a, b) => b.remainder - a.remainder)
    .slice(0, remaining)) {
    share.percent += 1;
  }
  return shares.map(({ color, fraction, label, percent }) => ({
    color,
    fraction,
    label,
    percent,
  }));
};

export { ratingDistribution, ratingScoreCounts, scoreOf };
export type { ScoreFilterKey };
