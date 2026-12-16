import { render } from "preact";

import { extractPeopleProfile } from "@/modules/people/extract/profile";
import { PeoplePage } from "@/modules/people/presentation/page";
import { installEnhancedRoot } from "@/shared/runtime/enhanced-document";
import type { PageLocation } from "@/shared/runtime/page-mount";
import {
  enhancedPageRoutes,
  matchesPageRoute,
} from "@/shared/runtime/page-routes";

const isPeopleHomepage = (location: PageLocation): boolean =>
  matchesPageRoute(enhancedPageRoutes.people, location);

const mountPeople = (doc: Document = document): void => {
  if (doc.querySelector("#atv-douban-root")) {
    return;
  }

  const profile = extractPeopleProfile(doc);
  if (!profile) {
    return;
  }

  if (
    installEnhancedRoot(doc, (root) =>
      render(<PeoplePage doc={doc} profile={profile} />, root)
    )
  ) {
    doc.title = profile.identity.name;
  }
};

export { isPeopleHomepage, mountPeople };
