import { useEffect, useRef } from "preact/hooks";

import { IconClose } from "@/shared/components/common/icons";
import { BusyButtonContent } from "@/shared/components/common/loading-spinner";
import { SafeImage } from "@/shared/components/common/safe-image";
import { scrollToSection } from "@/shared/components/layout";
import { ModalSession } from "@/shared/components/modal";
import { useLineClampDisclosure } from "@/shared/hooks/use-line-clamp-disclosure";

import type { PeopleBioPart, PeopleIdentity, PeopleProfile } from "../domain";
import {
  getPeopleLedgerEntries,
  selectAmbientCovers,
} from "../section-identity";
import { PeopleHeroActions } from "./hero-actions";
import { PeopleBlacklistModal } from "./hero-blacklist-modal";
import { usePeopleHeroState } from "./use-people-hero-state";
import type { BioState } from "./use-people-hero-state";

const BIO_PREVIEW_LINE_COUNT = 4;

const IconEdit = () => (
  <svg
    aria-hidden="true"
    fill="none"
    height="14"
    stroke="currentColor"
    stroke-linecap="round"
    stroke-linejoin="round"
    stroke-width="1.75"
    viewBox="0 0 24 24"
    width="14"
  >
    <path d="M12 20h9" />
    <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
  </svg>
);

const renderBioLine = (parts: PeopleBioPart[], interactive: boolean) =>
  parts.map((part, index) => {
    if (part.type === "link" && interactive) {
      return (
        <a
          href={part.href}
          key={`${index}-${part.href}`}
          rel="noopener noreferrer"
          target="_blank"
        >
          {part.text}
        </a>
      );
    }
    return <span key={`${index}-${part.text}`}>{part.text}</span>;
  });

const buildMetaItems = (
  identity: PeopleIdentity
): { key: string; label: string; href?: string | null }[] => {
  const items: { key: string; label: string; href?: string | null }[] = [];
  if (identity.location) {
    items.push({
      href: identity.locationHref,
      key: "location",
      label: `常居 ${identity.location}`,
    });
  } else if (identity.id) {
    items.push({ key: "id", label: `ID ${identity.id}` });
  }
  if (identity.joinDate) {
    items.push({ key: "join", label: `${identity.joinDate} 加入` });
  }
  if (identity.ipLocation) {
    items.push({ key: "ip", label: `IP 属地 ${identity.ipLocation}` });
  }
  return items;
};

type InlineEditorFormProps = {
  ariaLabel: string;
  className?: string;
  draft: string;
  maxLength?: number;
  multiline?: boolean;
  onCancel: () => void;
  onDraftChange: (value: string) => void;
  onSave: () => void;
  placeholder: string;
  saving: boolean;
};

