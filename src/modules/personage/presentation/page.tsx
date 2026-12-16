import { useState } from "preact/hooks";

import { PhotoCommentsModal } from "@/domains/photo-reader";
import type { PhotoViewerSource } from "@/domains/photo-reader";
import { StickyNav } from "@/shared/components/layout";
import { LoginModal } from "@/shared/components/login-modal";
import { ModalSession, PosterModal } from "@/shared/components/modal";
import type { ImageModalSource } from "@/shared/components/modal";
import { useAccount } from "@/shared/hooks/use-account";
import { useModalRequest } from "@/shared/hooks/use-modal-request";
import { getCk } from "@/shared/utils/request";

import type { PersonageProfile } from "../domain";
import type { PersonageSection } from "../section-identity";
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
  profile: PersonageProfile;
  sections: readonly PersonageSection[];
};

type PersonageSectionContentProps = {
  name: string;
  onOpenImage: (image: ImageModalSource) => void;
  onOpenPhoto: (photo: PhotoViewerSource) => void;
  section: PersonageSection;
};

const PersonageSectionContent = ({
  name,
  onOpenImage,
  onOpenPhoto,
  section,
}: PersonageSectionContentProps) => {
  const { id, label: title } = section;
  switch (section.kind) {
    case "awards": {
      return (
        <PersonageAwardsSection awards={section.awards} id={id} title={title} />
      );
    }
    case "recentWorks": {
      return (
        <PersonageTimeline
          id={id}
          rail={section.rail}
          title={title}
          upcoming={section.upcoming}
        />
      );
    }
    case "representativeWorks": {
      return <PersonageWorkRail id={id} rail={section.rail} title={title} />;
    }
    case "collaborators": {
      return (
        <PersonageCollaborators
          collaborators={section.collaborators}
          id={id}
          title={title}
        />
      );
    }
    case "gallery": {
      return (
        <PersonageGallerySection
          gallery={section.gallery}
          id={id}
          name={name}
          onOpenImage={onOpenImage}
          onOpenPhoto={onOpenPhoto}
          title={title}
        />
      );
    }
    default: {
      return section satisfies never;
    }
  }
};

const PersonagePage = ({ doc, profile, sections }: PersonagePageProps) => {
  const activeImage = useModalRequest<ImageModalSource>();
  const activePhoto = useModalRequest<PhotoViewerSource>();
  const login = useModalRequest<string>();
  const collection = useModalRequest<boolean>();
  const [collected, setCollected] = useState(false);
  const [authRevision, setAuthRevision] = useState(0);
  const account = useAccount(doc, authRevision > 0);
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
      {sections.length > 0 ? (
        <StickyNav
          controls={{
            account,
            loginOpen: Boolean(login.active),
            onLogin: () => login.handleOpen("查看个人主页"),
          }}
          doc={doc}
          sections={sections}
          title={primaryName}
        />
      ) : null}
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
        {sections.map((section) => (
          <PersonageSectionContent
            key={section.id}
            name={primaryName}
            onOpenImage={activeImage.handleOpen}
            onOpenPhoto={activePhoto.handleOpen}
            section={section}
          />
        ))}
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
