import type { ReactNode } from 'react';
import { MinusIcon, PlusIcon } from './icons';
import { NumberBox } from './number-box';

type Props = { label: string; unit: string; value: number; onChange: (value: number) => void; hint: ReactNode };

/** One number between a minus and a plus. */
export function Counter({ label, unit, value, onChange, hint }: Props) {
  const whole = Math.floor(value + 0.001);
  return (
    <div className="counter">
      <button type="button" className="round" aria-label={`${label}: one less`} onClick={() => onChange(whole < value ? whole : Math.max(0, whole - 1))}>
        <MinusIcon size={28} weight={3} />
      </button>
      <div>
        <div className="big-number">
          <NumberBox label={label} value={value} onChange={onChange} />
          <span aria-hidden="true">{unit}</span>
        </div>
        <p className="hint">{hint}</p>
      </div>
      <button type="button" className="round" aria-label={`${label}: one more`} onClick={() => onChange(whole + 1)}>
        <PlusIcon size={28} weight={3} />
      </button>
    </div>
  );
}

type PartsProps = {
  straight: number;
  bent: number;
  onChange: (parts: { reps: number; bent: number }) => void;
};

/** Front lever raises: straight legs first, then on with bent knees. */
export function TwoCounters({ straight, bent, onChange }: PartsProps) {
  const part = (label: string, value: number, set: (value: number) => void) => (
    <div role="group" aria-label={label} className="part">
      <b>{label}</b>
      <span className="part-number">
        <NumberBox label={label} value={value} onChange={set} />
      </span>
      <span className="part-buttons">
        <button type="button" className="round" aria-label={`${label}: one less`} onClick={() => set(Math.max(0, Math.ceil(value) - 1))}>
          <MinusIcon size={28} weight={3} />
        </button>
        <button type="button" className="round" aria-label={`${label}: one more`} onClick={() => set(Math.floor(value) + 1)}>
          <PlusIcon size={28} weight={3} />
        </button>
      </span>
    </div>
  );
  return (
    <div className="parts">
      {part('Straight legs', straight, (reps) => onChange({ reps, bent }))}
      {part('Knees bent', bent, (next) => onChange({ reps: straight, bent: next }))}
    </div>
  );
}
