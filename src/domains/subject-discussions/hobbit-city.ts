import { getOptions } from "./compose-options";

type CityScope = "province_city" | "abroad";
type Region = {
  id: string;
  name: string;
  label: string;
  aliases: string[];
  children: Region[];
  branch: boolean;
  group?: boolean;
};
type Regions = { roots: Region[]; hot: Region[] };
const root = "https://m.douban.com/rexxar/api/v2";
const failure = "获取城市失败";
const object = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const valid = (v: unknown): v is string =>
  typeof v === "string" && Boolean(v.trim());
const regions = (data: unknown): Region[] => {
  if (!Array.isArray(data)) {
    throw new TypeError(failure);
  }
  return data.map((row: unknown) => {
    if (!object(row) || !valid(row.name) || !/^\d+$/u.test(String(row.id))) {
      throw new Error(failure);
    }
    const children = regions(row.children ?? []);
    return {
      id: String(row.id),
      name: row.name,
      label: valid(row.cn_name) ? row.cn_name : row.name,
      aliases: [row.name, row.cn_name, row.uid, row.letter].filter(valid),
      children,
      branch: children.length > 0 || Number(row.child_cnt) > 0,
    };
  });
};
const fetchRegions = async (
  ck: string,
  scope: CityScope,
  parent: string,
  signal: AbortSignal
): Promise<Regions> => {
  const data = await getOptions(
    `${root}/cities`,
    { ck, scope, is_new: "1", ...(parent ? { parent_loc_id: parent } : {}) },
    failure,
    signal
  );
  if (scope === "abroad" && !parent && object(data.continents)) {
    const roots = Object.entries(data.continents).map(([name, entry]) => ({
      id: name,
      name,
      label: name,
      aliases: [name],
      group: true,
      branch: true,
      children: regions(object(entry) ? entry.locations : null),
    }));
    return { roots, hot: regions(data.hot_locations ?? []) };
  }
  return { roots: regions(data.locations), hot: [] };
};
const fetchHotCities = async (ck: string, signal: AbortSignal) => {
  const data = await getOptions(`${root}/hot_cities`, { ck }, failure, signal);
  return regions(data.locations);
};
const contains = (row: Region, id: string): boolean =>
  row.id === id || row.children.some((child) => contains(child, id));
const resolveCity = (user: Record<string, unknown>, roots: Region[]) => {
  const loc =
    object(user.loc) && valid(user.loc.name)
      ? { name: user.loc.name, id: String(user.loc.id) }
      : null;
  const ip = valid(user.ip_location)
    ? user.ip_location.trim().toLowerCase()
    : "";
  const find = (list: Region[]): Region | undefined => {
    for (const row of list) {
      if (!row.group && row.name.toLowerCase() === ip) {
        return row;
      }
      const match = find(row.children);
      if (match) {
        return match;
      }
    }
  };
  const match = ip ? find(roots) : undefined;
  if (match && (!loc || !contains(match, loc.id))) {
    return match.name;
  }
  return loc?.name ?? "";
};
const fetchCityProfile = (ck: string, userId: string, signal: AbortSignal) =>
  getOptions(
    `${root}/user/${encodeURIComponent(userId)}`,
    { ck },
    failure,
    signal
  );
const searchRegions = (roots: Region[], query: string) => {
  const q = query.trim().toLowerCase();
  const matches: Region[][] = [];
  const seen = new Set<string>();
  const visit = (row: Region, path: Region[]) => {
    const next = [...path, row];
    if (
      !row.group &&
      !row.children.length &&
      !seen.has(row.id) &&
      next.some((part) =>
        part.aliases.some(
          (alias, index) =>
            alias.toLowerCase().includes(q) ||
            next
              .map((item) => item.aliases[index] ?? "")
              .join("")
              .toLowerCase()
              .includes(q)
        )
      )
    ) {
      seen.add(row.id);
      matches.push(next);
    }
    for (const child of row.children) {
      visit(child, next);
    }
  };
  for (const row of roots) {
    visit(row, []);
  }
  return matches;
};

export {
  fetchRegions,
  fetchHotCities,
  resolveCity,
  fetchCityProfile,
  searchRegions,
};
export type { CityScope, Region, Regions };
