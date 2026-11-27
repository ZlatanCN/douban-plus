import type { SVGAttributes } from "preact";

import discoveryPlus from "./discovery-plus.png?inline";

// Precomposed from the previous inline SVG at 88 × 74 for the 18 px and 22 px marks.
const LogoDiscoveryPlus = (props: SVGAttributes<SVGSVGElement>) => (
  <svg width="237" height="200" viewBox="0 0 237 200" fill="none" {...props}>
    <image
      height="200"
      href={discoveryPlus}
      preserveAspectRatio="none"
      width="237"
    />
  </svg>
);

export { LogoDiscoveryPlus };
