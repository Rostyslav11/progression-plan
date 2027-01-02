import type { ReactNode } from 'react';

function Icon({ size = 24, weight = 2, children }: { size?: number; weight?: number; children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={weight}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

type Props = { size?: number; weight?: number };

/** Google's own mark, in the colours it asks for. */
export const GoogleIcon = () => (
  <svg width={20} height={20} viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
  </svg>
);
export const PersonIcon = (props: Props) => (
  <Icon {...props}>
    <circle cx="12" cy="8" r="4" />
    <path d="M4.5 20.5a7.5 7.5 0 0 1 15 0" />
  </Icon>
);

export const TodayIcon = (props: Props) => (
  <Icon {...props}>
    <path d="M4 9h16M8 3v4M16 3v4M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z" />
  </Icon>
);
export const ProgressIcon = (props: Props) => (
  <Icon {...props}>
    <path d="M4 20V4M4 20h16M8 15l4-4 3 2 5-6" />
  </Icon>
);
export const MoonIcon = (props: Props) => (
  <Icon {...props}>
    <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z" />
  </Icon>
);
export const SparkIcon = (props: Props) => (
  <Icon {...props}>
    <path d="M12 3l1.9 5.6a2.4 2.4 0 0 0 1.5 1.5L21 12l-5.6 1.9a2.4 2.4 0 0 0-1.5 1.5L12 21l-1.9-5.6a2.4 2.4 0 0 0-1.5-1.5L3 12l5.6-1.9a2.4 2.4 0 0 0 1.5-1.5z" />
  </Icon>
);
export const CopyIcon = (props: Props) => (
  <Icon {...props}>
    <path d="M9 9h10a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V10a1 1 0 0 1 1-1zM16 5V4a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1h.5" />
  </Icon>
);
export const DotsIcon = (props: Props) => (
  <Icon {...props}>
    <path d="M5 12h.01M12 12h.01M19 12h.01" />
  </Icon>
);
export const PlusIcon = (props: Props) => (
  <Icon {...props}>
    <path d="M12 5v14M5 12h14" />
  </Icon>
);
export const GripIcon = (props: Props) => (
  <Icon {...props}>
    <path d="M5 9h14M5 15h14" />
  </Icon>
);
export const MinusIcon = (props: Props) => (
  <Icon {...props}>
    <path d="M5 12h14" />
  </Icon>
);
export const CloseIcon = (props: Props) => (
  <Icon {...props}>
    <path d="M6 6l12 12M18 6 6 18" />
  </Icon>
);
export const CheckIcon = (props: Props) => (
  <Icon {...props}>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </Icon>
);
export const ChevronIcon = (props: Props) => (
  <Icon {...props}>
    <path d="M9 5l7 7-7 7" />
  </Icon>
);
export const ScaleIcon = (props: Props) => (
  <Icon {...props}>
    <path d="M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM8 8.5a6 6 0 0 1 8 0l-2 2.5h-4z" />
  </Icon>
);
export const ShareIcon = (props: Props) => (
  <Icon {...props}>
    <path d="M12 15V3M8 6.500L12 3l4 3.500M7 10H5v11h14V10h-2" />
  </Icon>
);
export const AddBoxIcon = (props: Props) => (
  <Icon {...props}>
    <path d="M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM12 8v8M8 12h8" />
  </Icon>
);
export const CloudIcon = (props: Props) => (
  <Icon {...props}>
    <path d="M7 18a4 4 0 0 1-.6-7.95A6 6 0 0 1 18 11.500a3.300 3.300 0 0 1-.5 6.500z" />
  </Icon>
);
export const PhoneIcon = (props: Props) => (
  <Icon {...props}>
    <path d="M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM11 18h2" />
  </Icon>
);
export const BackIcon = (props: Props) => (
  <Icon {...props}>
    <path d="M15 5l-7 7 7 7" />
  </Icon>
);
export const SwapIcon = (props: Props) => (
  <Icon {...props}>
    <path d="M7 4L3.5 7.5 7 11M3.5 7.5H17M17 13l3.5 3.5L17 20M20.5 16.5H7" />
  </Icon>
);
export const TimerIcon = (props: Props) => (
  <Icon {...props}>
    <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3.500 2" />
  </Icon>
);
export const UpIcon = (props: Props) => (
  <Icon {...props}>
    <path d="M12 19V5M5.500 11.500L12 5l6.500 6.500" />
  </Icon>
);
export const DownIcon = (props: Props) => (
  <Icon {...props}>
    <path d="M12 5v14M5.500 12.500L12 19l6.500-6.500" />
  </Icon>
);
export const EqualIcon = (props: Props) => (
  <Icon {...props}>
    <path d="M6 9.500h12M6 14.500h12" />
  </Icon>
);
export const SearchIcon = (props: Props) => (
  <Icon {...props}>
    <path d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16.500 16.500L21 21" />
  </Icon>
);
export const UndoIcon = (props: Props) => (
  <Icon {...props}>
    <path d="M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
  </Icon>
);

export const SkipIcon = (props: Props) => (
  <Icon {...props}>
    <path d="M6 5l9 7-9 7zM18 5v14" />
  </Icon>
);
export const PencilIcon = (props: Props) => (
  <Icon {...props}>
    <path d="M5 19l1-4L16.500 4.500l3 3L9 18zM14 7l3 3" />
  </Icon>
);
export const PlayIcon = (props: Props) => (
  <Icon {...props}>
    <path d="M8 5.500l10 6.500-10 6.500z" />
  </Icon>
);
export const BodyIcon = (props: Props) => (
  <Icon {...props}>
    <path d="M12 6.500a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM6 9.500h12M10 9.500V21M14 9.500V21M10 15h4" />
  </Icon>
);
export const FileIcon = (props: Props) => (
  <Icon {...props}>
    <path d="M7 3h7l5 5v12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM14 3v5h5" />
  </Icon>
);
export const ListIcon = (props: Props) => (
  <Icon {...props}>
    <path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" />
  </Icon>
);
export const DumbbellIcon = (props: Props) => (
  <Icon {...props}>
    <path d="M8 12h8M6 7v10M18 7v10M3.500 9.500v5M20.500 9.500v5" />
  </Icon>
);
export const BandIcon = (props: Props) => (
  <Icon {...props}>
    <path d="M8 3h8a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4zM8.500 7.500h7v9h-7z" />
  </Icon>
);
