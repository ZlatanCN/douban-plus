import type { ComponentChildren } from "preact";
import { useRef } from "preact/hooks";

import { useSectionReveal } from "@/shared/hooks/use-section-reveal";

type SectionProps = {
  actions?: ComponentChildren;
  children: ComponentChildren;
  headingMeta?: ComponentChildren;
  id: string;
  moreLink?: { href: string; text: string };
  title: string;
};

const Section = ({
  actions,
  children,
  headingMeta,
  id,
  moreLink,
  title,
}: SectionProps) => {
  const ref = useRef<HTMLElement | null>(null);
  useSectionReveal(ref);
  const hasHeadingMeta =
    headingMeta !== undefined && headingMeta !== null && headingMeta !== false;
  const hasHeaderActions = Boolean(actions || moreLink);
  const hasHeaderRow = Boolean(hasHeaderActions || hasHeadingMeta);

  return (
    <section
      class="atv-section atv-section-reveal"
      id={id}
      ref={ref}
      tabIndex={-1}
    >
      {hasHeaderRow ? (
        <div class="atv-section-h-row">
          <div class="atv-section-h-left">
            <h2 class="atv-section-h">{title}</h2>
            {hasHeadingMeta ? (
              <span class="atv-section-h-meta">{headingMeta}</span>
            ) : null}
          </div>
          {hasHeaderActions ? (
            <div class="atv-section-h-actions">
              {actions}
              {moreLink ? (
                <a
                  class="atv-section-more"
                  href={moreLink.href}
                  rel="noopener"
                  target="_blank"
                >
                  {moreLink.text}
                </a>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : (
        <h2 class="atv-section-h">{title}</h2>
      )}
      {children}
    </section>
  );
};

export { Section };
