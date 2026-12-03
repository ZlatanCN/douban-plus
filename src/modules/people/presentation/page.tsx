import { useState } from "preact/hooks";

import { StickyNav } from "@/shared/components/layout";
import { Section } from "@/shared/components/layout/section";
import { LoginModal } from "@/shared/components/login-modal";
import { ModalSession } from "@/shared/components/modal";
import { useModalRequest } from "@/shared/hooks/use-modal-request";

import { resolvePeopleCk } from "../api/hero-actions";
import type { PeopleProfile } from "../domain";
import {
  getPeopleNavSections,
  getPeopleRenderSections,
} from "../section-identity";
import type { PeopleRenderSection } from "../section-identity";
import { DoulistsSection } from "./doulists";
import { PeopleHero } from "./hero";
import { CommonTastesSection, MediaShelfSection } from "./shelves";
import { WritingSection } from "./writing";

type PlaceholderSection = Exclude<
  PeopleRenderSection,
  | { kind: "common" }
  | { kind: "doulist" }
  | { kind: "shelf" }
  | { kind: "writing" }
>;

type LoginRequest = {
  action: string;
  onAuthenticated?: (() => void) | undefined;
};

const sectionMoreLink = (
  section: PlaceholderSection
): { href: string; text: string } | undefined => {
  switch (section.kind) {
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
  const login = useModalRequest<LoginRequest>();
  const [authRevision, setAuthRevision] = useState(0);
  const navSections = getPeopleNavSections(profile);
  const renderSections = getPeopleRenderSections(profile);
  const isSelf = profile.identity.perspective === "self";
  const doulistCreateHref = isSelf
    ? (profile.doulists?.createHref ??
      profile.identity.createEntries.find((entry) =>
        entry.href.includes("/doulist/new")
      )?.href ??
      null)
    : null;
  const canVoteReview = () => Boolean(resolvePeopleCk(profile.identity.ck));
  const isAuthenticated = Boolean(
    authRevision > 0 || resolvePeopleCk(profile.identity.ck)
  );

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
          onRequireLogin={(action) => login.handleOpen({ action })}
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
          if (section.kind === "doulist") {
            return (
              <DoulistsSection
                createHref={doulistCreateHref}
                doulists={section.doulists}
                key={section.id}
              />
            );
          }
          if (section.kind === "writing") {
            return (
              <WritingSection
                canVote={canVoteReview}
                isAuthenticated={isAuthenticated}
                key={section.id}
                notes={section.notes}
                onRequireLogin={(action, onAuthenticated) =>
                  login.handleOpen({ action, onAuthenticated })
                }
                profileIdentity={profile.identity}
                reviews={section.reviews}
              />
            );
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
            action={login.active.value.action}
            onAuthenticated={() => {
              const continuation = login.active?.value.onAuthenticated;
              setAuthRevision((revision) => revision + 1);
              login.handleClose();
              continuation?.();
            }}
            onClose={login.handleClose}
          />
        </ModalSession>
      ) : null}
    </>
  );
};

export { PeoplePage };
