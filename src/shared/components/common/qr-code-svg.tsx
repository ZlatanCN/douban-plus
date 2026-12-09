import type { ComponentChildren } from "preact";
import { useMemo } from "preact/hooks";

import { encodeQrMatrix, matrixToSvgPath } from "@/shared/utils/qr-matrix";

type QrCodeSvgProps = {
  ariaLabel: string;
  backgroundColor?: string;
  className?: string;
  fallback?: ComponentChildren;
  foregroundColor?: string;
  height?: number | string;
  value: string;
  width?: number | string;
};

/** Render a crisp pure-SVG QR matrix, or `fallback` when the value cannot be encoded. */
const QrCodeSvg = ({
  ariaLabel,
  backgroundColor,
  className,
  fallback = null,
  foregroundColor = "#111113",
  height,
  value,
  width,
}: QrCodeSvgProps) => {
  const vectors = useMemo(() => {
    if (!value) {
      return null;
    }
    try {
      const matrix = encodeQrMatrix(value);
      return {
        path: matrixToSvgPath(matrix),
        size: matrix.length,
      };
    } catch {
      return null;
    }
  }, [value]);

  if (!vectors) {
    return fallback;
  }

  return (
    <svg
      aria-label={ariaLabel}
      class={className}
      height={height}
      shape-rendering="crispEdges"
      viewBox={`0 0 ${vectors.size} ${vectors.size}`}
      width={width}
    >
      {backgroundColor ? (
        <rect
          fill={backgroundColor}
          height={vectors.size}
          width={vectors.size}
        />
      ) : null}
      <path d={vectors.path} fill={foregroundColor} />
    </svg>
  );
};

export { QrCodeSvg };
