import { useMemo } from "preact/hooks";

import { chineseLabel } from "@/domains/subject-credits";
import type { SubjectCelebritiesPageData } from "@/domains/subject-credits";
import { StickyNav } from "@/shared/components/layout";

import { creditGroupId, CreditGroup } from "./credit-group";

type SubjectCelebritiesPageProps = {
  data: SubjectCelebritiesPageData;
  doc: Document;
};

const SubjectCelebritiesPage = ({ data, doc }: SubjectCelebritiesPageProps) => {
  const sections = useMemo(
    () =>
      data.groups.map((group, index) => ({
        id: creditGroupId(index),
        label: chineseLabel(group.title),
      })),
    [data.groups]
  );
  const totalCredits = data.groups.reduce(
    (total, group) => total + group.credits.length,
    0
  );

  return (
    <>
      <StickyNav
        className="atv-celebrities-nav"
        doc={doc}
        sections={sections}
        title={data.title}
      />
      <main class="atv-celebrities">
        <header class="atv-celebrities-hero">
          <div class="atv-celebrities-toolbar">
            <a class="atv-credit-back" href={data.subjectHref}>
              <span aria-hidden="true">←</span> 返回作品
            </a>
          </div>
          <p class="atv-celebrities-kicker">全部演职员</p>
          <h1>{data.title}</h1>
          <p class="atv-celebrities-count">{totalCredits} 位演职员</p>
        </header>
        <div class="atv-credit-groups">
          {data.groups.map((group, index) => (
            <CreditGroup
              group={group}
              id={creditGroupId(index)}
              key={creditGroupId(index)}
            />
          ))}
        </div>
      </main>
    </>
  );
};

export { SubjectCelebritiesPage };
