import { useLayoutEffect, useMemo, useState } from "preact/hooks";

import type { PersonageProfile } from "@/modules/personage/domain";
import { extractPersonageProfile } from "@/modules/personage/extract/profile";
import { PersonagePage } from "@/modules/personage/presentation/page";
import { getPersonageSections } from "@/modules/personage/section-identity";

type PersonageProfileAdoptionProps = {
  doc: Document;
  profile: PersonageProfile;
};

const biographyExpansionRetryDelay = 50;
const biographyExpansionMaxAttempts = 40;

const isBiographyExpansionPending = (doc: Document): boolean =>
  [
    ...doc.querySelectorAll<HTMLAnchorElement>(".subject-intro .fold-switch"),
  ].some((element) => element.textContent?.includes("展开"));

const PersonageProfileAdoption = ({
  doc,
  profile: initialProfile,
}: PersonageProfileAdoptionProps) => {
  const [profile, setProfile] = useState(initialProfile);
  const biographyKey = profile.biography?.join("\n") ?? "";
  const sections = useMemo(() => getPersonageSections(profile), [profile]);
  // Douban registers the delegated fold handler asynchronously. Keep retries
  // short and bounded so an early click cannot leave the Hero empty forever.
  useLayoutEffect(() => {
    const view = doc.defaultView;
    if (!view) {
      return;
    }

    let retryTimer: number | undefined;
    let attempts = 0;
    const refreshProfile = () => {
      const nextProfile = extractPersonageProfile(doc);
      if (nextProfile) {
        setProfile(nextProfile);
      }
    };
    const tryExpand = () => {
      const foldSwitch = [
        ...doc.querySelectorAll<HTMLAnchorElement>(
          ".subject-intro .fold-switch"
        ),
      ].find((element) => element.textContent?.includes("展开"));

      if (!foldSwitch) {
        return;
      }

      foldSwitch.click();

      if (!isBiographyExpansionPending(doc)) {
        refreshProfile();
        return;
      }

      attempts += 1;
      if (attempts < biographyExpansionMaxAttempts) {
        retryTimer = view.setTimeout(tryExpand, biographyExpansionRetryDelay);
      }
    };
    const frame = view.requestAnimationFrame(tryExpand);

    return () => {
      view.cancelAnimationFrame(frame);
      clearTimeout(retryTimer);
    };
  }, [biographyKey, doc]);

  // Re-extract when Douban fills, updates or removes native content.
  useLayoutEffect(() => {
    const view = doc.defaultView;
    if (!view) {
      return;
    }

    let timer: number | undefined;

    const refreshProfile = () => {
      const nextProfile = extractPersonageProfile(doc);
      if (nextProfile) {
        setProfile(nextProfile);
      }
    };

    const atvRoot = doc.querySelector("#atv-douban-root");
    const nativeContainer = doc.querySelector("#content");
    const observeTarget =
      nativeContainer && (!atvRoot || !nativeContainer.contains(atvRoot))
        ? nativeContainer
        : doc.body;

    const observer = new MutationObserver((mutations) => {
      const hasNativeMutation =
        observeTarget === nativeContainer ||
        mutations.some(({ target }) => {
          if (atvRoot?.contains(target)) {
            return false;
          }
          const element =
            target instanceof Element ? target : target.parentElement;
          return !element?.closest("#atv-douban-root");
        });
      if (hasNativeMutation) {
        view.clearTimeout(timer);
        timer = view.setTimeout(refreshProfile, 200);
      }
    });

    observer.observe(observeTarget, {
      attributeFilter: ["aria-label", "class", "href", "src", "style", "title"],
      characterData: true,
      childList: true,
      subtree: true,
    });

    return () => {
      observer.disconnect();
      view.clearTimeout(timer);
    };
  }, [doc]);

  return <PersonagePage doc={doc} profile={profile} sections={sections} />;
};

export { PersonageProfileAdoption };
