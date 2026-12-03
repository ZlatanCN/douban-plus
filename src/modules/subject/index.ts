import type { PageMount } from "@/shared/runtime/page-mount";
import {
  enhancedPageRoutes,
  matchesPageRoute,
} from "@/shared/runtime/page-routes";

import { mountSubject as mountSubjectPage } from "./runtime/mount";

const subjectPage: PageMount = {
  matches: (location) => matchesPageRoute(enhancedPageRoutes.subject, location),
  mount: mountSubjectPage,
};

export { mountSubject } from "./runtime/mount";
export { subjectPage };
