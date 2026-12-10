import type { JSX } from "preact";

import {
  LogoDouban,
  LogoImdb,
  LogoLetterboxd,
  LogoMetacritic,
  LogoRT,
  LogoSerializd,
} from "@/shared/components/common/icons";

const LOGO_MAP = {
  douban: <LogoDouban />,
  imdb: <LogoImdb />,
  letterboxd: <LogoLetterboxd />,
  metacritic: <LogoMetacritic />,
  rt: <LogoRT />,
  serializd: <LogoSerializd />,
} satisfies Record<string, JSX.Element>;

type RatingLogoProps = {
  name: keyof typeof LOGO_MAP;
};

const RatingLogo = ({ name }: RatingLogoProps) => (
  <div class="atv-rating-panel-logo">{LOGO_MAP[name]}</div>
);

export { RatingLogo };
