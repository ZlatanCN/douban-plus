import type { ComponentChildren } from "preact";

type SvgProps = {
  size?: number;
};

const icon = (
  size: number,
  children: ComponentChildren,
  viewBox = "0 0 24 24"
) => (
  <svg
    aria-hidden="true"
    fill="none"
    height={size}
    stroke="currentColor"
    stroke-linecap="round"
    stroke-linejoin="round"
    stroke-width="1.9"
    viewBox={viewBox}
    width={size}
  >
    {children}
  </svg>
);

const IconFocus = ({ size = 16 }: SvgProps) =>
  icon(
    size,
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2" />
    </>
  );

const IconOutline = ({ size = 16 }: SvgProps) =>
  icon(
    size,
    <>
      <line x1="8" x2="21" y1="6" y2="6" />
      <line x1="8" x2="21" y1="12" y2="12" />
      <line x1="8" x2="21" y1="18" y2="18" />
      <circle cx="4" cy="6" fill="currentColor" r="1" />
      <circle cx="4" cy="12" fill="currentColor" r="1" />
      <circle cx="4" cy="18" fill="currentColor" r="1" />
    </>
  );

const IconPreview = ({ size = 16 }: SvgProps) =>
  icon(
    size,
    <>
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
      <circle cx="12" cy="12" r="3" />
    </>
  );

const IconFullscreen = ({ size = 15 }: SvgProps) =>
  icon(
    size,
    <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3" />
  );

const IconUndo = ({ size = 14 }: SvgProps) =>
  icon(
    size,
    <>
      <path d="M3 7v6h6" />
      <path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13" />
    </>
  );

const IconRedo = ({ size = 14 }: SvgProps) =>
  icon(
    size,
    <>
      <path d="M21 7v6h-6" />
      <path d="M3 17a9 9 0 0 1 9-9 9 9 0 0 1 6 2.3l3 2.7" />
    </>
  );

const IconChevronDown = ({ size = 12 }: SvgProps) =>
  icon(size, <path d="m6 9 6 6 6-6" />);

const IconBold = ({ size = 14 }: SvgProps) =>
  icon(
    size,
    <>
      <path d="M6 4h8a4 4 0 0 1 4 4 4 4 0 0 1-4 4H6z" />
      <path d="M6 12h9a4 4 0 0 1 4 4 4 4 0 0 1-4 4H6z" />
    </>
  );

const IconQuote = ({ size = 14 }: SvgProps) =>
  icon(
    size,
    <>
      <path d="M3 21c3 0 7-1 7-8V5c0-1.25-.756-2.017-2-2H4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2 1 0 1 0 1 1v1c0 1-1 2-2 2s-1 .008-1 1.031V20c0 1 0 1 1 1z" />
      <path d="M15 21c3 0 7-1 7-8V5c0-1.25-.757-2.017-2-2h-4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2h.75c0 2.25.25 4-2.75 4v3c0 1 0 1 1 1z" />
    </>
  );

const IconImage = ({ size = 15 }: SvgProps) =>
  icon(
    size,
    <>
      <rect height="18" rx="2.5" width="18" x="3" y="3" />
      <circle cx="9" cy="9" r="2" />
      <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
    </>
  );

const IconVideo = ({ size = 15 }: SvgProps) =>
  icon(
    size,
    <>
      <rect height="14" rx="2.5" width="18" x="3" y="5" />
      <polygon
        fill="currentColor"
        points="10 9 15 12 10 15 10 9"
        stroke="none"
      />
    </>
  );

const IconSubjectCard = ({ size = 15 }: SvgProps) =>
  icon(
    size,
    <>
      <rect height="9" rx="1.5" width="7" x="3" y="3" />
      <rect height="5" rx="1.5" width="7" x="14" y="3" />
      <rect height="9" rx="1.5" width="7" x="14" y="12" />
      <rect height="5" rx="1.5" width="7" x="3" y="16" />
    </>
  );

const IconLink = ({ size = 14 }: SvgProps) =>
  icon(
    size,
    <>
      <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
      <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
    </>
  );

