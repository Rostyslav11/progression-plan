import type { ReactNode } from 'react';
import { MinusIcon, PlusIcon } from './icons';
import { NumberBox } from './number-box';

type Props = {
  label: string;
  unit: string;
  value: number;
  /** What the arc fills up to. 0 when there is nothing to reach. */
  goal: number;
  onLess: () => void;
  onMore: () => void;
  lessLabel: string;
  moreLabel: string;
  onChange: (value: number) => void;
  title: ReactNode;
  detail?: ReactNode;
  /** The sets of today, drawn around the arc. */
  sets: { done: number; planned: number };
  /** Stands over the number. */
  figure?: ReactNode;
};

const CENTER = 150;
/** The gauge starts low on the left and goes this far round. */
const START = 150;
const TURN = 240;
const GAP = 0.012;

const pointAt = (radius: number, share: number) => {
  const angle = ((START + share * TURN) * Math.PI) / 180;
  return `${(CENTER + radius * Math.cos(angle)).toFixed(1)} ${(CENTER + radius * Math.sin(angle)).toFixed(1)}`;
};

/** A piece of a circle around the number, from one share of the turn to another. */
export const arc = (radius: number, from: number, to: number) =>
  `M${pointAt(radius, from)}A${radius} ${radius} 0 ${(to - from) * TURN > 180 ? 1 : 0} 1 ${pointAt(radius, to)}`;

/** One number in a gauge that fills up to the target, with a round minus and plus at its ends. */
export function Dial({ label, unit, value, goal, onLess, onMore, lessLabel, moreLabel, onChange, title, detail, sets, figure }: Props) {
  const filled = goal > 0 ? Math.min(1, value / goal) : 0;
  const planned = Math.max(sets.planned, sets.done);
  return (
    <div className="dial" data-reached={goal > 0 && value >= goal} data-figure={Boolean(figure)}>
      <svg viewBox="0 0 300 232" aria-hidden="true">
        {Array.from({ length: planned }, (_, index) => (
          <path key={index} d={arc(138, index / planned + GAP, (index + 1) / planned - GAP)} className="dial-set" data-done={index < sets.done} />
        ))}
        <path d={arc(118, 0, 1)} className="dial-track" />
        <path d={arc(118, 0, 1)} pathLength={100} className="dial-fill" style={{ strokeDashoffset: 100 - filled * 100 }} data-empty={filled === 0} />
      </svg>
      <div className="dial-inside">
        {figure}
        <div className="big-number">
          <NumberBox label={label} value={value} onChange={onChange} />
          <span aria-hidden="true">{unit}</span>
        </div>
        <p role="status">
          <b>{title}</b>
          {detail && <span>{detail}</span>}
        </p>
      </div>
      <button type="button" className="round dial-less" aria-label={lessLabel} onClick={onLess}>
        <MinusIcon size={28} weight={2.6} />
      </button>
      <button type="button" className="round dial-more" aria-label={moreLabel} onClick={onMore}>
        <PlusIcon size={28} weight={2.6} />
      </button>
    </div>
  );
}

const whole = (value: number) => Math.floor(value + 0.001);

/** One less. From part of a rep it goes to the whole one below. */
export const oneLess = (value: number) => (whole(value) < value ? whole(value) : Math.max(0, whole(value) - 1));
export const oneMore = (value: number) => whole(value) + 1;
