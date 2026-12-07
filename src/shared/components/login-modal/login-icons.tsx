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

const IconAlertCircle = (props: IconProps) => (
  <svg
    aria-hidden="true"
    fill="none"
    height="24"
    stroke="currentColor"
    stroke-linecap="round"
    stroke-linejoin="round"
    stroke-width="1.8"
    viewBox="0 0 24 24"
    width="24"
    {...props}
  >
    <circle cx="12" cy="12" r="9" />
    <path d="M12 8v5" />
    <circle cx="12" cy="16.5" fill="currentColor" r="0.8" stroke="none" />
  </svg>
);

const IconWeChat = (props: IconProps) => (
  <svg
    aria-hidden="true"
    fill="currentColor"
    height="16"
    viewBox="0 0 24 24"
    width="16"
    {...props}
  >
    <path d="M8.8 3.5C4.5 3.5 1 6.4 1 10c0 2.1 1.2 4 3.1 5.2l-.8 2.4 2.7-1.4c1 .3 1.9.4 2.8.4.3 0 .6 0 .9-.1-.2-.5-.3-1.1-.3-1.7 0-3.2 3.1-5.8 7-5.8h.8C16.5 5.8 13 3.5 8.8 3.5ZM6.2 8.7a1 1 0 1 1 0-2 1 1 0 0 1 0 2Zm5.2 0a1 1 0 1 1 0-2 1 1 0 0 1 0 2Zm4.9 1.6c-3.4 0-6.2 2.3-6.2 5.2s2.8 5.2 6.2 5.2c.8 0 1.6-.1 2.3-.4l2.2 1.2-.6-2c1.4-1 2.3-2.5 2.3-4.1 0-2.8-2.8-5.1-6.2-5.1Zm-2 4.3a.8.8 0 1 1 0-1.6.8.8 0 0 1 0 1.6Zm4 0a.8.8 0 1 1 0-1.6.8.8 0 0 1 0 1.6Z" />
  </svg>
);

const IconWeibo = (props: IconProps) => (
  <svg
    aria-hidden="true"
    fill="currentColor"
    height="16"
    viewBox="0 0 24 24"
    width="16"
    {...props}
  >
    <path d="M10.4 19.8c-4.5 0-8-2.2-8-5 0-1.7 1.2-3.5 3.2-5 2.4-1.8 5.1-2.5 6.4-1.5.5.4.5 1.1.2 1.8-.2.4.1.6.5.5 1.8-.6 3.7-.3 4.3.7.4.6.2 1.4-.3 2.1-.2.3 0 .5.3.6 1 .5 1.5 1.3 1.5 2.2 0 2-3.6 3.6-8.1 3.6Zm-1-5.8c-1.8 0-3.2.9-3.2 2s1.4 2 3.2 2 3.2-.9 3.2-2-1.4-2-3.2-2ZM15 7.4a4.2 4.2 0 0 1 4.1 3.9.6.6 0 1 1-1.2.1 3 3 0 0 0-2.9-2.8.6.6 0 1 1 0-1.2Zm1-3.1A7.3 7.3 0 0 1 22.8 11a.6.6 0 1 1-1.2.1 6.1 6.1 0 0 0-5.7-5.6.6.6 0 1 1 .1-1.2Z" />
  </svg>
);

const IconQq = (props: IconProps) => (
  <svg
    aria-hidden="true"
    fill="currentColor"
    height="16"
    viewBox="0 0 24 24"
    width="16"
    {...props}
  >
    <path d="M12 2.2c-3.4 0-5.7 2.5-5.7 6.3v1.2c-1 .9-1.8 2.4-1.8 3.9 0 .9.4 1.3.9 1.1.4-.2.7-.6 1-1.2.1.8.5 1.6 1 2.2-1.1.4-1.9 1.1-1.9 1.9 0 1 1.7 1.6 4.1 1.6.9 0 1.7-.1 2.4-.3.7.2 1.5.3 2.4.3 2.4 0 4.1-.6 4.1-1.6 0-.8-.8-1.5-1.9-1.9.5-.6.9-1.4 1-2.2.3.6.6 1 1 1.2.5.2.9-.2.9-1.1 0-1.5-.8-3-1.8-3.9V8.5c0-3.8-2.3-6.3-5.7-6.3Z" />
  </svg>
);

export {
  IconAlertCircle,
  IconBack,
  IconEye,
  IconEyeOff,
  IconPhoneCheck,
  IconQq,
  IconRefresh,
  IconWeChat,
  IconWeibo,
};
