import type { SVGAttributes } from "preact";

type IconProps = SVGAttributes<SVGSVGElement>;

const IconRefresh = (props: IconProps) => (
  <svg
    aria-hidden="true"
    fill="none"
    height="18"
    stroke="currentColor"
    stroke-linecap="round"
    stroke-linejoin="round"
    stroke-width="1.9"
    viewBox="0 0 24 24"
    width="18"
    {...props}
  >
    <path d="M21 12a9 9 0 1 1-2.64-6.36" />
    <path d="M21 3v6h-6" />
  </svg>
);

const IconBack = (props: IconProps) => (
  <svg
    aria-hidden="true"
    fill="none"
    height="16"
    stroke="currentColor"
    stroke-linecap="round"
    stroke-linejoin="round"
    stroke-width="2"
    viewBox="0 0 16 16"
    width="16"
    {...props}
  >
    <path d="M10 3.5 5.5 8l4.5 4.5" />
  </svg>
);

const IconEye = (props: IconProps) => (
  <svg
    aria-hidden="true"
    fill="none"
    height="16"
    stroke="currentColor"
    stroke-linecap="round"
    stroke-linejoin="round"
    stroke-width="1.6"
    viewBox="0 0 20 20"
    width="16"
    {...props}
  >
    <path d="M2.2 10s2.8-5 7.8-5 7.8 5 7.8 5-2.8 5-7.8 5-7.8-5-7.8-5Z" />
    <circle cx="10" cy="10" r="2.3" />
  </svg>
);

const IconEyeOff = (props: IconProps) => (
  <svg
    aria-hidden="true"
    fill="none"
    height="16"
    stroke="currentColor"
    stroke-linecap="round"
    stroke-linejoin="round"
    stroke-width="1.6"
    viewBox="0 0 20 20"
    width="16"
    {...props}
  >
    <path d="M3.2 3.2 16.8 16.8" />
    <path d="M8.5 5.2A8 8 0 0 1 10 5c5 0 7.8 5 7.8 5a13.4 13.4 0 0 1-2.3 2.9" />
    <path d="M5.4 6.6A13.5 13.5 0 0 0 2.2 10s2.8 5 7.8 5c1.5 0 2.8-.4 3.9-1" />
  </svg>
);

const IconPhoneCheck = (props: IconProps) => (
  <svg
    aria-hidden="true"
    fill="none"
    height="26"
    stroke="currentColor"
    stroke-linecap="round"
    stroke-linejoin="round"
    stroke-width="1.8"
    viewBox="0 0 24 24"
    width="26"
    {...props}
  >
    <rect height="18" rx="3" width="12" x="6" y="3" />
    <path d="m9.5 12 1.8 1.8L15 10" />
  </svg>
);

export { IconBack, IconEye, IconEyeOff, IconPhoneCheck, IconRefresh };