const IconSeparator = ({ size = 15 }: SvgProps) =>
  icon(
    size,
    <>
      <line x1="4" x2="20" y1="12" y2="12" />
      <circle cx="12" cy="12" fill="currentColor" r="1.5" stroke="none" />
    </>
  );

const IconLineBreak = ({ size = 14 }: SvgProps) =>
  icon(
    size,
    <>
      <path d="M19 6v5a2 2 0 0 1-2 2H5" />
      <path d="m9 9-4 4 4 4" />
    </>
  );

const IconIntro = ({ size = 14 }: SvgProps) =>
  icon(
    size,
    <>
      <path d="M13 4v16" />
      <path d="M17 4v16" />
      <path d="M19 4H9.5a4.5 4.5 0 0 0 0 9H13" />
    </>
  );

const IconWarning = ({ size = 14 }: SvgProps) =>
  icon(
    size,
    <>
      <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
      <path d="M12 9v4" />
      <path d="M12 17h.01" />
    </>
  );

const IconSliders = ({ size = 15 }: SvgProps) =>
  icon(
    size,
    <>
      <line x1="4" x2="4" y1="21" y2="14" />
      <line x1="4" x2="4" y1="10" y2="3" />
      <line x1="12" x2="12" y1="21" y2="12" />
      <line x1="12" x2="12" y1="8" y2="3" />
      <line x1="20" x2="20" y1="21" y2="16" />
      <line x1="20" x2="20" y1="12" y2="3" />
      <line x1="1" x2="7" y1="14" y2="14" />
      <line x1="9" x2="15" y1="8" y2="8" />
      <line x1="17" x2="23" y1="16" y2="16" />
    </>
  );

const IconKeyboard = ({ size = 15 }: SvgProps) =>
  icon(
    size,
    <>
      <rect height="14" rx="2" width="20" x="2" y="5" />
      <path d="M6 9h.01M10 9h.01M14 9h.01M18 9h.01M8 13h8" />
    </>
  );

const IconTrash = ({ size = 14 }: SvgProps) =>
  icon(
    size,
    <>
      <path d="M3 6h18" />
      <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
      <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
    </>
  );

const IconStar = ({
  filled,
  size = 18,
}: {
  filled: boolean;
  size?: number;
}) => (
  <svg
    aria-hidden="true"
    fill={filled ? "currentColor" : "none"}
    height={size}
    stroke="currentColor"
    stroke-linejoin="round"
    stroke-width="1.8"
    viewBox="0 0 24 24"
    width={size}
  >
    <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
  </svg>
);

const IconFrameStandard = ({ size = 13 }: SvgProps) =>
  icon(size, <rect height="14" rx="2" width="14" x="5" y="5" />);

const IconFrameFull = ({ size = 13 }: SvgProps) =>
  icon(size, <rect height="14" rx="2" width="20" x="2" y="5" />);

const IconUser = ({ size = 22 }: SvgProps) =>
  icon(
    size,
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M20 21a8 8 0 1 0-16 0" />
    </>
  );

const IconAlert = ({ size = 22 }: SvgProps) =>
  icon(
    size,
    <>
      <circle cx="12" cy="12" r="10" />
      <path d="M12 8v4m0 4h.01" />
    </>
  );

const IconRefresh = ({ size = 14 }: SvgProps) =>
  icon(
    size,
    <>
      <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
      <path d="M3 3v5h5" />
      <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
      <path d="M16 16h5v5" />
    </>
  );

export {
  IconAlert,
  IconBold,
  IconChevronDown,
  IconFocus,
  IconFrameFull,
  IconFrameStandard,
  IconFullscreen,
  IconImage,
  IconIntro,
  IconKeyboard,
  IconLineBreak,
  IconLink,
  IconOutline,
  IconPreview,
  IconQuote,
  IconRedo,
  IconRefresh,
  IconSeparator,
  IconSliders,
  IconStar,
  IconSubjectCard,
  IconTrash,
  IconUndo,
  IconUser,
  IconVideo,
  IconWarning,
};
