import type {
  SubjectCommentsBrowseOption,
  SubjectCommentsPaginationLink,
} from "@/domains/subject-comments";
import { PaginationBar } from "@/shared/components/subpage/pagination-bar";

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
  const lastNumeric = pagination.findLast((link) => isNumericLabel(link.label));

  return (
    <PaginationBar
      ariaLabel="原生短评分页导航"
      indicator={formatIndicator(activePage, lastNumeric)}
      locked={isBrowsingLocked}
      nextHref={nextLink?.href ?? null}
      onNext={(event) =>
        nextLink &&
        navigateBrowse(event, {
          active: false,
          href: nextLink.href ?? "",
          label: nextLink.label,
        })
      }
      onPrev={(event) =>
        prevLink &&
        navigateBrowse(event, {
          active: false,
          href: prevLink.href ?? "",
          label: prevLink.label,
        })
      }
      prevHref={prevLink?.href ?? null}
    />
  );
};

export { CommentsPagination };
