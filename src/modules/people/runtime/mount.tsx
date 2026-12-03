import { render } from "preact";

import { extractPeopleProfile } from "@/modules/people/extract/profile";
import { PeoplePage } from "@/modules/people/presentation/page";
import { installEnhancedRoot } from "@/shared/runtime/enhanced-document";
import type { PageLocation } from "@/shared/runtime/page-mount";

const RESERVED_PEOPLE_SEGMENTS = new Set(["mine", "new", "settings"]);

const isPeopleHomepage = (location: PageLocation): boolean => {
  if (location.hostname !== "www.douban.com") {
    return false;
  }

  const segment = location.pathname.match(/^\/people\/(?<segment>[^/]+)\/?$/u)
    ?.groups?.segment;
  if (!segment) {
    return false;
  }

  return !RESERVED_PEOPLE_SEGMENTS.has(segment.toLowerCase());
};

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
