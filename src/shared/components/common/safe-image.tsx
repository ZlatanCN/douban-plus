import type { ComponentChildren } from "preact";
import { useState } from "preact/hooks";

import { retryDoubanImage } from "@/shared/utils/douban-image-url";

type SafeImageProps = {
  /** Image source URL — null/undefined/empty renders fallback */
  src: string | null | undefined;
  /** Alt text for the image */
  alt: string;
  /** CSS class on the <img> element */
  className?: string;
  referrerPolicy?: ReferrerPolicy;
  decoding?: "async" | "auto" | "sync";
  "aria-hidden"?: "true";
  /** Eager or lazy loading. Defaults to "lazy" */
  loading?: "eager" | "lazy";
  sizes?: string;
  srcSet?: string;
  /**
   * Reserve a width/height ratio before the image loads.
   * Set to a number (e.g. 0.667 for 2:3) to prevent layout shift.
   */
  aspectRatio?: number;
  /**
   * Stagger entrance index. Each increment adds ~50ms delay.
   * Works with the `atv-stagger-item` CSS class.
   */
  staggerIndex?: number;
  /** Called with natural dimensions when the image finishes loading */
  onLoad?: (dimensions: { width: number; height: number }) => void;
  /**
   * Custom fallback rendered when src is null or the image fails to load.
   * Default: a gray placeholder div with `.atv-safe-image-fallback`.
   */
  fallback?: ComponentChildren;
};

/** Gets the raw aspect-ratio string for CSS (e.g. "4/3" or "1.5") */
const formatAspectRatio = (ratio: number): string => {
  // Prefer fraction syntax for clean ratios
  const fraction = ratio.toFixed(4);
  if (fraction.endsWith("6667")) {
    return "2 / 3";
  }
  if (fraction.endsWith("7500")) {
    return "3 / 4";
  }
  if (fraction.endsWith("3333")) {
    return "4 / 3";
  }
  if (fraction.endsWith("5000")) {
    return "3 / 2";
  }
  if (fraction.endsWith("0000")) {
    return `${Math.round(ratio)}`;
  }
  return String(ratio);
};

const ImageWithFallback = ({
  src,
  alt,
  className,
  referrerPolicy,
  decoding,
  "aria-hidden": hidden,
  loading = "lazy",
  aspectRatio,
  staggerIndex,
  onLoad,
  fallback,
  sizes,
  srcSet,
}: SafeImageProps) => {
  const [failed, setFailed] = useState(false);
  const fallbackContent =
    fallback === undefined ? (
      <div aria-hidden="true" class="atv-safe-image-fallback" />
    ) : (
      fallback
    );

  // --- Null src → show fallback (cannot retry) ---
  if (!src) {
    return fallbackContent;
  }

  // --- Load failure → show fallback ---
  if (failed) {
    return fallbackContent;
  }

  // --- Image element ---
  const img = (
    <img
      referrerPolicy={referrerPolicy}
      decoding={decoding}
      aria-hidden={hidden}
      alt={alt}
      class={className}
      loading={loading}
      onError={(event) => {
        if (!retryDoubanImage(event.currentTarget)) {
          setFailed(true);
        }
      }}
      onLoad={(event) => {
        const image = event.currentTarget;
        if (image.naturalWidth && image.naturalHeight) {
          onLoad?.({ height: image.naturalHeight, width: image.naturalWidth });
        }
      }}
      sizes={sizes}
      src={src}
      srcSet={srcSet}
    />
  );

  // --- Wrapper needed for space reservation or stagger ---
  if (aspectRatio !== undefined || staggerIndex !== undefined) {
    const vars: Record<string, string> = {};
    if (aspectRatio !== undefined) {
      vars.aspectRatio = formatAspectRatio(aspectRatio);
    }
    if (staggerIndex !== undefined) {
      vars["--stagger-index"] = String(staggerIndex);
    }

    return (
      <div
        class="atv-safe-image-container"
        style={vars as Record<string, string>}
      >
        {img}
      </div>
    );
  }

  // --- Plain image, no wrapper needed ---
  return img;
};

const SafeImage = (props: SafeImageProps) => (
  <ImageWithFallback
    key={`${props.src ?? ""}
${props.srcSet ?? ""}`}
    {...props}
  />
);

export { SafeImage };
