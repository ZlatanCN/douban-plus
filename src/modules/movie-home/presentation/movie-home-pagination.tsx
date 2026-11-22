import { IconArrow } from "@/shared/components/common/icons";

type MovieHomePaginationProps = {
  className?: string;
  label: string;
  onPageChange: (page: number) => void;
  page: number;
  pageCount: number;
};

const MovieHomePagination = ({
  className = "",
  label,
  onPageChange,
  page,
  pageCount,
}: MovieHomePaginationProps) => (
  <nav
    aria-label={label}
    class={`atv-movie-home-pagination${className ? ` ${className}` : ""}`}
  >
    <button
      aria-label="上一组"
      class="atv-movie-home-previous"
      disabled={page === 1}
      onClick={() => onPageChange(page - 1)}
      type="button"
    >
      <IconArrow class="is-previous" />
    </button>
    <span aria-live="polite" class="atv-movie-home-page-count">
      {`${page} / ${pageCount}`}
    </span>
    <button
      aria-label="下一组"
      class="atv-movie-home-next"
      disabled={page === pageCount}
      onClick={() => onPageChange(page + 1)}
      type="button"
    >
      <IconArrow />
    </button>
  </nav>
);

export { MovieHomePagination };
export type { MovieHomePaginationProps };
