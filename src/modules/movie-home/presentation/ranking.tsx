import type { MovieHomeData, MovieHomeRank } from "@/modules/movie-home/domain";
import { IconArrow } from "@/shared/components/common/icons";
import { SectionMore } from "@/shared/components/layout/section";

const rankNumber = (item: MovieHomeRank) => (
  <span
    class="atv-movie-home-rank-number"
    data-single={item.rank.length === 1 || undefined}
  >
    {item.rank}
  </span>
);

const Ranking = ({
  ranking,
}: {
  ranking: NonNullable<MovieHomeData["ranking"]>;
}) => {
  const { items, more } = ranking;
  if (!items.length) {
    return null;
  }
  const ledger = items.slice(3);
  return (
    <section
      class="atv-movie-home-section"
      id="atv-movie-home-ranking"
      tabIndex={-1}
      aria-labelledby="atv-movie-home-ranking-heading"
    >
      <div class="atv-movie-home-section-heading">
        <h2 id="atv-movie-home-ranking-heading">一周口碑榜</h2>
        <SectionMore href={more.href} text="更多榜单 →" />
      </div>
      <div class="atv-movie-home-ranking">
        <ol class="atv-movie-home-chart-podium">
          {items.slice(0, 3).map((item) => (
            <li key={item.href}>
              <a class="atv-movie-home-podium-item" href={item.href}>
                {rankNumber(item)}
                <span class="atv-movie-home-podium-title-row">
                  <span class="atv-movie-home-podium-title">{item.title}</span>
                  <IconArrow class="atv-movie-home-podium-arrow" />
                </span>
              </a>
            </li>
          ))}
        </ol>
        {ledger.length > 0 && (
          <ol
            class="atv-movie-home-chart-ledger"
            start={4}
            style={{ "--atv-ranking-rows": Math.ceil(ledger.length / 2) }}
          >
            {ledger.map((item) => (
              <li class="atv-movie-home-ledger-row" key={item.href}>
                <a class="atv-movie-home-ledger-entry" href={item.href}>
                  {rankNumber(item)}
                  <span class="atv-movie-home-ledger-title">{item.title}</span>
                  <IconArrow class="atv-movie-home-ledger-arrow" />
                </a>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
};
export { Ranking };
