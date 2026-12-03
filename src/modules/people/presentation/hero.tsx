import { SafeImage } from "@/shared/components/common/safe-image";
import { scrollToSection } from "@/shared/components/layout";
import { useLineClampDisclosure } from "@/shared/hooks/use-line-clamp-disclosure";

import type { PeopleBioPart, PeopleIdentity, PeopleProfile } from "../domain";
import {
  getPeopleLedgerEntries,
  selectAmbientCovers,
} from "../section-identity";

const BIO_PREVIEW_LINE_COUNT = 4;

const IconMail = () => (
  <svg
    aria-hidden="true"
    fill="none"
    height="16"
    stroke="currentColor"
    stroke-linecap="round"
    stroke-linejoin="round"
    stroke-width="1.75"
    viewBox="0 0 24 24"
    width="16"
  >
    <rect height="14" rx="2" width="18" x="3" y="5" />
    <path d="m3 7 9 6 9-6" />
  </svg>
);

const IconSettings = () => (
  <svg
    aria-hidden="true"
    fill="none"
    height="16"
    stroke="currentColor"
    stroke-linecap="round"
    stroke-linejoin="round"
    stroke-width="1.75"
    viewBox="0 0 24 24"
    width="16"
  >
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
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

const PeopleHeroActions = ({ identity }: { identity: PeopleIdentity }) => {
  if (identity.perspective === "self") {
    return (
      <div class="atv-people-actions">
        <a
          aria-label="账号设置"
          class="atv-people-icon-btn"
          href={identity.settingsHref ?? "https://www.douban.com/settings/"}
          title="账号设置"
        >
          <IconSettings />
        </a>
      </div>
    );
  }

  let statusBadge: preact.JSX.Element | null = null;
  if (identity.isBlocked) {
    statusBadge = (
      <span class="atv-people-status-badge is-blocked">已拉黑</span>
    );
  } else if (identity.isFollowing) {
    statusBadge = <span class="atv-people-status-badge">已关注</span>;
  }

  if (!statusBadge && !identity.doumailHref) {
    return null;
  }

  return (
    <div class="atv-people-actions">
      {statusBadge}
      {identity.doumailHref ? (
        <a
          aria-label="发豆邮"
          class="atv-people-icon-btn"
          href={identity.doumailHref}
          rel="noopener noreferrer"
          target="_blank"
          title="发豆邮"
        >
          <IconMail />
        </a>
      ) : null}
    </div>
  );
};

type PeopleHeroProps = {
  doc: Document;
  profile: PeopleProfile;
};

const PeopleHero = ({ doc, profile }: PeopleHeroProps) => {
  const { identity } = profile;
  const ambientCovers = selectAmbientCovers(profile);
  const ledgerEntries = getPeopleLedgerEntries(profile);
  const { canExpand, isExpanded, measurementRef, setIsExpanded } =
    useLineClampDisclosure(identity.bioText, BIO_PREVIEW_LINE_COUNT);
  const avatarInitial = [...identity.name.trim()][0] ?? "豆";

  const metaItems: { key: string; label: string; href?: string | null }[] = [];
  if (identity.location) {
    metaItems.push({
      href: identity.locationHref,
      key: "location",
      label: `常居 ${identity.location}`,
    });
  } else if (identity.id) {
    metaItems.push({ key: "id", label: `ID ${identity.id}` });
  }
  if (identity.joinDate) {
    metaItems.push({ key: "join", label: `${identity.joinDate} 加入` });
  }
  if (identity.ipLocation) {
    metaItems.push({ key: "ip", label: `IP 属地 ${identity.ipLocation}` });
  }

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

            {identity.signature ? (
              <div class="atv-people-signature-row">
                <p class="atv-people-signature">{identity.signature}</p>
              </div>
            ) : null}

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

            {identity.bioParagraphs.length > 0 ? (
              <div class="atv-people-bio-wrap">
                <div
                  class={`atv-people-bio-text${
                    canExpand && !isExpanded ? " is-clamped" : " is-expanded"
                  }`}
                >
                  {identity.bioParagraphs.map((line, index) => (
                    <p key={index}>{renderBioLine(line, true)}</p>
                  ))}
                </div>
                <div
                  aria-hidden="true"
                  class="atv-people-bio-text atv-people-bio-measurement"
                  ref={measurementRef}
                >
                  {identity.bioParagraphs.map((line, index) => (
                    <p key={index}>{renderBioLine(line, false)}</p>
                  ))}
                </div>
                {canExpand ? (
                  <button
                    aria-expanded={isExpanded}
                    class="atv-people-bio-toggle"
                    onClick={() => setIsExpanded((expanded) => !expanded)}
                    type="button"
                  >
                    {isExpanded ? "收起" : "展开全部"}
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>

          <PeopleHeroActions identity={identity} />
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
    </section>
  );
};

export { PeopleHero };
