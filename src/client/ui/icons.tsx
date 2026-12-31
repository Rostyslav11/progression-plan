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
export const MinusIcon = (props: Props) => (
  <Icon {...props}>
    <path d="M5 12h14" />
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
