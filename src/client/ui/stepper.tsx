import { MinusIcon, PlusIcon } from './icons';
import { NumberBox } from './number-box';

type Props = {
  label: string;
  unit?: string;
  value: number;
  least?: number;
  most: number;
  /** Whether part of one counts too, when it is typed. */
  isExact?: boolean;
  onChange: (value: number) => void;
};

/** One line with a number to nudge or to type. */
export function Stepper({ label, unit, value, least = 1, most, isExact = false, onChange }: Props) {
  const set = (next: number) => onChange(Math.min(most, Math.max(least, isExact ? next : Math.round(next))));
  return (
    <div className="row step-row">
      <span>{label}</span>
      <button type="button" className="step-button" aria-label={`${label}: one less`} disabled={value <= least} onClick={() => set(Math.ceil(value) - 1)}>
        <MinusIcon size={22} weight={2.6} />
      </button>
      <span className="load-number">
        <NumberBox label={label} value={value} onChange={set} />
        {unit}
      </span>
      <button type="button" className="step-button" aria-label={`${label}: one more`} disabled={value >= most} onClick={() => set(Math.floor(value) + 1)}>
        <PlusIcon size={22} weight={2.6} />
      </button>
    </div>
  );
}
