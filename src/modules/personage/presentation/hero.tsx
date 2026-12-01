import type { ComponentChildren } from "preact";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";

import { IconChevron } from "@/shared/components/common/icons";
import { SafeImage } from "@/shared/components/common/safe-image";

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

const useBiographyDisclosure = (biography: string[] | null) => {
  const measurementRef = useRef<HTMLDivElement>(null);
  const biographyKey = biography?.join("\n") ?? "";
  const previousBiographyKeyRef = useRef(biographyKey);
  const [canExpand, setCanExpand] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);

  useLayoutEffect(() => {
    if (previousBiographyKeyRef.current !== biographyKey) {
      previousBiographyKeyRef.current = biographyKey;
      setCanExpand(false);
      setIsExpanded(false);
    }
  }, [biographyKey]);

  useLayoutEffect(() => {
    const measurement = measurementRef.current;
    if (!measurement || !biographyKey) {
      setCanExpand(false);
      setIsExpanded(false);
      return;
    }

    const measureOverflow = () => {
      const lineHeight = Number(
        window.getComputedStyle(measurement).lineHeight.replace("px", "")
      );
      const fullHeight = measurement.scrollHeight;
      const hasHiddenContent =
        Number.isFinite(lineHeight) &&
        fullHeight > lineHeight * biographyPreviewLineCount + 1;

      setCanExpand(hasHiddenContent);
      if (!hasHiddenContent) {
        setIsExpanded(false);
      }
    };

    measureOverflow();
    const frame = window.requestAnimationFrame(measureOverflow);
    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(measureOverflow);
    observer?.observe(measurement);

    return () => {
      window.cancelAnimationFrame(frame);
      observer?.disconnect();
    };
  }, [biographyKey]);

  return { canExpand, isExpanded, measurementRef, setIsExpanded };
};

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

type PersonageBiographyProps = {
  biography: string[];
  canExpand: boolean;
  isExpanded: boolean;
  measurementRef: { current: HTMLDivElement | null };
  setIsExpanded: (value: boolean | ((prev: boolean) => boolean)) => void;
};

const PersonageBiography = ({
  biography,
  canExpand,
  isExpanded,
  measurementRef,
  setIsExpanded,
}: PersonageBiographyProps) => (
  <div class="atv-personage-biography">
    <div
      class={`atv-personage-biography-content ${
        canExpand && !isExpanded ? "is-clamped" : "is-expanded"
      }`}
    >
      {biography.map((paragraph, index) => (
        <p key={`${index}-${paragraph}`}>{paragraph}</p>
      ))}
    </div>
    <div
      aria-hidden="true"
      class="atv-personage-biography-content atv-personage-biography-measurement"
      ref={measurementRef}
    >
      {biography.map((paragraph, index) => (
        <p key={`${index}-${paragraph}`}>{paragraph}</p>
      ))}
    </div>
    {canExpand ? (
      <button
        aria-expanded={isExpanded}
        onClick={() => setIsExpanded((expanded) => !expanded)}
        type="button"
      >
        {isExpanded ? "收起" : "展开"}
      </button>
    ) : null}
  </div>
);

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
  const { canExpand, isExpanded, measurementRef, setIsExpanded } =
    useBiographyDisclosure(profile.biography);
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
                <PersonageBiography
                  biography={profile.biography}
                  canExpand={canExpand}
                  isExpanded={isExpanded}
                  measurementRef={measurementRef}
                  setIsExpanded={setIsExpanded}
                />
              </div>
            ) : null}
            {identityFacts.length || otherFacts.length ? (
              <div class="atv-personage-information">
                {identityFacts.length ? (
                  <PersonageFacts facts={identityFacts} />
                ) : null}
                {otherFacts.length ? (
                  <details class="atv-personage-more-facts">
                    <summary>
                      更多资料 <IconChevron width="14" height="14" />
                    </summary>
                    <PersonageFacts facts={otherFacts} />
                  </details>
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
