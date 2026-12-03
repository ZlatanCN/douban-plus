import { useState } from "preact/hooks";

import { StickyNav } from "@/shared/components/layout";
import { Section } from "@/shared/components/layout/section";
import { LoginModal } from "@/shared/components/login-modal";
import { ModalSession } from "@/shared/components/modal";
import { useModalRequest } from "@/shared/hooks/use-modal-request";

import type { PeopleProfile } from "../domain";
import {
  getPeopleNavSections,
  getPeopleRenderSections,
} from "../section-identity";
import type { PeopleRenderSection } from "../section-identity";
import { PeopleHero } from "./hero";
import { CommonTastesSection, MediaShelfSection } from "./shelves";

type PlaceholderSection = Exclude<
  PeopleRenderSection,
  { kind: "common" } | { kind: "shelf" }
>;

const sectionMoreLink = (
  section: PlaceholderSection
): { href: string; text: string } | undefined => {
  switch (section.kind) {
    case "doulist": {
      const href = section.doulists.createdHref;
      return href ? { href, text: "全部" } : undefined;
    }
    case "writing": {
      const href = section.reviews?.allHref ?? section.notes?.allHref;
      return href ? { href, text: "全部" } : undefined;
    }
    case "statuses": {
      const href = section.statuses.allHref;
      return href ? { href, text: "全部" } : undefined;
    }
    case "appendix": {
      const href =
        section.board?.allHref ?? section.friends?.followingHref ?? null;
      return href ? { href, text: "全部" } : undefined;
    }
    default: {
      return section satisfies never;
    }
  }
};

const sectionSummaryText = (section: PlaceholderSection): string => {
  switch (section.kind) {
    case "doulist": {
      return `${section.doulists.items.length} 个公开豆列`;
    }
    case "writing": {
      const parts: string[] = [];
      if (section.reviews) {
        parts.push(
          `评论 ${section.reviews.totalCount ?? section.reviews.items.length}`
        );
      }
      if (section.notes) {
        parts.push(`日记 ${section.notes.items.length}`);
      }
      return parts.join(" · ");
    }
    case "statuses": {
      return `${section.statuses.items.length} 条近期广播`;
    }
    case "appendix": {
      const parts: string[] = [];
      if (section.board) {
        parts.push(`留言 ${section.board.items.length}`);
      }
      if (
        section.friends?.followingCount !== null &&
        section.friends?.followingCount !== undefined
      ) {
        parts.push(`关注 ${section.friends.followingCount}`);
      }
      if (section.archives.length > 0) {
        parts.push(`足迹 ${section.archives.length} 组`);
      }
      return parts.join(" · ");
    }
    default: {
      return section satisfies never;
    }
  }
};

type PeoplePageProps = {
  doc: Document;
  profile: PeopleProfile;
};

const PeoplePage = ({ doc, profile }: PeoplePageProps) => {
  const login = useModalRequest<string>();
  const [authRevision, setAuthRevision] = useState(0);
  const navSections = getPeopleNavSections(profile);
  const renderSections = getPeopleRenderSections(profile);

  return (
    <>
      <StickyNav
        doc={doc}
        sections={navSections}
        title={profile.identity.name}
      />
      <main class="atv-people">
        <PeopleHero
          authRevision={authRevision}
          doc={doc}
          onRequireLogin={login.handleOpen}
          profile={profile}
        />
        {renderSections.map((section) => {
          if (section.kind === "common") {
            return (
              <CommonTastesSection
                common={section.common}
                doc={doc}
                key={section.id}
              />
            );
          }
          if (section.kind === "shelf") {
            return <MediaShelfSection key={section.id} shelf={section.shelf} />;
          }
          const moreLink = sectionMoreLink(section);
          return (
            <Section
              id={section.id}
              key={section.id}
              {...(moreLink ? { moreLink } : {})}
              title={section.title}
            >
              <p class="atv-people-section-summary">
                {sectionSummaryText(section)}
              </p>
            </Section>
          );
        })}
      </main>
      {login.active ? (
        <ModalSession request={login.active}>
          <LoginModal
            action={login.active.value}
            onAuthenticated={() => {
              setAuthRevision((revision) => revision + 1);
              login.handleClose();
            }}
            onClose={login.handleClose}
          />
        </ModalSession>
      ) : null}
    </>
  );
};

export { PeoplePage };
