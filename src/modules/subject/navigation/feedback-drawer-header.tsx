import type { ComponentChildren } from "preact";
import { useId, useRef } from "preact/hooks";

import type {
  CommentSortKey,
  ScoreFilterKey,
} from "@/domains/subject-comments";
import { IconClose, IconSearch } from "@/shared/components/common/icons";
import { ModalCloseButton } from "@/shared/components/modal";
import { useModalClose } from "@/shared/components/modal/modal-close-context";

type DistributionSegment = {
  label: string;
  color: string;
  fraction: number;
  percent: number;
};

type DrawerHeaderProps = {
  kind: "comment" | "review";
  label: string;
  action?: ComponentChildren;
  counts: Readonly<Partial<Record<ScoreFilterKey, number>>>;
  distribution: readonly DistributionSegment[];
  loaded?: number | undefined;
  total: number | undefined;
  query: string;
  score: ScoreFilterKey;
  sort: CommentSortKey;
  titleId: string;
  onQueryChange: (query: string) => void;
  onScoreChange: (score: ScoreFilterKey) => void;
  onSortChange: (sort: CommentSortKey) => void;
};

const units = { comment: "条", review: "篇" } as const;

const scores = [
  ["all", "全部"],
  ["h", "好评"],
  ["m", "一般"],
  ["l", "差评"],
] as const satisfies readonly (readonly [ScoreFilterKey, string])[];
const sorts = [
  ["hot", "热门"],
  ["new", "最新"],
  ["follows", "好友"],
] as const satisfies readonly (readonly [CommentSortKey, string])[];
const numberFormatter = new Intl.NumberFormat("zh-CN");
const DrawerCloseButton = ({ label }: { label: string }) => (
  <ModalCloseButton
    ariaLabel={label}
    className="atv-comments-drawer-close"
    onClick={useModalClose()}
    size={18}
  />
);

const DrawerDistribution = ({
  label: loadedLabel,
  segments,
}: {
  label: string;
  segments: readonly DistributionSegment[];
}) => (
  <div class="atv-comments-drawer-dist">
    <div aria-hidden="true" class="atv-comments-drawer-dist-bar">
      {segments
        .filter(({ fraction }) => fraction > 0)
        .map(({ color, fraction, label }) => (
          <span
            key={label}
            style={{ background: color, width: `${fraction * 100}%` }}
          />
        ))}
    </div>
    <fieldset
      aria-label={`${loadedLabel}的评分分布`}
      class="atv-comments-drawer-dist-legend"
    >
      <span aria-hidden="true">{loadedLabel}</span>
      {segments.map(({ color, label, percent }) => (
        <span key={label}>
          <i aria-hidden="true" style={{ background: color }} />
          {label} <b>{percent}%</b>
        </span>
      ))}
    </fieldset>
  </div>
);

const FeedbackDrawerHeader = ({
  action,
  kind,
  label,
  counts,
  distribution,
  loaded,
  query,
  score,
  sort,
  onQueryChange,
  onScoreChange,
  onSortChange,
  titleId,
  total,
}: DrawerHeaderProps) => {
  const unit = units[kind];
  const searchPlaceholder =
    kind === "comment" ? `搜索${label}内容或作者` : `搜索${label}标题或作者`;
  const searchId = useId();
  const searchRef = useRef<HTMLInputElement>(null);
  return (
    <header class="atv-comments-drawer-header">
      <div class="atv-comments-drawer-context">
        <h2 class="atv-comments-drawer-title" id={titleId}>
          全部{label}
          {total !== undefined || loaded !== undefined ? (
            <span class="atv-comments-drawer-total">
              {total === undefined
                ? `已加载 ${numberFormatter.format(loaded ?? 0)} ${unit}`
                : numberFormatter.format(total)}
            </span>
          ) : null}
        </h2>
        <div class="atv-comments-drawer-actions">
          {action}
          <DrawerCloseButton label={`关闭${label}抽屉`} />
        </div>
      </div>
      <div class="atv-comments-drawer-search">
        <IconSearch />
        <label class="atv-sr-only" htmlFor={searchId}>
          {searchPlaceholder}
        </label>
        <input
          autoComplete="off"
          id={searchId}
          name={`${kind}-search`}
          onInput={(event) => onQueryChange(event.currentTarget.value)}
          placeholder={searchPlaceholder}
          ref={searchRef}
          spellcheck={false}
          type="search"
          value={query}
        />
        {query ? (
          <button
            aria-label="清空搜索"
            class="atv-comments-drawer-clear"
            onClick={() => {
              onQueryChange("");
              searchRef.current?.focus({ preventScroll: true });
            }}
            type="button"
          >
            <IconClose size={17} />
          </button>
        ) : null}
      </div>
      <div class="atv-comments-drawer-filters">
        <fieldset aria-label="评价筛选" class="atv-comments-drawer-chips">
          {scores.map(([key, scoreLabel]) => (
            <button
              aria-pressed={score === key}
              class="atv-comments-drawer-chip"
              key={key}
              onClick={() => onScoreChange(key)}
              type="button"
            >
              {scoreLabel}
              {typeof counts[key] === "number" ? (
                <span
                  class="atv-comments-drawer-chip-count"
                  title={kind === "comment" ? "已加载短评中的条数" : undefined}
                >
                  {numberFormatter.format(counts[key])}
                </span>
              ) : null}
            </button>
          ))}
        </fieldset>
        <fieldset aria-label="排序" class="atv-comments-drawer-sort">
          {sorts.map(([key, sortLabel]) => (
            <button
              aria-pressed={sort === key}
              key={key}
              onClick={() => onSortChange(key)}
              type="button"
            >
              {sortLabel}
            </button>
          ))}
        </fieldset>
      </div>
      {distribution.length > 0 ? (
        <DrawerDistribution label={`已加载${label}`} segments={distribution} />
      ) : null}
    </header>
  );
};

export { FeedbackDrawerHeader, numberFormatter };
export type { DistributionSegment };
