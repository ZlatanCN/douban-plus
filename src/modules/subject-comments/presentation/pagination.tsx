import type {
  SubjectCommentsBrowseOption,
  SubjectCommentsPaginationLink,
} from "@/domains/subject-comments";
import { IconArrow } from "@/shared/components/common/icons";

type CommentsPaginationProps = {
  isBrowsingLocked: boolean;
  navigateBrowse: (
    event: MouseEvent,
    option: SubjectCommentsBrowseOption
  ) => void;
  pagination: SubjectCommentsPaginationLink[];
};

const isPreviousLink = (link: SubjectCommentsPaginationLink): boolean =>
  link.relation === "prev" ||
  link.label.includes("前页") ||
  link.label.includes("上一页");

const isNextLink = (link: SubjectCommentsPaginationLink): boolean =>
  link.relation === "next" ||
  link.label.includes("后页") ||
  link.label.includes("下一页");

const isNumericLabel = (label: string): boolean => /^\d+$/u.test(label.trim());

const formatIndicator = (
  activePage: SubjectCommentsPaginationLink | undefined,
  lastNumeric: SubjectCommentsPaginationLink | undefined
): string | null => {
  if (!activePage) {
    return null;
  }
  if (lastNumeric && activePage !== lastNumeric) {
    return `${activePage.label} / ${lastNumeric.label}`;
  }
  return isNumericLabel(activePage.label)
    ? `第 ${activePage.label} 页`
    : activePage.label;
};

const CommentsPagination = ({
  isBrowsingLocked,
  navigateBrowse,
  pagination,
}: CommentsPaginationProps) => {
  if (pagination.length === 0) {
    return null;
  }

  const prevLink = pagination.find(isPreviousLink) ?? null;
  const nextLink = pagination.find(isNextLink) ?? null;
  const activePage = pagination.find((link) => link.active);
  const numericPages = pagination.filter((link) => isNumericLabel(link.label));
  const lastNumeric = numericPages.at(-1);
  const indicator = formatIndicator(activePage, lastNumeric);

  return (
    <nav aria-label="原生短评分页导航" class="atv-pagination">
      {prevLink?.href ? (
        <a
          aria-disabled={isBrowsingLocked ? "true" : undefined}
          aria-label="上一页"
          class="atv-pagination-control"
          href={prevLink.href}
          onClick={(event) =>
            navigateBrowse(event, {
              active: false,
              href: prevLink.href ?? "",
              label: prevLink.label,
            })
          }
        >
          <IconArrow class="is-previous" />
        </a>
      ) : (
        <span
          aria-disabled="true"
          aria-label="上一页"
          class="atv-pagination-control is-disabled"
        >
          <IconArrow class="is-previous" />
        </span>
      )}
      {indicator ? (
        <span aria-current="page" class="atv-pagination-indicator">
          {indicator}
        </span>
      ) : null}
      {nextLink?.href ? (
        <a
          aria-disabled={isBrowsingLocked ? "true" : undefined}
          aria-label="下一页"
          class="atv-pagination-control"
          href={nextLink.href}
          onClick={(event) =>
            navigateBrowse(event, {
              active: false,
              href: nextLink.href ?? "",
              label: nextLink.label,
            })
          }
        >
          <IconArrow />
        </a>
      ) : (
        <span
          aria-disabled="true"
          aria-label="下一页"
          class="atv-pagination-control is-disabled"
        >
          <IconArrow />
        </span>
      )}
    </nav>
  );
};

export { CommentsPagination };
