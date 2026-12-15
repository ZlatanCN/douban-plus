import { displayTitle } from "@/modules/subject/display-title";
import type { TitleInfo } from "@/modules/subject/domain";
import { StickyNav } from "@/shared/components/layout";
import type { StickyNavProps } from "@/shared/components/layout";

type SubjectStickyNavProps = Omit<StickyNavProps, "className" | "title"> & {
  title: Pick<TitleInfo, "full" | "primary" | "seasonLabel">;
};

const SubjectStickyNav = ({ title, ...props }: SubjectStickyNavProps) => (
  <StickyNav {...props} title={displayTitle(title)} />
);

export { SubjectStickyNav };
