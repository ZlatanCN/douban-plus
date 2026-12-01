import type { TitleInfo } from "@/modules/subject/domain";
import { StickyNav } from "@/shared/components/layout";
import type { StickyNavProps } from "@/shared/components/layout/sticky-nav";

type SubjectStickyNavProps = Omit<StickyNavProps, "className" | "title"> & {
  title: Pick<TitleInfo, "full" | "primary" | "seasonLabel">;
};

const SubjectStickyNav = ({ title, ...navigation }: SubjectStickyNavProps) => {
  const displayTitle =
    title.seasonLabel && title.primary
      ? `${title.primary} ${title.seasonLabel}`
      : title.primary || title.full;

  return <StickyNav {...navigation} title={displayTitle} />;
};

export { SubjectStickyNav };
