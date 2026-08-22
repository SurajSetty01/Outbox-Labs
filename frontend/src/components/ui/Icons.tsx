import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function Icon({ size = 20, children, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  );
}

export function LogoOnb({ className, height = 34 }: { className?: string; height?: number }) {
  return (
    <svg
      viewBox="0 0 84 34"
      height={height}
      width={(84 / 34) * height}
      fill="currentColor"
      className={className}
      role="img"
      aria-label="ONB"
    >
      <rect x="5" y="0" width="15" height="5" />
      <rect x="0" y="4" width="5" height="25" />
      <rect x="20" y="4" width="5" height="25" />
      <rect x="5" y="29" width="15" height="5" />
      <rect x="30" y="0" width="5" height="34" />
      <rect x="49" y="0" width="5" height="34" />
      <rect x="30" y="5" width="14" height="5" />
      <rect x="39" y="5" width="5" height="19" />
      <rect x="44" y="23" width="10" height="6" />
      <rect x="64" y="0" width="15" height="5" />
      <rect x="59" y="4" width="5" height="25" />
      <rect x="79" y="5" width="5" height="10" />
      <rect x="69" y="14" width="10" height="5" />
      <rect x="79" y="19" width="5" height="11" />
      <rect x="64" y="29" width="15" height="5" />
    </svg>
  );
}

export const ClockIcon = (p: IconProps) => (
  <Icon {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </Icon>
);

export const SendIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M21.5 2.5 11 13" />
    <path d="M21.5 2.5 15 21l-4-8-8-4Z" />
  </Icon>
);

export const SearchIcon = (p: IconProps) => (
  <Icon {...p}>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.6-3.6" />
  </Icon>
);

export const FilterIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M3 5h18l-7 8v6l-4 2v-8Z" />
  </Icon>
);

export const RefreshIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M21 12a9 9 0 1 1-2.64-6.36" />
    <path d="M21 4v5h-5" />
  </Icon>
);

export const StarIcon = ({ filled, ...p }: IconProps & { filled?: boolean }) => (
  <Icon {...p} fill={filled ? 'currentColor' : 'none'}>
    <path d="m12 3.6 2.6 5.3 5.9.85-4.25 4.15 1 5.85L12 17l-5.25 2.75 1-5.85L3.5 9.75l5.9-.85Z" />
  </Icon>
);

export const ChevronDownIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="m6 9 6 6 6-6" />
  </Icon>
);

export const ArrowLeftIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M19 12H5" />
    <path d="m12 19-7-7 7-7" />
  </Icon>
);

export const PaperclipIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M21 11.5 12.5 20a5 5 0 0 1-7-7l8.5-8.5a3.5 3.5 0 0 1 5 5L10.5 18a2 2 0 0 1-3-3l8-8" />
  </Icon>
);

export const UploadIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M12 15V3" />
    <path d="m7.5 7.5 4.5-4.5 4.5 4.5" />
    <path d="M20 15v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-4" />
  </Icon>
);

export const CalendarIcon = (p: IconProps) => (
  <Icon {...p}>
    <rect x="3" y="5" width="18" height="16" rx="2" />
    <path d="M3 10h18M8 3v4M16 3v4" />
  </Icon>
);

export const ArchiveIcon = (p: IconProps) => (
  <Icon {...p}>
    <rect x="3" y="4" width="18" height="4" rx="1" />
    <path d="M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8" />
    <path d="M10 12h4" />
  </Icon>
);

export const TrashIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M3 6h18" />
    <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
    <path d="M6 6v14a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V6" />
    <path d="M10 11v6M14 11v6" />
  </Icon>
);

export const XIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M18 6 6 18M6 6l12 12" />
  </Icon>
);

export const AlertIcon = (p: IconProps) => (
  <Icon {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7.5v5M12 16h.01" />
  </Icon>
);

export const CheckIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="m4.5 12.5 5 5 10-11" />
  </Icon>
);

export const InboxIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M4 13h4l2 3h4l2-3h4" />
    <path d="M5.5 5h13l2.5 8v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-5Z" />
  </Icon>
);

export function GoogleIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65Z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59a14.5 14.5 0 0 1 0-9.18l-7.98-6.19a24 24 0 0 0 0 21.56l7.98-6.19Z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.46-9.9l-7.98 6.19C6.51 42.62 14.62 48 24 48Z"
      />
    </svg>
  );
}

const T = (p: IconProps) => <Icon size={17} strokeWidth={1.5} {...p} />;