const InlineEditorForm = ({
  ariaLabel,
  className = "",
  draft,
  maxLength,
  multiline,
  onCancel,
  onDraftChange,
  onSave,
  placeholder,
  saving,
}: InlineEditorFormProps) => {
  const fieldRef = useRef<HTMLInputElement & HTMLTextAreaElement>(null);

  useEffect(() => {
    fieldRef.current?.focus();
  }, []);

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      event.preventDefault();
      onCancel();
    }
  };

  return (
    <form
      class={`atv-people-inline-editor${className ? ` ${className}` : ""}`}
      onSubmit={(event) => {
        event.preventDefault();
        onSave();
      }}
    >
      {multiline ? (
        <textarea
          aria-label={ariaLabel}
          onInput={(event) => onDraftChange(event.currentTarget.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          ref={fieldRef}
          rows={4}
          value={draft}
        />
      ) : (
        <input
          aria-label={ariaLabel}
          maxLength={maxLength}
          onInput={(event) => onDraftChange(event.currentTarget.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          ref={fieldRef}
          type="text"
          value={draft}
        />
      )}
      <div class="atv-people-inline-editor-actions">
        <button
          aria-busy={saving}
          class="atv-people-pill-btn is-primary is-compact atv-busy-btn"
          disabled={saving}
          onClick={onSave}
          type="button"
        >
          <BusyButtonContent busy={saving} busyLabel="正在保存">
            保存
          </BusyButtonContent>
        </button>
        <button
          class="atv-people-pill-btn is-ghost"
          disabled={saving}
          onClick={onCancel}
          type="button"
        >
          取消
        </button>
      </div>
    </form>
  );
};

const useRestoreFocusOnCancel = (isEditing: boolean, onCancel: () => void) => {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const restoreRef = useRef(false);

  useEffect(() => {
    if (!isEditing && restoreRef.current) {
      restoreRef.current = false;
      triggerRef.current?.focus();
    }
  }, [isEditing]);

  return {
    cancelAndRestoreFocus: () => {
      restoreRef.current = true;
      onCancel();
    },
    triggerRef,
  };
};

type HeroSignatureSectionProps = {
  isEditing: boolean;
  isSelf: boolean;
  onCancel: () => void;
  onDraftChange: (value: string) => void;
  onSave: () => void;
  onStartEdit: () => void;
  saving: boolean;
  signature: string | null;
  signatureDraft: string;
};

const HeroSignatureSection = ({
  isEditing,
  isSelf,
  onCancel,
  onDraftChange,
  onSave,
  onStartEdit,
  saving,
  signature,
  signatureDraft,
}: HeroSignatureSectionProps) => {
  const { cancelAndRestoreFocus, triggerRef } = useRestoreFocusOnCancel(
    isEditing,
    onCancel
  );

  if (isEditing) {
    return (
      <InlineEditorForm
        ariaLabel="签名档"
        draft={signatureDraft}
        maxLength={30}
        onCancel={cancelAndRestoreFocus}
        onDraftChange={onDraftChange}
        onSave={onSave}
        placeholder="输入签名档…"
        saving={saving}
      />
    );
  }

  if (!signature && !isSelf) {
    return null;
  }

  return (
    <div class="atv-people-signature-row">
      <p class={`atv-people-signature${signature ? "" : " is-empty"}`}>
        {signature || "添加签名档…"}
      </p>
      {isSelf ? (
        <button
          aria-label="编辑签名档"
          class="atv-people-inline-edit-trigger"
          disabled={saving}
          onClick={onStartEdit}
          ref={triggerRef}
          title="编辑签名档"
          type="button"
        >
          <IconEdit />
        </button>
      ) : null}
    </div>
  );
};

type HeroBioSectionProps = {
  bioDraft: string;
  bioState: BioState;
  isEditing: boolean;
  isSelf: boolean;
  onCancel: () => void;
  onDraftChange: (value: string) => void;
  onSave: () => void;
  onStartEdit: () => void;
  saving: boolean;
};

const HeroBioSection = ({
  bioDraft,
  bioState,
  isEditing,
  isSelf,
  onCancel,
  onDraftChange,
  onSave,
  onStartEdit,
  saving,
}: HeroBioSectionProps) => {
  const { cancelAndRestoreFocus, triggerRef } = useRestoreFocusOnCancel(
    isEditing,
    onCancel
  );
  const { canExpand, isExpanded, measurementRef, setIsExpanded } =
    useLineClampDisclosure(bioState.bioText, BIO_PREVIEW_LINE_COUNT);

  if (isEditing) {
    return (
      <InlineEditorForm
        ariaLabel="个人简介"
        className="is-bio"
        draft={bioDraft}
        multiline
        onCancel={cancelAndRestoreFocus}
        onDraftChange={onDraftChange}
        onSave={onSave}
        placeholder="写点关于自己的介绍…"
        saving={saving}
      />
    );
  }

  const hasBio = bioState.bioParagraphs.length > 0;
  if (!hasBio && !isSelf) {
    return null;
  }

  const showExpand = canExpand && hasBio;

  return (
    <div class="atv-people-bio-wrap">
      {hasBio ? (
        <>
          <div
            class={`atv-people-bio-text${
              showExpand && !isExpanded ? " is-clamped" : " is-expanded"
            }`}
          >
            {bioState.bioParagraphs.map((line, index) => (
              <p key={index}>{renderBioLine(line, true)}</p>
            ))}
          </div>
          <div
            aria-hidden="true"
            class="atv-people-bio-text atv-people-bio-measurement"
            ref={measurementRef}
          >
            {bioState.bioParagraphs.map((line, index) => (
              <p key={index}>{renderBioLine(line, false)}</p>
            ))}
          </div>
        </>
      ) : (
        <p class="atv-people-bio-empty">暂无个人简介</p>
      )}
      {showExpand || isSelf ? (
        <div class="atv-people-bio-controls">
          {showExpand ? (
            <button
              aria-expanded={isExpanded}
              class="atv-people-bio-toggle"
              onClick={() => setIsExpanded((expanded) => !expanded)}
              type="button"
            >
              {isExpanded ? "收起" : "展开全部"}
            </button>
          ) : null}
          {isSelf ? (
            <button
              class="atv-people-bio-edit-btn"
              disabled={saving}
              onClick={onStartEdit}
              ref={triggerRef}
              type="button"
            >
              编辑简介
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
};

type PeopleHeroProps = {
  authRevision?: number;
  doc: Document;
  onRequireLogin?: (action: string) => void;
  onWriteNote?: (trigger: HTMLElement) => void;
  onUploadPhotos?: (trigger: HTMLElement) => void;
  onCreateDoulist?: (trigger: HTMLElement) => void;
  onOpenSettings?: (trigger: HTMLElement) => void;
  profile: PeopleProfile;
};

const PeopleHero = ({
  authRevision = 0,
  doc,
  onRequireLogin,
  onWriteNote,
  onUploadPhotos,
  onCreateDoulist,
  onOpenSettings,
  profile,
}: PeopleHeroProps) => {
  const { identity } = profile;
  const isSelf = identity.perspective === "self";
  const ambientCovers = selectAmbientCovers(profile);
  const ledgerEntries = getPeopleLedgerEntries(profile);
  const metaItems = buildMetaItems(identity);
  const avatarInitial = [...identity.name.trim()][0] ?? "豆";
  const state = usePeopleHeroState(identity, onRequireLogin, authRevision);

  return (
    <section class="atv-people-hero">
      <div
        aria-hidden="true"
        class={
          ambientCovers.length > 0
            ? "atv-people-hero-ambient"
            : "atv-people-hero-ambient is-empty"
        }
      >
        {ambientCovers.length > 0 ? (
          <div class="atv-people-hero-ambient-grid">
            {ambientCovers.map((cover) => (
              <SafeImage
                alt=""
                className="atv-people-hero-ambient-img"
                fallback={null}
                key={cover}
                loading="eager"
                src={cover}
              />
            ))}
          </div>
        ) : null}
      </div>

      <div class="atv-people-hero-inner">
        <div class="atv-people-hero-top">
          <SafeImage
            alt={`${identity.name}的头像`}
            className="atv-people-avatar"
            fallback={
              <div aria-hidden="true" class="atv-people-avatar-fallback">
                {avatarInitial}
              </div>
            }
            loading="eager"
            src={identity.avatar}
          />

          <div class="atv-people-identity">
            <div class="atv-people-name-row">
              <h1 class="atv-people-name">{identity.name}</h1>
              {identity.slug ? (
                <span class="atv-people-slug-tag">@{identity.slug}</span>
              ) : null}
            </div>

            <HeroSignatureSection
              isEditing={state.editingField === "signature"}
              isSelf={isSelf}
              onCancel={state.handleCancelEdit}
              onDraftChange={state.handleSignatureDraftChange}
              onSave={state.handleSaveSignature}
              onStartEdit={state.handleStartEditSignature}
              saving={state.savingEdit}
              signature={state.signature}
              signatureDraft={state.signatureDraft}
            />

            {metaItems.length > 0 ? (
              <div class="atv-people-meta-row">
                {metaItems.map((item) => (
                  <span class="atv-people-meta-item" key={item.key}>
                    {item.href ? (
                      <a
                        href={item.href}
                        rel="noopener noreferrer"
                        target="_blank"
                      >
                        {item.label}
                      </a>
                    ) : (
                      item.label
                    )}
                  </span>
                ))}
              </div>
            ) : null}

            <HeroBioSection
              bioDraft={state.bioDraft}
              bioState={state.bioState}
              isEditing={state.editingField === "bio"}
              isSelf={isSelf}
              onCancel={state.handleCancelEdit}
              onDraftChange={state.handleBioDraftChange}
              onSave={state.handleSaveBio}
              onStartEdit={state.handleStartEditBio}
              saving={state.savingEdit}
            />
          </div>

          <PeopleHeroActions
            doc={doc}
            followGroups={state.followGroups}
            identity={identity}
            isBlocked={state.isBlocked}
            isFollowing={state.isFollowing}
            loadingGroups={state.loadingGroups}
            onOpenBlacklistModal={state.handleOpenBlacklistModal}
            onWriteNote={(trigger) => onWriteNote?.(trigger)}
            onUploadPhotos={(trigger) => onUploadPhotos?.(trigger)}
            onCreateDoulist={(trigger) => onCreateDoulist?.(trigger)}
            onOpenSettings={(trigger) => onOpenSettings?.(trigger)}
            onToggleFollow={state.handleToggleFollow}
            onToggleGroup={state.handleToggleGroup}
            pendingBlacklist={state.pendingBlacklist}
            pendingFollow={state.pendingFollow}
            pendingGroupIds={state.pendingGroupIds}
          />
        </div>

        {ledgerEntries.length > 0 ? (
          <div class="atv-people-ledger">
            {ledgerEntries.map((entry) => {
              const content = (
                <>
                  <span class="atv-people-ledger-num">
                    {entry.formattedCount}
                  </span>
                  <span class="atv-people-ledger-label">{entry.label}</span>
                </>
              );
              if (entry.targetSectionId) {
                const sectionId = entry.targetSectionId;
                return (
                  <button
                    class="atv-people-ledger-cell"
                    key={entry.key}
                    onClick={() => scrollToSection(doc, sectionId)}
                    type="button"
                  >
                    {content}
                  </button>
                );
              }
              if (entry.href) {
                return (
                  <a
                    class="atv-people-ledger-cell"
                    href={entry.href}
                    key={entry.key}
                    rel="noopener noreferrer"
                    target="_blank"
                  >
                    {content}
                  </a>
                );
              }
              return (
                <div class="atv-people-ledger-cell is-static" key={entry.key}>
                  {content}
                </div>
              );
            })}
          </div>
        ) : null}
      </div>

      {state.blacklistModal.active ? (
        <ModalSession request={state.blacklistModal.active}>
          <PeopleBlacklistModal
            isBlocked={!state.blacklistModal.active.value.nextBlocked}
            name={identity.name}
            onClose={state.handleCloseBlacklistModal}
            onConfirm={state.handleConfirmBlacklist}
          />
        </ModalSession>
      ) : null}

      {state.toast ? (
        <div
          aria-live={state.toast.tone === "alert" ? "assertive" : "polite"}
          class={`atv-people-toast${state.toast.tone === "alert" ? " is-error" : ""}`}
          role={state.toast.tone}
        >
          <span class="atv-people-toast-msg">{state.toast.message}</span>
          <button
            aria-label="关闭提示"
            class="atv-people-toast-close"
            onClick={state.handleDismissToast}
            type="button"
          >
            <IconClose size={14} />
          </button>
        </div>
      ) : null}
    </section>
  );
};

export { PeopleHero };
