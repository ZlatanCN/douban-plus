import { useLayoutEffect, useRef, useState } from "preact/hooks";

import { InfoPopover } from "@/shared/components/common/info-popover";

type HeroSummaryProps = {
  text: string;
};

const HeroSummary = ({ text }: HeroSummaryProps) => {
  const teaserRef = useRef<HTMLParagraphElement>(null);
  const [hasOverflow, setHasOverflow] = useState(false);

  useLayoutEffect(() => {
    const teaser = teaserRef.current;
    if (!teaser) {
      return;
    }
    const measure = () => {
      setHasOverflow(teaser.scrollHeight - teaser.clientHeight > 4);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(teaser);
    return () => observer.disconnect();
  }, [text]);

  return (
    <div class="atv-hero-summary">
      <p class="atv-hero-teaser is-clamped" ref={teaserRef}>
        {text}
      </p>
      {hasOverflow ? (
        <InfoPopover
          title="简介"
          triggerLabel="展开完整简介"
          triggerText="展开"
        >
          <p>{text}</p>
        </InfoPopover>
      ) : null}
    </div>
  );
};

export { HeroSummary };
