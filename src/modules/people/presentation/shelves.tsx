import { useEffect, useRef, useState } from "preact/hooks";

import { IconArrow } from "@/shared/components/common/icons";
import { SafeImage } from "@/shared/components/common/safe-image";
import { Section } from "@/shared/components/layout/section";

import type {
  PeopleCommonSection,
  PeopleMediaItem,
  PeopleMediaKind,
  PeopleMediaShelf,
  PeopleMediaStateGroup,
  PeopleMediaStateKey,
} from "../domain";
import { useCommonInterests } from "../runtime/use-common-interests";
import { SHELF_SECTION_IDS } from "../section-identity";

const SHELF_UNITS: Record<PeopleMediaKind, string> = {
  book: "本",
  game: "款",
  movie: "部",
  music: "张",
};

const VINYL_LABELS = [
  "#c68f4e",
  "#6d8fb5",
  "#b86b5e",
  "#7aa38a",
  "#9c7eb8",
  "#b3965e",
] as const;

const SPINE_GRADIENTS = [
  "linear-gradient(180deg, #262930 0%, #16181c 100%)",
  "linear-gradient(180deg, #2a2420 0%, #171412 100%)",
  "linear-gradient(180deg, #20282f 0%, #14191e 100%)",
  "linear-gradient(180deg, #28222c 0%, #17141a 100%)",
  "linear-gradient(180deg, #212925 0%, #141816 100%)",
] as const;

const UINT32_MODULUS = 4_294_967_296;

const hashTitle = (value: string): number => {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = Math.imul(Math.imul(hash, 31) + (value.codePointAt(index) ?? 0), 1);
  }
  return hash < 0 ? hash + UINT32_MODULUS : hash;
};

const getVinylLabelColor = (title: string): string =>
  VINYL_LABELS[hashTitle(title) % VINYL_LABELS.length] ?? VINYL_LABELS[0];

const getSpineVars = (title: string): Record<string, string> => {
  const hash = hashTitle(title);
  const width = 42 + (hash % 11);
  const height = 176 + (Math.trunc(hash / 7) % 30);
  const bg =
    SPINE_GRADIENTS[hash % SPINE_GRADIENTS.length] ?? SPINE_GRADIENTS[0];

  return {
    "--spine-bg": bg,
    "--spine-h": `${height}px`,
    "--spine-w": `${width}px`,
  };
};

const ArchivalSleeve = ({ item }: { item: PeopleMediaItem }) => (
  <div class="atv-people-archival-sleeve">
    <span class="atv-people-archival-sleeve-kicker">{item.subtitle ?? ""}</span>
    <span class="atv-people-archival-sleeve-title">{item.title}</span>
    <span class="atv-people-archival-sleeve-foot">无封面</span>
  </div>
);

const ArtifactArtwork = ({ item }: { item: PeopleMediaItem }) => {
  const sleeve = <ArchivalSleeve item={item} />;
  const coverUrl = item.cover && !item.isDefaultCover ? item.cover : null;
  if (!coverUrl) {
    return sleeve;
  }

  return (
    <SafeImage
      alt={item.title}
      className="atv-people-shelf-cover-img"
      fallback={sleeve}
      src={coverUrl}
    />
  );
};

const PhysicalArtifact = ({
  item,
  kind,
}: {
  item: PeopleMediaItem;
  kind: PeopleMediaKind;
}) => {
  const morphology =
    kind === "movie" && item.mediaForm === "series" ? "series" : kind;
  const artwork = <ArtifactArtwork item={item} />;

  switch (morphology) {
    case "series": {
      return (
        <div class="atv-people-phys-series">
          <div aria-hidden="true" class="atv-people-phys-series-stack" />
          <div class="atv-people-phys-series-box">
            <span class="atv-people-phys-series-badge">BOX SET</span>
            <div class="atv-people-phys-cover-inlay">{artwork}</div>
          </div>
        </div>
      );
    }
    case "music": {
      return (
        <div class="atv-people-phys-vinyl">
          <div
            aria-hidden="true"
            class="atv-people-phys-vinyl-record"
            style={
              {
                "--vinyl-label": getVinylLabelColor(item.title),
              } as Record<string, string>
            }
          />
          <div class="atv-people-phys-vinyl-sleeve">{artwork}</div>
        </div>
      );
    }
    case "book": {
      return (
        <div class="atv-people-phys-book">
          <div aria-hidden="true" class="atv-people-phys-book-pages" />
          <div class="atv-people-phys-book-board">{artwork}</div>
        </div>
      );
    }
    case "game": {
      return (
        <div class="atv-people-phys-game">
          <div class="atv-people-phys-game-case">
            <div class="atv-people-phys-cover-inlay">{artwork}</div>
          </div>
        </div>
      );
    }
    default: {
      return (
        <div class="atv-people-phys-movie">
          <div aria-hidden="true" class="atv-people-phys-movie-disc" />
          <div class="atv-people-phys-movie-case">
            <div class="atv-people-phys-cover-inlay">{artwork}</div>
          </div>
        </div>
      );
    }
  }
};

