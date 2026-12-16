import type { SVGAttributes } from "preact";

type IconProps = SVGAttributes<SVGSVGElement>;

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

const IconQzone = (props: IconProps) => (
  <svg
    aria-hidden="true"
    fill="currentColor"
    height="18"
    viewBox="0 0 20 20"
    width="18"
    {...props}
  >
    <path d="M10 2.2 12.4 7l5.3.8-3.8 3.7.9 5.3L10 14.3 5.2 16.8l.9-5.3-3.8-3.7L7.6 7 10 2.2Zm-2.4 8.7 4.7-1.5-2.6 2.8 2.8-.2-.5.9-4.5.3 2.5-2.6-2.4.3Z" />
  </svg>
);

const IconDoulistAction = ({
  active,
  ...props
}: IconProps & { active?: boolean }) =>
  active ? (
    <svg
      aria-hidden="true"
      fill="currentColor"
      height="18"
      viewBox="0 0 20 20"
      width="18"
      {...props}
    >
      <path d="M5 2.75A2.25 2.25 0 0 0 2.75 5v12.15a.85.85 0 0 0 1.28.73L10 14.38l5.97 3.5a.85.85 0 0 0 1.28-.73V5A2.25 2.25 0 0 0 15 2.75H5Zm7.53 5.28-3.05 3.1a.75.75 0 0 1-1.07 0L6.97 9.67a.75.75 0 1 1 1.06-1.06l.91.92 2.52-2.56a.75.75 0 1 1 1.07 1.06Z" />
    </svg>
  ) : (
    <svg
      aria-hidden="true"
      fill="none"
      height="18"
      stroke="currentColor"
      stroke-linecap="round"
      stroke-linejoin="round"
      stroke-width="1.65"
      viewBox="0 0 20 20"
      width="18"
      {...props}
    >
      <path d="M5 3.5h10a1.5 1.5 0 0 1 1.5 1.5v12.2l-6.5-3.8-6.5 3.8V5A1.5 1.5 0 0 1 5 3.5Z" />
      <path d="M10 6.8v4.4M7.8 9h4.4" />
    </svg>
  );

const IconRecommendHorn = ({
  active,
  ...props
}: IconProps & { active?: boolean }) =>
  active ? (
    <svg
      aria-hidden="true"
      fill="currentColor"
      height="18"
      viewBox="0 0 20 20"
      width="18"
      {...props}
    >
      <path d="M15.65 2.93a1 1 0 0 1 1.1.99v11.16a1 1 0 0 1-1.5.86l-5.6-3.19H8v2.75a1.5 1.5 0 0 1-1.5 1.5h-.25a1.5 1.5 0 0 1-1.5-1.5v-2.85A2.65 2.65 0 0 1 2.75 10.1V8.9A2.65 2.65 0 0 1 5.4 6.25h4.25l5.6-3.19c.12-.07.26-.11.4-.13Z" />
    </svg>
  ) : (
    <svg
      aria-hidden="true"
      fill="none"
      height="18"
      stroke="currentColor"
      stroke-linecap="round"
      stroke-linejoin="round"
      stroke-width="1.65"
      viewBox="0 0 20 20"
      width="18"
      {...props}
    >
      <path d="M15.8 3.6 9.8 7H5.4A1.9 1.9 0 0 0 3.5 8.9v1.2A1.9 1.9 0 0 0 5.4 12h4.4l6 3.4V3.6Z" />
      <path d="M6.8 12v3.6a1.1 1.1 0 0 0 1.1 1.1h.7" />
    </svg>
  );

const IconShareArrow = (props: IconProps) => (
  <svg
    aria-hidden="true"
    fill="none"
    height="18"
    stroke="currentColor"
    stroke-linecap="round"
    stroke-linejoin="round"
    stroke-width="1.65"
    viewBox="0 0 20 20"
    width="18"
    {...props}
  >
    <path d="M10 12.5V3.4" />
    <path d="m6.6 6.7 3.4-3.4 3.4 3.4" />
    <path d="M4.2 10.6v4.6a1.8 1.8 0 0 0 1.8 1.8h8a1.8 1.8 0 0 0 1.8-1.8v-4.6" />
  </svg>
);

export {
  IconDoulistAction,
  IconQq,
  IconQzone,
  IconRecommendHorn,
  IconShareArrow,
  IconWeChat,
  IconWeibo,
};
