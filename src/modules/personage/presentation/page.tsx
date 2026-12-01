import { useState } from "preact/hooks";

import { PhotoCommentsModal } from "@/domains/photo-reader";
import type { PhotoViewerSource } from "@/domains/photo-reader";
import { StickyNav } from "@/shared/components/layout";
import { LoginModal } from "@/shared/components/login-modal";
import { ModalSession, PosterModal } from "@/shared/components/modal";
import type { ImageModalSource } from "@/shared/components/modal";
import { useModalRequest } from "@/shared/hooks/use-modal-request";
import type { StickyNavigation } from "@/shared/hooks/use-sticky-navigation";
import { getCk } from "@/shared/utils/request";

import type { PersonageProfile } from "../domain";
import { PersonageAwardsSection } from "./awards";
import { PersonageCollaborators } from "./collaborators";
import { PersonageGallerySection } from "./gallery";
import { PersonageHero, splitPersonageName } from "./hero";
import { PersonageActions } from "./personage-actions";
import { PersonageCollectionModal } from "./personage-collection-modal";
import { PersonageTimeline } from "./timeline";
import { PersonageWorkRail } from "./works";

type PersonagePageProps = {
  doc: Document;
  navigation: StickyNavigation | undefined;
  profile: PersonageProfile;
};

const PersonagePage = ({ doc, navigation, profile }: PersonagePageProps) => {
  const activeImage = useModalRequest<ImageModalSource>();
  const activePhoto = useModalRequest<PhotoViewerSource>();
  const login = useModalRequest<string>();
  const collection = useModalRequest<boolean>();
  const [collected, setCollected] = useState(false);
  const [authRevision, setAuthRevision] = useState(0);
  const { primaryName } = splitPersonageName(profile.name);

  const handleOpenPortrait = (src: string, alt: string) => {
    activeImage.handleOpen({ alt, src });
  };

  const handleOpenCollection = () => {
    if (getCk()) {
      collection.handleOpen(true);
    } else {
      login.handleOpen("收藏人物");
    }
  };

  return (
    <>
      {navigation ? <StickyNav {...navigation} title={primaryName} /> : null}
      <main class="atv-personage">
        <PersonageHero
          actions={
            profile.following !== undefined || profile.canCollect ? (
              <PersonageActions
                authRevision={authRevision}
                collected={collected}
                following={profile.following}
                id={profile.id}
                {...(profile.canCollect
                  ? { onCollect: handleOpenCollection }
                  : {})}
                onLogin={login.handleOpen}
              />
            ) : null
          }
          onOpenPortrait={handleOpenPortrait}
          profile={profile}
        />
        <PersonageAwardsSection awards={profile.awards} />
        <PersonageTimeline
          id="atv-personage-recent-works"
          rail={profile.recentWorks}
          title="近作"
          upcoming={profile.upcomingWorks}
        />
        <PersonageWorkRail
          id="atv-personage-representative-works"
          rail={profile.representativeWorks}
          title="作品选"
        />
        <PersonageCollaborators collaborators={profile.collaborators} />
        <PersonageGallerySection
          gallery={profile.gallery}
          name={primaryName}
          onOpenImage={activeImage.handleOpen}
          onOpenPhoto={activePhoto.handleOpen}
        />
      </main>
      {activeImage.active ? (
        <ModalSession request={activeImage.active}>
          <PosterModal
            alt={activeImage.active.value.alt}
            onClose={activeImage.handleClose}
            {...(activeImage.active.value.previewSrc
              ? { previewSrc: activeImage.active.value.previewSrc }
              : {})}
            src={activeImage.active.value.src}
          />
        </ModalSession>
      ) : null}
      {activePhoto.active ? (
        <ModalSession request={activePhoto.active}>
          <PhotoCommentsModal
            authRevision={authRevision}
            category="照片"
            doc={doc}
            key={activePhoto.active.value.href}
            onClose={activePhoto.handleClose}
            onLoginRequired={login.handleOpen}
            photo={activePhoto.active.value}
            title={primaryName}
          />
        </ModalSession>
      ) : null}
      {collection.active ? (
        <ModalSession request={collection.active}>
          <PersonageCollectionModal
            onClose={collection.handleClose}
            onCollected={setCollected}
            profile={profile}
          />
        </ModalSession>
      ) : null}
      {login.active ? (
        <ModalSession request={login.active}>
          <LoginModal
            action={login.active.value}
            onAuthenticated={() => {
              setAuthRevision((revision) => revision + 1);
              login.handleClose();
              if (login.active?.value === "收藏人物") {
                collection.handleOpen(true);
              }
            }}
            onClose={login.handleClose}
          />
        </ModalSession>
      ) : null}
    </>
  );
};

export { PersonagePage };
