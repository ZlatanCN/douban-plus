import { useEffect, useState } from "preact/hooks";

import { noteComposerUrl } from "@/domains/subject-discussions/compose-navigation";
import { DiscussionComposeModal } from "@/domains/subject-discussions/studio/discussion-compose-modal";
import { StickyNav } from "@/shared/components/layout";
import { LoginModal } from "@/shared/components/login-modal";
import { ModalSession } from "@/shared/components/modal";
import { useModalRequest } from "@/shared/hooks/use-modal-request";

import { fetchPeopleIdentity, resolvePeopleCk } from "../api/hero-actions";
import type { PeopleIdentity, PeopleProfile } from "../domain";
import {
  getPeopleNavSections,
  getPeopleRenderSections,
} from "../section-identity";
import { AccountSettingsModal } from "../settings/modal";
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
  const settings = useModalRequest<HTMLElement>();
  const note = useModalRequest<HTMLElement>();
  const [profileRevision, setProfileRevision] = useState(0);
  const [refreshedIdentity, setRefreshedIdentity] =
    useState<PeopleIdentity | null>(null);
  const baseIdentity = profile.identity;
  const currentIdentity =
    refreshedIdentity?.id === baseIdentity.id
      ? refreshedIdentity
      : baseIdentity;

  useEffect(() => {
    if (!profileRevision || baseIdentity.perspective !== "self") {
      return;
    }
    const request = new AbortController();
    const refreshIdentity = async (): Promise<void> => {
      try {
        const fresh = await fetchPeopleIdentity({
          id: baseIdentity.id,
          signal: request.signal,
        });
        if (!request.signal.aborted && fresh?.perspective === "self") {
          setRefreshedIdentity(fresh);
        }
      } catch {
        // Keep the last confirmed profile when refresh fails.
      }
    };
    void refreshIdentity();
    return () => request.abort();
  }, [baseIdentity.id, baseIdentity.perspective, profileRevision]);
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
        title={currentIdentity.name}
      />
      <PeopleNoticeToast notice={notice} onDismiss={dismiss} />
      {isSelf && note.active && (
        <ModalSession request={note.active}>
          <DiscussionComposeModal
            kind="note"
            href={noteComposerUrl}
            sourceId={currentIdentity.id}
            onLoginRequired={(action, onAuthenticated) =>
              login.handleOpen({ action, onAuthenticated })
            }
            onClose={() => {
              const trigger = note.active?.value;
              note.handleClose();
              if (trigger) {
                doc.defaultView?.requestAnimationFrame(() => trigger.focus());
              }
            }}
            onPublished={(url) => {
              note.handleClose();
              doc.defaultView?.location.assign(url);
            }}
          />
        </ModalSession>
      )}
      {isSelf && settings.active ? (
        <ModalSession request={settings.active}>
          <AccountSettingsModal
            doc={doc}
            identity={currentIdentity}
            onClose={() => {
              const trigger = settings.active?.value;
              settings.handleClose();
              if (trigger) {
                doc.defaultView?.requestAnimationFrame(() => trigger.focus());
              }
            }}
            onProfileChanged={() =>
              setProfileRevision((revision) => revision + 1)
            }
          />
        </ModalSession>
      ) : null}
      <main class="atv-people">
        <PeopleHero
          authRevision={authRevision}
          doc={doc}
          onRequireLogin={(action) => login.handleOpen({ action })}
          onWriteNote={note.handleOpen}
          onOpenSettings={settings.handleOpen}
          profile={{ ...profile, identity: currentIdentity }}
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
                authRevision={authRevision}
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
                authRevision={authRevision}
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