type PhysicalShelfStageProps = {
  fading?: boolean;
  items: PeopleMediaItem[];
  kind: PeopleMediaKind;
};

const PhysicalShelfStage = ({
  fading = false,
  items,
  kind,
}: PhysicalShelfStageProps) => {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const prevItemsRef = useRef(items);

  useEffect(() => {
    if (prevItemsRef.current === items) {
      return;
    }
    prevItemsRef.current = items;
    setHoveredIndex(null);
  }, [items]);

  return (
    <div
      class={
        fading ? "atv-people-shelf-unit is-fading" : "atv-people-shelf-unit"
      }
    >
      <div class="atv-people-shelf-track">
        <div class="atv-people-shelf-stage">
          {items.map((item, idx) => (
            <a
              aria-label={item.title}
              class={
                hoveredIndex === idx
                  ? "atv-people-shelf-slot is-hovered"
                  : "atv-people-shelf-slot"
              }
              href={item.href}
              key={`${item.href}-${idx}`}
              onBlur={() =>
                setHoveredIndex((curr) => (curr === idx ? null : curr))
              }
              onFocus={() => setHoveredIndex(idx)}
              onMouseEnter={() => setHoveredIndex(idx)}
              onMouseLeave={() =>
                setHoveredIndex((curr) => (curr === idx ? null : curr))
              }
              rel="noopener"
              target="_blank"
            >
              <PhysicalArtifact item={item} kind={kind} />
            </a>
          ))}
        </div>
        <div aria-hidden="true" class="atv-people-shelf-ledge" />
        <div class="atv-people-shelf-plaques">
          {items.map((item, idx) => (
            <a
              aria-hidden="true"
              class={
                hoveredIndex === idx
                  ? "atv-people-shelf-plaque is-hovered"
                  : "atv-people-shelf-plaque"
              }
              href={item.href}
              key={`${item.href}-plaque-${idx}`}
              onMouseEnter={() => setHoveredIndex(idx)}
              onMouseLeave={() =>
                setHoveredIndex((curr) => (curr === idx ? null : curr))
              }
              rel="noopener"
              tabIndex={-1}
              target="_blank"
            >
              <p class="atv-people-shelf-plaque-title">{item.title}</p>
              {item.subtitle ? (
                <p class="atv-people-shelf-plaque-meta">{item.subtitle}</p>
              ) : null}
            </a>
          ))}
        </div>
      </div>
    </div>
  );
};

const SpinesShelfStage = ({ items }: { items: PeopleMediaItem[] }) => (
  <div class="atv-people-shelf-unit">
    <div class="atv-people-spines-stage">
      {items.map((item, idx) => {
        const isLeaning = items.length > 1 && idx === items.length - 1;
        return (
          <a
            class={
              isLeaning
                ? "atv-people-book-spine is-leaning"
                : "atv-people-book-spine"
            }
            href={item.href}
            key={`${item.href}-${idx}`}
            rel="noopener"
            style={getSpineVars(item.title)}
            target="_blank"
            title={item.title}
          >
            <span class="atv-people-book-spine-num">
              {String(idx + 1).padStart(2, "0")}
            </span>
            <span class="atv-people-book-spine-title">{item.title}</span>
          </a>
        );
      })}
    </div>
    <div aria-hidden="true" class="atv-people-shelf-ledge" />
  </div>
);

const CommonTastesSection = ({
  common,
  doc,
}: {
  common: PeopleCommonSection;
  doc?: Document;
}) => {
  const {
    error,
    goNext,
    goPrev,
    isFading,
    items,
    page,
    retry,
    totalCount,
    totalPages,
  } = useCommonInterests(common, doc?.baseURI);

  const isPrevDisabled = page <= 0;
  const isNextDisabled = page >= totalPages - 1;

  return (
    <Section
      actions={
        totalPages > 1 ? (
          <div class="atv-people-common-pager">
            <button
              aria-label="上一组"
              class={
                isPrevDisabled
                  ? "atv-pagination-control is-disabled"
                  : "atv-pagination-control"
              }
              disabled={isPrevDisabled}
              onClick={goPrev}
              type="button"
            >
              <IconArrow class="is-previous" />
            </button>
            <span aria-live="polite" class="atv-pagination-indicator">
              {page + 1} / {totalPages}
            </span>
            <button
              aria-label="下一组"
              class={
                isNextDisabled
                  ? "atv-pagination-control is-disabled"
                  : "atv-pagination-control"
              }
              disabled={isNextDisabled}
              onClick={goNext}
              type="button"
            >
              <IconArrow />
            </button>
          </div>
        ) : undefined
      }
      headingMeta={totalCount}
      id="atv-people-common"
      title="共同的喜好"
    >
      {error ? (
        <div class="atv-people-shelf-error" role="alert">
          <span class="atv-people-shelf-error-text">{error}</span>
          <button class="atv-people-shelf-retry" onClick={retry} type="button">
            重试
          </button>
        </div>
      ) : null}
      <PhysicalShelfStage fading={isFading} items={items} kind="movie" />
    </Section>
  );
};

