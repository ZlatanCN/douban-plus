import { isDoubanImageUrl } from "@/shared/utils/douban-image-url";

import { getOptions } from "./compose-options";

type HobbitField = {
  name: string;
  label: string;
  type: string;
  unit?: string;
  min?: number;
  max?: number;
  multiple?: boolean;
  required?: boolean;
  keyword?: string;
};
type HobbitChoice = {
  id: string;
  title: string;
  subtitle?: string;
  image?: string;
  value: string;
};
type HobbitValues = Record<string, string | HobbitChoice[]>;
type HobbitQuery = { ck: string; id: string };
type ChoiceQuery = HobbitQuery & {
  field: HobbitField;
  q: string;
  city: string;
  start?: number;
};
type ChoicePage = HobbitChoice[] & { nextStart?: number };

const REXXAR = "https://m.douban.com/rexxar/api/v2";
const MIX_TYPES = new Set(["book", "movie", "music", "game", "drama"]);
const FIELD_ERROR = "获取小事记录信息失败";
const SEARCH_ERROR = "搜索小事记录候选失败";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const hasText = (value: unknown): value is string =>
  typeof value === "string" && !!value.trim();

const isPresent = (value: unknown) => value !== null && value !== undefined;

const supportedType = (type: unknown, keyword: unknown): type is string =>
  hasText(type) &&
  (["date", "poi", "str", "int", "number"].includes(type) || hasText(keyword));
const isFieldName = (name: unknown): name is string =>
  hasText(name) && /^[a-z][a-z0-9_]*$/u.test(name);

const invalidBound = (value: unknown) =>
  isPresent(value) && !Number.isFinite(value);
const decodeField = (item: unknown): HobbitField => {
  if (!isRecord(item)) {
    throw new Error(FIELD_ERROR);
  }
  const {
    field_name: name,
    display_name: label,
    field_type: type,
    unit,
    min_value: min,
    max_value: max,
    is_multiple: multiple,
    type_keyword: keyword,
  } = item;
  if (
    !isFieldName(name) ||
    !hasText(label) ||
    !supportedType(type, keyword) ||
    (isPresent(unit) && typeof unit !== "string") ||
    (isPresent(keyword) && typeof keyword !== "string") ||
    (isPresent(multiple) && typeof multiple !== "boolean") ||
    invalidBound(min) ||
    invalidBound(max)
  ) {
    throw new Error(FIELD_ERROR);
  }
  return {
    name,
    label,
    type,
    ...(item.required === true ? { required: true } : {}),
    ...(hasText(unit) ? { unit } : {}),
    ...(hasText(keyword) ? { keyword } : {}),
    ...(typeof multiple === "boolean" ? { multiple } : {}),
    ...(typeof min === "number" ? { min } : {}),
    ...(typeof max === "number" ? { max } : {}),
  };
};

const getHobbitFields = async (
  { ck, id }: HobbitQuery,
  signal?: AbortSignal
): Promise<HobbitField[]> => {
  if (!/^\d+$/u.test(id)) {
    throw new Error(FIELD_ERROR);
  }
  const data = await getOptions(
    `${REXXAR}/hobbit/${id}/checkin_config`,
    { ck },
    FIELD_ERROR,
    signal
  );
  if (
    !Array.isArray(data.record_fields) ||
    (data.id !== undefined && String(data.id) !== id)
  ) {
    throw new Error(FIELD_ERROR);
  }
  return data.record_fields.map(decodeField);
};

const decodeChoice = (item: unknown): HobbitChoice => {
  if (
    !isRecord(item) ||
    !hasText(item.title) ||
    !(hasText(item.id) || Number.isSafeInteger(item.id))
  ) {
    throw new Error(SEARCH_ERROR);
  }
  const id = String(item.id);
  return {
    id,
    title: item.title,
    value: id,
    ...(hasText(item.card_subtitle) ? { subtitle: item.card_subtitle } : {}),
    ...(isDoubanImageUrl(item.cover_url) ? { image: item.cover_url } : {}),
  };
};

const choiceRequest = ({
  ck,
  id,
  field,
  q,
  city,
  start = 0,
}: ChoiceQuery): {
  endpoint: string;
  query: Record<string, string> & { ck: string };
} => {
  if (!/^\d+$/u.test(id) || !Number.isSafeInteger(start) || start < 0) {
    throw new Error(SEARCH_ERROR);
  }
  if (field.type === "poi") {
    return {
      endpoint: `${REXXAR}/thing_place/search_gd_pois`,
      query: {
        ck,
        keywords: q.trim(),
        city: city.trim(),
        start: String(start),
        count: "20",
      },
    };
  }
  const type = field.keyword === "tv" ? "movie" : field.keyword;
  if (!hasText(type)) {
    throw new Error(SEARCH_ERROR);
  }
  const page = { ck, q: q.trim(), start: String(start), count: "10" };
  return MIX_TYPES.has(type)
    ? {
        endpoint: `${REXXAR}/search/mix_suggest_subjects`,
        query: { ...page, type },
      }
    : {
        endpoint: `${REXXAR}/hobbit/${id}/search_checkin_subjects`,
        query: { ...page, type_keyword: type },
      };
};

const searchHobbitChoices = async (
  input: ChoiceQuery,
  signal?: AbortSignal
): Promise<ChoicePage> => {
  const { endpoint, query } = choiceRequest(input);
  const data = await getOptions(endpoint, query, SEARCH_ERROR, signal);
  if (!Array.isArray(data.items)) {
    throw new TypeError(SEARCH_ERROR);
  }
  const items: ChoicePage = data.items.map(decodeChoice);
  // Advance by the server's page window, independent of duplicate or filtered rows.
  const start = Number(data.start ?? query.start);
  const count = Number(data.count ?? query.count);
  const total = Number(data.total);
  const next = start + count;
  if (
    items.length &&
    start === Number(query.start) &&
    Number.isSafeInteger(count) &&
    count > 0 &&
    Number.isSafeInteger(total) &&
    next < total
  ) {
    items.nextStart = next;
  }
  return items;
};

const serializeHobbitValues = (
  values: HobbitValues
): Record<string, string> => {
  const entries: [string, string][] = [];
  for (const [name, value] of Object.entries(values)) {
    const text =
      typeof value === "string"
        ? value.trim()
        : value.map((choice) => choice.value).join(",");
    if (text) {
      entries.push([
        name,
        typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/u.test(text)
          ? text.replaceAll("-", "")
          : text,
      ]);
    }
  }
  return Object.fromEntries(entries);
};

export {
  getHobbitFields,
  type HobbitChoice,
  type HobbitField,
  type HobbitValues,
  searchHobbitChoices,
  serializeHobbitValues,
};
