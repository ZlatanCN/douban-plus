import { useEffect, useRef } from "preact/hooks";

import type { MovieHomeData } from "@/modules/movie-home/domain";
import { IconArrow } from "@/shared/components/common/icons";
import { SafeImage } from "@/shared/components/common/safe-image";

const useParallax = () => {
  const ref = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    const hero = ref.current;
    if (!hero || !window.matchMedia) {
      return;
    }
    const media = window.matchMedia("(prefers-reduced-motion: no-preference)");
    let frame: number | undefined;
    const update = () => {
      frame = undefined;
      const rect = hero.getBoundingClientRect();
      const height = window.innerHeight;
      if (rect.bottom < 0 || rect.top > height) {
        return;
      }
      const shift = ((height - rect.top) / (height + rect.height) - 0.5) * 34;
      hero.style.setProperty("--shift", `${shift.toFixed(1)}px`);
    };
    const schedule = () => {
      if (frame === undefined) {
        frame = requestAnimationFrame(update);
      }
    };
    const stop = () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      if (frame !== undefined) {
        cancelAnimationFrame(frame);
      }
      frame = undefined;
      hero.style.removeProperty("--shift");
    };
    const sync = () => {
      if (!media.matches) {
        stop();
        return;
      }
      window.addEventListener("scroll", schedule, { passive: true });
      window.addEventListener("resize", schedule);
      schedule();
    };
    sync();
    media.addEventListener("change", sync);
    return () => {
      stop();
      media.removeEventListener("change", sync);
    };
  }, []);
  return ref;
};
const Recommendations = ({
  recommendations,
}: {
  recommendations: NonNullable<MovieHomeData["recommendations"]>;
}) => {
  const [lead, ...rest] = recommendations.items;
  const ref = useParallax();
  if (!lead) {
    return null;
  }
  return (
    <section
      class="atv-movie-home-panorama-band"
      id="atv-movie-home-recommendations"
      aria-labelledby="atv-movie-home-recommendations-heading"
      tabIndex={-1}
    >
      <div class="atv-movie-home-section atv-movie-home-section-heading">
        <h2 id="atv-movie-home-recommendations-heading">热门推荐</h2>
      </div>
      <div class="atv-movie-home-recommendations">
        <a class="atv-movie-home-panorama-hero" ref={ref} href={lead.href}>
          <SafeImage
            alt=""
            className="atv-movie-home-panorama-bg"
            src={lead.image}
            fallback={null}
          />
          <div class="atv-movie-home-section atv-movie-home-panorama-inner">
            <h3 class="atv-movie-home-panorama-title">{lead.title}</h3>
            <p class="atv-movie-home-panorama-summary">{lead.summary}</p>
            <span
              class="atv-movie-home-panorama-cta"
              data-label={
                lead.title.includes("年度") ? "进入年度专题" : "查看详情"
              }
            >
              <IconArrow />
            </span>
          </div>
        </a>
        {rest.length > 0 && (
          <div class="atv-movie-home-section atv-movie-home-panorama-secondary-row">
            {rest.map((item) => (
              <a
                href={item.href}
                class="atv-movie-home-panorama-secondary-link"
                key={item.href}
              >
                <span class="atv-movie-home-panorama-secondary-thumb">
                  <SafeImage alt="" src={item.image} />
                </span>
                <span>
                  <strong>{item.title}</strong>
                  <span>{item.summary}</span>
                </span>
                <IconArrow />
              </a>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
export { Recommendations };
