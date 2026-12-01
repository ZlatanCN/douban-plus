import type { TitleInfo } from "@/modules/subject/domain";
import { StickyNav } from "@/shared/components/layout";
import type { StickyNavProps } from "@/shared/components/layout";

type SubjectStickyNavProps = Omit<StickyNavProps, "className" | "title"> & {
  title: Pick<TitleInfo, "full" | "primary" | "seasonLabel">;
};

const SubjectStickyNav = ({ doc, sections, title }: SubjectStickyNavProps) => {
  const displayTitle =
    title.seasonLabel && title.primary
      ? `${title.primary} ${title.seasonLabel}`
      : title.primary || title.full;

  return <StickyNav doc={doc} sections={sections} title={displayTitle} />;
};

export { SubjectStickyNav };