const formatSingleStateMoreText = (
  kind: PeopleMediaKind,
  count: number | null | undefined
): string => {
  if (count === null || count === undefined) {
    return "全部";
  }
  return `全部 ${count.toLocaleString("en-US")} ${SHELF_UNITS[kind]}`;
};

const resolveSingleStateHeader = (
  shelf: PeopleMediaShelf,
  active: PeopleMediaStateGroup | undefined
): {
  headingMeta: string | undefined;
  moreHref: string | null;
  moreText: string;
} => {
  if (shelf.counts.length > 1) {
    const primaryCount =
      shelf.counts.find((entry) => entry.key === "collect") ?? shelf.counts[0];
    const totalSum = shelf.counts.reduce((sum, entry) => sum + entry.count, 0);
    return {
      headingMeta: primaryCount?.label ?? active?.label,
      moreHref: primaryCount?.href ?? active?.href ?? null,
      moreText: formatSingleStateMoreText(shelf.kind, totalSum),
    };
  }
  const singleCount = active?.count ?? shelf.counts[0]?.count;
  return {
    headingMeta: active?.label,
    moreHref: active?.href ?? shelf.counts[0]?.href ?? null,
    moreText: formatSingleStateMoreText(shelf.kind, singleCount),
  };
};

const MediaShelfSection = ({ shelf }: { shelf: PeopleMediaShelf }) => {
  const [activeKey, setActiveKey] = useState<PeopleMediaStateKey>(
    () => shelf.states[0]?.key ?? "collect"
  );
  const tabRefs = useRef<
    Partial<Record<PeopleMediaStateKey, HTMLButtonElement | null>>
  >({});

  const active =
    shelf.states.find((group) => group.key === activeKey) ?? shelf.states[0];
  const isSingleState = shelf.states.length === 1;
  const isMultiState = shelf.states.length > 1;
  const singleHeader = isSingleState
    ? resolveSingleStateHeader(shelf, active)
    : null;
  const moreHref = singleHeader
    ? singleHeader.moreHref
    : (active?.href ?? shelf.counts[0]?.href ?? null);
  const moreText = singleHeader ? singleHeader.moreText : "全部";
  const moreLink = moreHref ? { href: moreHref, text: moreText } : undefined;
  const items = active?.items ?? [];
  const sectionId = SHELF_SECTION_IDS[shelf.kind];
  const panelId = `${sectionId}-panel`;
  const getTabId = (key: PeopleMediaStateKey) => `${sectionId}-tab-${key}`;
  const activeTabId = active ? getTabId(active.key) : undefined;

  const handleTabKeyDown = (event: KeyboardEvent, currentIndex: number) => {
    const { length } = shelf.states;
    if (length <= 1) {
      return;
    }
    let nextIndex: number | null = null;
    switch (event.key) {
      case "ArrowRight": {
        nextIndex = (currentIndex + 1) % length;
        break;
      }
      case "ArrowLeft": {
        nextIndex = (currentIndex - 1 + length) % length;
        break;
      }
      case "Home": {
        nextIndex = 0;
        break;
      }
      case "End": {
        nextIndex = length - 1;
        break;
      }
      default: {
        return;
      }
    }
    const nextGroup = shelf.states[nextIndex];
    if (!nextGroup) {
      return;
    }
    event.preventDefault();
    setActiveKey(nextGroup.key);
    tabRefs.current[nextGroup.key]?.focus();
  };

  const shelfStage = shelf.hasCovers ? (
    <PhysicalShelfStage items={items} kind={shelf.kind} />
  ) : (
    <SpinesShelfStage items={items} />
  );
  const shelfContent = items.length > 0 ? shelfStage : null;

  return (
    <Section
      actions={
        isMultiState ? (
          <div
            aria-label={`${shelf.title}状态`}
            class="atv-people-segmented"
            role="tablist"
          >
            {shelf.states.map((group, index) => {
              const isActive = group.key === active?.key;
              return (
                <button
                  aria-controls={panelId}
                  aria-selected={isActive ? "true" : "false"}
                  class={
                    isActive
                      ? "atv-people-seg-btn is-active"
                      : "atv-people-seg-btn"
                  }
                  id={getTabId(group.key)}
                  key={group.key}
                  onClick={() => setActiveKey(group.key)}
                  onKeyDown={(event) => handleTabKeyDown(event, index)}
                  ref={(el) => {
                    tabRefs.current[group.key] = el;
                  }}
                  role="tab"
                  tabIndex={isActive ? 0 : -1}
                  type="button"
                >
                  {group.count === null
                    ? group.label
                    : `${group.label} ${group.count.toLocaleString("en-US")}`}
                </button>
              );
            })}
          </div>
        ) : undefined
      }
      headingMeta={singleHeader?.headingMeta}
      id={sectionId}
      {...(moreLink ? { moreLink } : {})}
      title={shelf.title}
    >
      {isMultiState ? (
        <div aria-labelledby={activeTabId} id={panelId} role="tabpanel">
          {shelfContent}
        </div>
      ) : (
        shelfContent
      )}
    </Section>
  );
};

export {
  ArtifactArtwork,
  CommonTastesSection,
  MediaShelfSection,
  PhysicalShelfStage,
  SpinesShelfStage,
};