export const UndoIcon = (p: IconProps) => (
  <T {...p}>
    <path d="M3 8h11a5 5 0 0 1 0 10H8" />
    <path d="m3 8 4-4M3 8l4 4" />
  </T>
);
export const RedoIcon = (p: IconProps) => (
  <T {...p}>
    <path d="M21 8H10a5 5 0 0 0 0 10h6" />
    <path d="m21 8-4-4M21 8l-4 4" />
  </T>
);
export const FontSizeIcon = (p: IconProps) => (
  <T {...p}>
    <path d="M3 6h9M7.5 6v12" />
    <path d="M14 10h6M17 10v8" />
  </T>
);
export const BoldIcon = (p: IconProps) => (
  <T {...p} strokeWidth={2}>
    <path d="M7 5h6a3.5 3.5 0 0 1 0 7H7Z" />
    <path d="M7 12h7a3.5 3.5 0 0 1 0 7H7Z" />
  </T>
);
export const ItalicIcon = (p: IconProps) => (
  <T {...p}>
    <path d="M15 5h-5M14 19H9M13.5 5 10.5 19" />
  </T>
);
export const UnderlineIcon = (p: IconProps) => (
  <T {...p}>
    <path d="M6 4v7a6 6 0 0 0 12 0V4" />
    <path d="M5 20h14" />
  </T>
);
export const AlignIcon = (p: IconProps) => (
  <T {...p}>
    <path d="M4 6h16M4 11h10M4 16h16M4 21h10" />
  </T>
);
export const LineHeightIcon = (p: IconProps) => (
  <T {...p}>
    <path d="M9 6h11M9 12h11M9 18h11" />
    <path d="M4 8V4m0 0L2.5 5.5M4 4l1.5 1.5" />
    <path d="M4 16v4m0 0 1.5-1.5M4 20l-1.5-1.5" />
  </T>
);
export const OrderedListIcon = (p: IconProps) => (
  <T {...p}>
    <path d="M9 6h11M9 12h11M9 18h11" />
    <path d="M3.5 4.5 4.5 4v4M3 18h2l-2 2h2" />
  </T>
);
export const BulletListIcon = (p: IconProps) => (
  <T {...p}>
    <path d="M9 6h11M9 12h11M9 18h11" />
    <circle cx="4.5" cy="6" r="1.1" fill="currentColor" />
    <circle cx="4.5" cy="12" r="1.1" fill="currentColor" />
    <circle cx="4.5" cy="18" r="1.1" fill="currentColor" />
  </T>
);
export const IndentIcon = (p: IconProps) => (
  <T {...p}>
    <path d="M10 6h10M10 12h10M10 18h10M4 4h1M4 20h1" />
    <path d="m3 9 3 3-3 3" />
  </T>
);
export const OutdentIcon = (p: IconProps) => (
  <T {...p}>
    <path d="M10 6h10M10 12h10M10 18h10" />
    <path d="m6 9-3 3 3 3" />
  </T>
);
export const QuoteIcon = (p: IconProps) => (
  <T {...p}>
    <path d="M9 7c-2.5 0-4 1.8-4 4.2 0 2 1.3 3.3 3 3.3 1.5 0 2.6-1 2.6-2.4 0-1.3-.9-2.3-2.2-2.3-.3 0-.6 0-.8.1.3-1 1.2-1.7 2.4-1.8Z" />
    <path d="M18 7c-2.5 0-4 1.8-4 4.2 0 2 1.3 3.3 3 3.3 1.5 0 2.6-1 2.6-2.4 0-1.3-.9-2.3-2.2-2.3-.3 0-.6 0-.8.1.3-1 1.2-1.7 2.4-1.8Z" />
  </T>
);
export const ImageAlignIcon = (p: IconProps) => (
  <T {...p}>
    <rect x="3" y="5" width="8" height="8" rx="1" />
    <path d="M14 6h7M14 10h7M3 16h18M3 20h12" />
  </T>
);
export const StrikethroughIcon = (p: IconProps) => (
  <T {...p}>
    <path d="M4 12h16" />
    <path d="M16 7c-.8-1.3-2.3-2-4.2-2C9.3 5 8 6.1 8 7.7c0 1.5 1.2 2.3 3.4 2.9" />
    <path d="M8.5 16.5c.8 1.4 2.3 2.2 4.2 2.2 2.4 0 3.8-1.1 3.8-2.8 0-.7-.2-1.3-.7-1.8" />
  </T>
);
