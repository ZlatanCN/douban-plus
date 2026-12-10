import type { ComponentChildren } from "preact";
import { useEffect, useState } from "preact/hooks";

import { InfoPopover } from "@/shared/components/common/info-popover";
import { SafeImage } from "@/shared/components/common/safe-image";
import { useLineClampDisclosure } from "@/shared/hooks/use-line-clamp-disclosure";

import type { PersonageFact, PersonageProfile } from "../domain";

const splitPersonageName = (name: string) => {
  const originalNameStart = name.search(/\p{Script=Latin}/u);
  if (originalNameStart <= 0) {
    return { originalName: null, primaryName: name };
  }

  return {
    originalName: name.slice(originalNameStart).trim(),
    primaryName: name.slice(0, originalNameStart).trim(),
  };
};

const biographyPreviewLineCount = 3;

const computeStatsKicker = (profile: PersonageProfile): string | null => {
  const totalWorks =
    profile.recentWorks?.totalCount ??
    profile.representativeWorks?.totalCount ??
    0;
  const totalAwards =
    profile.awards?.totalCount ?? profile.awards?.awards.length ?? 0;

  if (totalWorks === 0 && totalAwards === 0) {
    return null;
  }

  const parts: string[] = [];
  if (totalWorks > 0) {
    parts.push(`${totalWorks} 部作品`);
  }
  if (totalAwards > 0) {
    parts.push(`${totalAwards} 项荣誉`);
  }

  return parts.join(" · ");
};

type PersonageHeroProps = {
  actions?: ComponentChildren;
  profile: PersonageProfile;
  onOpenPortrait: (src: string, alt: string) => void;
};

type PersonageHeroPortraitProps = {
  portrait: string;
  primaryName: string;
  onOpenPortrait: (src: string, alt: string) => void;
};

const PersonageHeroPortrait = ({
  portrait,
  primaryName,
  onOpenPortrait,
}: PersonageHeroPortraitProps) => {
  const handleClick = () => {
    onOpenPortrait(portrait, `${primaryName}的头像`);
  };

  return (
    <button
      aria-label={`查看${primaryName}的头像`}
      class="atv-personage-portrait-trigger atv-image-preview-trigger"
      onClick={handleClick}
      type="button"
    >
      <SafeImage
        alt=""
        className="atv-personage-portrait"
        fallback={
          <div aria-hidden="true" class="atv-personage-portrait is-empty" />
        }
        loading="eager"
        src={portrait}
      />
    </button>
  );
};

const PersonageBiography = ({ biography }: { biography: string[] }) => {
  const { canExpand, measurementRef } = useLineClampDisclosure(
    biography.join("\n"),
    biographyPreviewLineCount
  );
  const paragraphs = () =>
    biography.map((paragraph, index) => (
      <p key={`${index}-${paragraph}`}>{paragraph}</p>
    ));

  return (
    <div class="atv-personage-biography">
      <div
        class={`atv-personage-biography-content${canExpand ? " is-clamped" : ""}`}
      >
        {paragraphs()}
      </div>
      <div
        aria-hidden="true"
        class="atv-personage-biography-content atv-personage-biography-measurement"
        ref={measurementRef}
      >
        {paragraphs()}
      </div>
      {canExpand ? (
        <InfoPopover
          title="简介"
          triggerLabel="展开完整简介"
          triggerText="展开"
        >
          <div class="atv-personage-biography-paragraphs">{paragraphs()}</div>
        </InfoPopover>
      ) : null}
    </div>
  );
};

const factLabel = ({ label }: PersonageFact) => label.replace(/[:：]\s*$/u, "");
const keyFacts = new Set(["出生日期", "出生地", "生卒日期", "逝世日期"]);

const PersonageFacts = ({ facts }: { facts: PersonageFact[] }) => (
  <dl class="atv-personage-facts">
    {facts.map((fact) => (
      <div key={fact.label}>
        <dt>{factLabel(fact)}</dt>
        <dd>{fact.value}</dd>
      </div>
    ))}
  </dl>
);

const PersonageHero = ({
  actions,
  profile,
  onOpenPortrait,
}: PersonageHeroProps) => {
  const { originalName, primaryName } = splitPersonageName(profile.name);

  const [isRevealed, setIsRevealed] = useState(false);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      setIsRevealed(true);
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  const statsKicker = computeStatsKicker(profile);
  const occupation = profile.facts.find((fact) => factLabel(fact) === "职业");
  const identityFacts = profile.facts.filter((fact) =>
    keyFacts.has(factLabel(fact))
  );
  const otherFacts = profile.facts.filter(
    (fact) => fact !== occupation && !keyFacts.has(factLabel(fact))
  );

  return (
    <section class={`atv-personage-hero${isRevealed ? " is-revealed" : ""}`}>
      <div class="atv-personage-hero-inner">
        {profile.portrait ? (
          <PersonageHeroPortrait
            portrait={profile.portrait}
            primaryName={primaryName}
            onOpenPortrait={onOpenPortrait}
          />
        ) : (
          <div aria-hidden="true" class="atv-personage-portrait is-empty" />
        )}

        <div class="atv-personage-identity">
          <h1>{primaryName}</h1>
          {originalName ? (
            <p class="atv-personage-original-name">{originalName}</p>
          ) : null}

          {occupation || statsKicker ? (
            <div class="atv-personage-metadata">
              {occupation ? <span>{occupation.value}</span> : null}
              {statsKicker ? (
                <span class="atv-personage-kicker">{statsKicker}</span>
              ) : null}
            </div>
          ) : null}
          {actions}
        </div>

        {identityFacts.length ||
        otherFacts.length ||
        profile.biography?.length ? (
          <div class="atv-personage-hero-detail">
            {profile.biography?.length ? (
              <div class="atv-personage-overview">
                <h2>简介</h2>
                <PersonageBiography biography={profile.biography} />
              </div>
            ) : null}
            {identityFacts.length || otherFacts.length ? (
              <div class="atv-personage-information">
                {identityFacts.length ? (
                  <PersonageFacts facts={identityFacts} />
                ) : null}
                {otherFacts.length ? (
                  <InfoPopover title="更多资料" triggerText="更多资料">
                    <PersonageFacts facts={otherFacts} />
                  </InfoPopover>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  );
};

export { PersonageHero, splitPersonageName };
