import { useCallback, useMemo, useState } from "preact/hooks";

import {
  handleLayoutNavigationClick,
  StickyNav,
} from "@/shared/components/layout";
import { LoginModal } from "@/shared/components/login-modal";
import { ModalSession } from "@/shared/components/modal";
import { useModalRequest } from "@/shared/hooks/use-modal-request";
import { useStickyNavigation } from "@/shared/hooks/use-sticky-navigation";

import type {
  ResolvedSubjectAllPhotosPageData,
  ResolvedSubjectPhotoGroup,
  ResolvedSubjectPhotoPreview,
} from "../domain";
import { archivePhotoSource } from "../domain/photo-source";
import { PhotoCommentsModal } from "./photo-comments-modal";
import { PhotoUploadModal } from "./photo-upload-modal";

type SubjectAllPhotosPageProps = {
  data: ResolvedSubjectAllPhotosPageData;
  doc: Document;
};

const numberFormatter = new Intl.NumberFormat("zh-CN");
const photoGroupId = (index: number): string =>
  `atv-photo-archive-section-${index + 1}`;

const PhotoGroup = ({
  group,
  index,
  onOpenPhoto,
  title,
}: {
  group: ResolvedSubjectPhotoGroup;
  index: number;
  onOpenPhoto: (photo: ResolvedSubjectPhotoPreview, category: string) => void;
  title: string;
}) => {
  const headingId = `atv-photo-archive-group-${index + 1}`;

  return (
    <section
      aria-labelledby={headingId}
      class="atv-photo-archive-group"
      id={photoGroupId(index)}
    >
      <header class="atv-photo-archive-group-heading">
        <div>
          <h2 id={headingId}>{group.label}</h2>
          <p class="atv-photo-archive-count">
            {numberFormatter.format(group.count)} 张
          </p>
        </div>
        <a class="atv-photo-archive-all" href={group.allHref}>
          查看全部 <span aria-hidden="true">↗</span>
        </a>
      </header>
      <ul aria-label={`${group.label}预览`} class="atv-photo-archive-grid">
        {group.photos.map((photo, photoIndex) => (
          <li
            class="atv-photo-archive-item"
            key={photo.href}
            style={{
              "--atv-photo-archive-aspect-ratio": String(photo.aspectRatio),
            }}
          >
            <a
              aria-label={`查看《${title}》${group.label}第 ${photoIndex + 1} 张`}
              class="atv-photo-archive-tile"
              href={photo.href}
              onClick={(event) => {
                if (
                  event.button !== 0 ||
                  event.altKey ||
                  event.ctrlKey ||
                  event.metaKey ||
                  event.shiftKey
                ) {
                  return;
                }
                event.preventDefault();
                onOpenPhoto(photo, group.label);
              }}
            >
              <img alt="" loading="lazy" {...archivePhotoSource(photo.src)} />
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
};

const SubjectAllPhotosPage = ({ data, doc }: SubjectAllPhotosPageProps) => {
  const activePhoto = useModalRequest<{
    category: string;
    photo: ResolvedSubjectPhotoPreview;
  }>();
  const activeUpload = useModalRequest<string>();
  const {
    active: activeLogin,
    handleClose: closeLogin,
    handleOpen: openLogin,
  } = useModalRequest<string>();
  const [authRevision, setAuthRevision] = useState(0);
  const handleLoginAuthenticated = useCallback((): void => {
    closeLogin();
    setAuthRevision((revision) => revision + 1);
  }, [closeLogin]);
  const sections = useMemo(
    () =>
      data.groups.map((group, index) => ({
        id: photoGroupId(index),
        label: group.label,
      })),
    [data.groups]
  );
  const navigation = useStickyNavigation(doc, sections);

  return (
    <>
      <StickyNav
        {...navigation}
        className="atv-photo-archive-nav"
        title={data.title}
      />
      <main class="atv-photo-archive">
        <header class="atv-photo-archive-hero">
          <div class="atv-photo-archive-toolbar">
            <a class="atv-photo-archive-back" href={data.subjectHref}>
              <span aria-hidden="true">←</span> 返回作品
            </a>
            {data.uploadHref ? (
              <button
                class="atv-photo-archive-upload"
                onClick={() => activeUpload.handleOpen(data.uploadHref ?? "")}
                type="button"
              >
                上传图片 <span aria-hidden="true">↗</span>
              </button>
            ) : null}
          </div>
          <div class="atv-photo-archive-intro">
            <p>影像档案</p>
            <h1>{data.title}</h1>
            <nav aria-label="图集分类索引" class="atv-photo-archive-index">
              {data.groups.map((group, index) => (
                <a
                  href={`#${photoGroupId(index)}`}
                  key={group.allHref}
                  onClick={(event) =>
                    handleLayoutNavigationClick(
                      event,
                      photoGroupId(index),
                      navigation.onJump
                    )
                  }
                >
                  <span class="atv-photo-archive-index-label">
                    {group.label}
                  </span>
                  <span class="atv-photo-archive-index-count">
                    {numberFormatter.format(group.count)} 张
                  </span>
                </a>
              ))}
            </nav>
          </div>
        </header>
        <div class="atv-photo-archive-groups">
          {data.groups.map((group, index) => (
            <PhotoGroup
              group={group}
              index={index}
              key={group.allHref}
              onOpenPhoto={(photo, category) =>
                activePhoto.handleOpen({ category, photo })
              }
              title={data.title}
            />
          ))}
        </div>
      </main>
      {activePhoto.active ? (
        <ModalSession request={activePhoto.active}>
          <PhotoCommentsModal
            authRevision={authRevision}
            category={activePhoto.active.value.category}
            doc={doc}
            key={activePhoto.active.value.photo.href}
            onLoginRequired={openLogin}
            onClose={activePhoto.handleClose}
            photo={activePhoto.active.value.photo}
            title={data.title}
          />
        </ModalSession>
      ) : null}
      {activeUpload.active ? (
        <ModalSession request={activeUpload.active}>
          <PhotoUploadModal
            doc={doc}
            href={activeUpload.active.value}
            key={activeUpload.active.value}
            onClose={activeUpload.handleClose}
            title={data.title}
          />
        </ModalSession>
      ) : null}
      {activeLogin ? (
        <ModalSession request={activeLogin}>
          <LoginModal
            action={activeLogin.value}
            onAuthenticated={handleLoginAuthenticated}
            onClose={closeLogin}
          />
        </ModalSession>
      ) : null}
    </>
  );
};

export { SubjectAllPhotosPage };
