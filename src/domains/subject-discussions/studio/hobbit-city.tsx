import { useEffect, useLayoutEffect, useMemo, useState } from "preact/hooks";

import {
  fetchRegions,
  fetchHotCities,
  fetchCityProfile,
  resolveCity,
  searchRegions,
} from "@/domains/subject-discussions/hobbit-city";
import type {
  Region,
  CityScope,
  Regions,
} from "@/domains/subject-discussions/hobbit-city";
import { IconChevron, IconSearch } from "@/shared/components/common/icons";

import "./hobbit-city.css";
import { usePanel } from "./use-hobbit-panel";

const scopes: CityScope[] = ["province_city", "abroad"];
const useRegions = (
  ck: string,
  scope: CityScope,
  parent: string,
  enabled: boolean
) => {
  const [pages, setPages] = useState<
    Record<string, Regions | null | undefined>
  >({});
  const key = parent || scope;
  const result = pages[key];
  useEffect(() => {
    if (!enabled || result !== undefined) {
      return;
    }
    const controller = new AbortController();
    const { signal } = controller;
    const accept = (data: Regions | null) => {
      if (!signal.aborted) {
        setPages((old) => ({ ...old, [key]: data }));
      }
    };
    fetchRegions(ck, scope, parent, signal)
      .then(accept)
      .catch(() => accept(null));
    return () => controller.abort();
  }, [ck, enabled, key, parent, result, scope]);
  return {
    result,
    retry: () => setPages((old) => ({ ...old, [key]: undefined })),
  };
};
const useDefaultCity = (
  ck: string,
  userId: string,
  enabled: boolean,
  onPick: (name: string) => void
) => {
  const [user, setUser] = useState<Record<string, unknown>>();
  const key = `douban-plus:discussion-city:${userId}`;

  useEffect(() => {
    if (!enabled || !userId) {
      return;
    }
    try {
      const city = localStorage.getItem(key);
      if (city) {
        setUser({ loc: { name: city } });
        return;
      }
    } catch {
      /* Storage may be disabled. */
    }
    const controller = new AbortController();
    const { signal } = controller;
    fetchCityProfile(ck, userId, signal)
      .then((data) => {
        if (signal.aborted) {
          return;
        }
        return setUser(data);
      })
      .catch(() => {
        // Optional data. City browsing works independently.
      });
    return () => controller.abort();
  }, [ck, enabled, key, userId]);
  const remember = (city: string) => {
    if (userId) {
      try {
        localStorage.setItem(key, city);
      } catch {
        /* Selection still works for this form. */
      }
    }
    onPick(city);
  };
  return { user, remember };
};
const CityList = ({
  rows,
  value,
  choose,
}: {
  rows: Region[][];
  value: string;
  choose: (path: Region[]) => void;
}) => {
  const [limit, setLimit] = useState(48);
  return (
    <div
      class="rec-cities"
      data-list={rows.some((path) => path.at(-1)?.name !== path.at(-1)?.label)}
    >
      {rows.slice(0, limit).map((path) => {
        const row = path.at(-1);
        if (!row) {
          return null;
        }
        const label = path.map((item) => item.label).join(" / ");
        return (
          <button
            key={row.id}
            type="button"
            title={label}
            aria-label={label}
            aria-pressed={!row.branch && row.name === value}
            onClick={() => choose(path)}
          >
            <span>
              {row.label}
              {row.name !== row.label && <small>{row.name}</small>}
            </span>
            {row.branch && <IconChevron />}
          </button>
        );
      })}
      {rows.length > limit && (
        <button type="button" onClick={() => setLimit(limit + 48)}>
          更多城市
        </button>
      )}
    </div>
  );
};
const useCityData = (
  inferCity: boolean,
  ck: string,
  userId: string,
  value: string,
  onPick: (name: string) => void,
  open: boolean
) => {
  const [hot, setHot] = useState<Region[]>();
  const { user, remember } = useDefaultCity(
    ck,
    userId,
    !value && inferCity,
    onPick
  );
  const infer = Boolean(user?.ip_location && !value);
  const domestic = useRegions(ck, "province_city", "", open || infer);
  const foreign = useRegions(ck, "abroad", "", open || infer);
  const china = domestic.result;
  const abroad = foreign.result;
  useEffect(() => {
    if (
      !inferCity ||
      !user ||
      value ||
      (infer && (china === undefined || abroad === undefined))
    ) {
      return;
    }
    const city = resolveCity(user, [
      ...(china?.roots ?? []),
      ...(abroad?.roots ?? []),
    ]);
    if (city) {
      onPick(city);
    }
  }, [abroad, china, infer, inferCity, onPick, user, value]);
  useLayoutEffect(() => {
    if (!open || hot) {
      return;
    }
    const controller = new AbortController();
    const { signal } = controller;
    fetchHotCities(ck, signal)
      .then((data) => {
        if (signal.aborted) {
          return;
        }
        return setHot(data);
      })
      .catch(() => {
        // Optional data. City browsing works independently.
      });
    return () => controller.abort();
  }, [open, hot, ck]);
  return { domestic, foreign, remember, hot };
};
const useRegionList = (
  ck: string,
  scope: CityScope,
  path: Region[],
  open: boolean,
  query: string,
  data: ReturnType<typeof useCityData>
) => {
  const { domestic, foreign, hot } = data;
  const china = domestic.result;
  const abroad = foreign.result;
  const node = path.at(-1);
  const lazy = Boolean(node && !node.children.length);
  const child = useRegions(ck, scope, node?.id ?? "", open && lazy);
  const main = scope === "abroad" ? foreign : domestic;
  const current = lazy ? child : main;
  const rows = lazy
    ? child.result?.roots
    : (node?.children ?? main.result?.roots);
  const q = query.trim();
  const results = useMemo(
    () =>
      q
        ? searchRegions(
            [
              ...(lazy ? (rows ?? []) : []),
              ...(china?.roots ?? []),
              ...(abroad?.roots ?? []),
            ],
            q
          )
        : [],
    [q, china, abroad, rows, lazy]
  );
  const popular = scope === "abroad" ? abroad?.hot : hot;
  const relevant = q
    ? [domestic, foreign, ...(lazy ? [child] : [])]
    : [current];
  const pending = relevant.some((entry) => entry.result === undefined);
  const failed = relevant.filter((entry) => entry.result === null);
  const items = q ? results : (rows ?? []).map((row) => [...path, row]);
  return { items, failed, pending, popular, rows, node, lazy, q, abroad };
};
const CityContents = ({
  list,
  value,
  scope,
  choose,
  setScope,
  setPath,
  setQuery,
  path,
  query,
}: {
  list: ReturnType<typeof useRegionList>;
  value: string;
  scope: CityScope;
  choose: (path: Region[]) => void;
  setScope: (scope: CityScope) => void;
  setPath: (path: Region[]) => void;
  setQuery: (q: string) => void;
  path: Region[];
  query: string;
}) => {
  const { q, node, popular, items, pending, failed } = list;
  return (
    <>
      {" "}
      <div class="rec-city-tools">
        <label class="rec-control">
          <IconSearch width="15" height="15" />
          <input
            type="search"
            aria-label="搜索城市"
            placeholder="搜索城市"
            value={query}
            onInput={(event) => setQuery(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.isComposing) {
                event.preventDefault();
                if (q && items.length === 1) {
                  choose(items[0] ?? []);
                }
              }
            }}
          />
        </label>
        {!q &&
          (node ? (
            <button
              type="button"
              aria-label="返回上一级"
              onClick={() => setPath(path.slice(0, -1))}
            >
              <IconChevron />
              {node.label}
            </button>
          ) : (
            <div>
              {scopes.map((entry) => (
                <button
                  key={entry}
                  type="button"
                  aria-pressed={scope === entry}
                  onClick={() => setScope(entry)}
                >
                  {entry === "abroad" ? "海外" : "国内"}
                </button>
              ))}
            </div>
          ))}{" "}
      </div>
      {!q && !node && Boolean(popular?.length) && (
        <>
          <span class="meta">
            {scope === "abroad" ? "热门国家/地区" : "热门城市"}
          </span>
          <CityList
            rows={(popular ?? []).map((row) => [row])}
            value={value}
            choose={choose}
          />
          <span class="meta">
            {scope === "abroad" ? "按大洲选择" : "按省市选择"}
          </span>
        </>
      )}
      <CityList
        key={`${scope}-${node?.id}-${q}`}
        rows={items}
        value={value}
        choose={choose}
      />
      {pending && <output class="spinner" aria-label="获取城市" />}
      {failed.length > 0 && (
        <button
          type="button"
          onClick={() => {
            for (const entry of failed) {
              entry.retry();
            }
          }}
        >
          获取地区失败，重试
        </button>
      )}
      {!pending && !failed.length && !items.length && (
        <span class="meta">{q ? "没有匹配的城市" : "暂无地区"}</span>
      )}
    </>
  );
};
const HobbitCity = ({
  inferCity,
  ck,
  userId,
  value,
  onPick,
}: {
  ck: string;
  userId: string;
  value: string;
  inferCity: boolean;
  onPick: (name: string) => void;
}) => {
  const { open, setOpen, root, panel, close } = usePanel();
  const [scope, setScope] = useState<CityScope>("province_city");
  const [path, setPath] = useState<Region[]>([]);
  const [query, setQuery] = useState("");
  const data = useCityData(inferCity, ck, userId, value, onPick, open);
  const { remember } = data;
  const list = useRegionList(ck, scope, path, open, query, data);
  const { lazy, q, abroad, rows } = list;
  const choose = (next: Region[]) => {
    const row = next.at(-1);
    if (!row) {
      return;
    }
    if (row.branch) {
      if (abroad?.roots.includes(next[0] ?? row) || abroad?.hot.includes(row)) {
        setScope("abroad");
      }
      setPath(
        lazy && next[0] && rows?.includes(next[0]) ? [...path, ...next] : next
      );
      setQuery("");
      return;
    }
    remember(row.name);
    close();
  };
  useLayoutEffect(() => {
    if (panel.current) {
      panel.current.scrollTo?.(0, 0);
    }
  }, [panel, path, scope, q]);
  return (
    <div class="rec-city" ref={root}>
      <button
        class="rec-control"
        type="button"
        aria-label={value ? `当前城市：${value}` : "选择城市"}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => {
          setQuery("");
          setPath([]);
          setOpen(!open);
        }}
      >
        <span>{value || "选择城市"}</span>
        <IconChevron />
      </button>
      {open && (
        <div
          ref={panel}
          popover="manual"
          class="rec-panel rec-locations"
          aria-label="城市选择"
          // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- Nonmodal popover inside the editor dialog.
          role="dialog"
        >
          <CityContents
            {...{
              list,
              value,
              scope,
              choose,
              setScope,
              setPath,
              setQuery,
              path,
              query,
            }}
          />
        </div>
      )}
    </div>
  );
};

export { HobbitCity };
