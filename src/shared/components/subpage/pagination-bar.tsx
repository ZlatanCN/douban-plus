import { IconArrow } from "@/shared/components/common/icons";

type PaginationControlProps = {
  direction: "prev" | "next";
  href: string | null;
  locked: boolean;
  onClick: (event: MouseEvent) => void;
};

const PaginationControl = ({
  direction,
  href,
  locked,
  onClick,
}: PaginationControlProps) => {
  const label = direction === "prev" ? "上一页" : "下一页";
  const icon =
    direction === "prev" ? <IconArrow class="is-previous" /> : <IconArrow />;
  if (!href) {
    return (
      <span
        aria-disabled="true"
        aria-label={label}
        class="atv-pagination-control is-disabled"
      >
        {icon}
      </span>
    );
  }
  return (
    <a
      aria-disabled={locked ? "true" : undefined}
      aria-label={label}
      class="atv-pagination-control"
      href={href}
      onClick={onClick}
    >
      {icon}
    </a>
  );
};

type PaginationBarProps = {
  ariaLabel: string;
  indicator: string | null;
  locked: boolean;
  nextHref: string | null;
  onNext: (event: MouseEvent) => void;
  onPrev: (event: MouseEvent) => void;
  prevHref: string | null;
};

const PaginationBar = ({
  ariaLabel,
  indicator,
  locked,
  nextHref,
  onNext,
  onPrev,
  prevHref,
}: PaginationBarProps) => (
  <nav aria-label={ariaLabel} class="atv-pagination">
    <PaginationControl
      direction="prev"
      href={prevHref}
      locked={locked}
      onClick={onPrev}
    />
    {indicator ? (
      <span aria-current="page" class="atv-pagination-indicator">
        {indicator}
      </span>
    ) : null}
    <PaginationControl
      direction="next"
      href={nextHref}
      locked={locked}
      onClick={onNext}
    />
  </nav>
);

export { PaginationBar };
