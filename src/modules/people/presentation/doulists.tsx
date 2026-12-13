import { Section } from "@/shared/components/layout/section";

import type { PeopleDoulistsSection } from "../domain";
import { IconPlus } from "./hero-actions";

const formatDoulistHeadingMeta = (doulists: PeopleDoulistsSection): string => {
  if (doulists.createdCount !== null && doulists.followedCount !== null) {
    return `创建 ${doulists.createdCount} · 关注 ${doulists.followedCount}`;
  }
  if (doulists.createdCount !== null) {
    return String(doulists.createdCount);
  }
  if (doulists.followedCount !== null) {
    return `关注 ${doulists.followedCount}`;
  }
  return String(doulists.items.length);
};

type DoulistsSectionProps = {
  onCreate: ((trigger: HTMLElement) => void) | null;
  doulists: PeopleDoulistsSection;
};

const DoulistsSection = ({ onCreate, doulists }: DoulistsSectionProps) => {
  const moreHref = doulists.createdHref ?? doulists.followedHref;

  return (
    <Section
      actions={
        onCreate ? (
          <button
            aria-haspopup="dialog"
            aria-label="创建豆列"
            class="atv-people-icon-btn"
            onClick={(event) => onCreate(event.currentTarget)}
            type="button"
            title="创建豆列"
          >
            <IconPlus />
          </button>
        ) : undefined
      }
      headingMeta={formatDoulistHeadingMeta(doulists)}
      id="atv-people-doulist"
      {...(moreHref ? { moreLink: { href: moreHref, text: "全部" } } : {})}
      title="豆列"
    >
      <div class="atv-people-shelf-unit">
        <div class="atv-people-folio-stage">
          {doulists.items.map((item) => (
            <a
              class="atv-people-folio-binder"
              href={item.href}
              key={item.href}
              rel="noopener noreferrer"
              target="_blank"
            >
              {item.count === null ? null : (
                <span class="atv-people-folio-tab">
                  {`${item.count}${item.countUnit ? ` ${item.countUnit}` : " 项"}`}
                </span>
              )}
              <div>
                <h3 class="atv-people-folio-title">{item.title}</h3>
                {item.preview.length > 0 ? (
                  <ul class="atv-people-folio-notes">
                    {item.preview.map((line, index) => (
                      <li key={`${index}-${line}`}>{line}</li>
                    ))}
                  </ul>
                ) : null}
              </div>
              <div class="atv-people-folio-colophon">
                <span>豆列</span>
                {item.updatedAt ? <span>{item.updatedAt}</span> : null}
              </div>
            </a>
          ))}
        </div>
        <div aria-hidden="true" class="atv-people-shelf-ledge" />
      </div>
    </Section>
  );
};

export { DoulistsSection };
