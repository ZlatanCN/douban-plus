import { useRef } from "preact/hooks";

import { chineseLabel } from "@/domains/subject-credits";
import type { SubjectCelebrityGroup } from "@/domains/subject-credits";
import { useSectionReveal } from "@/shared/hooks/use-section-reveal";

import { CreditCard } from "./credit-card";

const creditGroupId = (index: number): string =>
  `atv-credit-group-${index + 1}`;

type CreditGroupProps = {
  group: SubjectCelebrityGroup;
  id: string;
};

const CreditGroup = ({ group, id }: CreditGroupProps) => {
  const ref = useRef<HTMLElement | null>(null);

  useSectionReveal(ref);
  const heading = chineseLabel(group.title);

  return (
    <section
      class="atv-credit-group atv-section-reveal"
      id={id}
      ref={ref}
      tabIndex={-1}
    >
      <div class="atv-credit-group-heading">
        <h2>{heading}</h2>
        <p>{group.credits.length} 位</p>
      </div>
      <div class="atv-credit-grid">
        {group.credits.map((credit, index) => (
          <CreditCard
            credit={credit}
            key={`${credit.href ?? credit.name}-${index}`}
          />
        ))}
      </div>
    </section>
  );
};

export { creditGroupId, CreditGroup };
