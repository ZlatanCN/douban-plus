import type { NavSection } from "@/modules/subject/domain";

import { SUBJECT_SECTIONS } from "./section-identity";
import type { SubjectSectionData } from "./section-identity";

const computeNavSections = (data: SubjectSectionData): NavSection[] =>
  SUBJECT_SECTIONS.filter((entry) => entry.visible(data)).map((entry) => ({
    id: entry.id,
    label: entry.navLabel(data),
  }));

export { computeNavSections };
