const formatDoubanRating = (value: unknown): string | null => {
  let rating: number;
  if (typeof value === "number") {
    rating = value;
  } else if (typeof value === "string") {
    rating = Number(value.trim());
  } else {
    return null;
  }

  if (!Number.isFinite(rating) || rating <= 0 || rating > 10) {
    return null;
  }

  const formatted = rating.toFixed(1);
  return formatted === "0.0" ? null : formatted;
};

export { formatDoubanRating };
