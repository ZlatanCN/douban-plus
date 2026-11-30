import type { MovieHomeData } from "@/modules/movie-home/domain";
import { Section } from "@/shared/components/layout/section";

type RankingProps = {
  ranking: NonNullable<MovieHomeData["ranking"]>;
};

const Ranking = ({ ranking }: RankingProps) => {
  if (ranking.items.length === 0) {
    return null;
  }

  return (
    <Section
      id="atv-movie-home-ranking"
      moreLink={{
        href: ranking.more.href,
        text: "更多榜单 →",
      }}
      title="一周口碑榜"
    >
      <ol
        class="atv-movie-home-ranking"
        style={{ "--atv-ranking-rows": Math.ceil(ranking.items.length / 2) }}
      >
        {ranking.items.map((item) => (
          <li key={item.href}>
            <a class="atv-movie-home-ranking-entry" href={item.href}>
              <span class="atv-movie-home-ranking-position">{item.rank}</span>
              <span class="atv-movie-home-ranking-title">{item.title}</span>
            </a>
          </li>
        ))}
      </ol>
    </Section>
  );
};

export { Ranking };
