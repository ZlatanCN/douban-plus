import { useState } from "preact/hooks";

import { StickyNav } from "@/shared/components/layout";
import { LoginModal } from "@/shared/components/login-modal";
import { ModalSession } from "@/shared/components/modal";
import { useModalRequest } from "@/shared/hooks/use-modal-request";

import { resolvePeopleCk } from "../api/hero-actions";
import type { PeopleProfile } from "../domain";
import {
  getPeopleNavSections,
  getPeopleRenderSections,
} from "../section-identity";
import { AppendixSection } from "./appendix";
import { DoulistsSection } from "./doulists";
import { PeopleHero } from "./hero";
import { CommonTastesSection, MediaShelfSection } from "./shelves";
import { PeopleNoticeToast, usePeopleNotice } from "./social-shared";
import { StatusesSection } from "./statuses";
import { WritingSection } from "./writing";

type LoginRequest = {
  action: string;
  onAuthenticated?: (() => void) | undefined;
};

type PeoplePageProps = {
  doc: Document;
  profile: PeopleProfile;
};

const PeoplePage = ({ doc, profile }: PeoplePageProps) => {
  const login = useModalRequest<LoginRequest>();
  const [authRevision, setAuthRevision] = useState(0);
  const { dismiss, notice, notify } = usePeopleNotice();
  const renderSections = getPeopleRenderSections(profile);
  const navSections = getPeopleNavSections(renderSections);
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
      <PeopleNoticeToast notice={notice} onDismiss={dismiss} />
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
          if (section.kind === "statuses") {
            return (
              <StatusesSection
                id={section.id}
                isAuthenticated={isAuthenticated}
                key={section.id}
                onNotify={notify}
                onRequireLogin={(action, onAuthenticated) =>
                  login.handleOpen({ action, onAuthenticated })
                }
                perspective={profile.identity.perspective}
                statuses={section.statuses}
              />
            );
          }
          return (
            <AppendixSection
              archives={section.archives}
              board={section.board}
              friends={section.friends}
              id={section.id}
              isAuthenticated={isAuthenticated}
              key={section.id}
              onNotify={notify}
              onRequireLogin={(action, onAuthenticated) =>
                login.handleOpen({ action, onAuthenticated })
              }
              profileIdentity={profile.identity}
              title={section.title}
            />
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
