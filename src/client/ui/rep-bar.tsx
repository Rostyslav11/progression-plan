import { MinusIcon, PlusIcon } from './icons';
import { NumberBox } from './number-box';

type Props = {
  reps: number;
  onReps: (reps: number) => void;
  /** Reps that clear the bar. */
  goal: number;
  title: string;
  detail: string;
};

const round = (value: number) => Math.round(value * 10) / 10;

/** The number hangs under a steel bar and jumps above it once the target is reached. */
export function RepBar({ reps, onReps, goal, title, detail }: Props) {
  const whole = Math.floor(reps + 0.001);
  const part = Math.round((reps - whole) * 10);
  return (
    <>
      <div className="bar-area" data-over={reps >= goal}>
        <div aria-hidden="true" className="bar" />
        <div className="bar-number">
          <NumberBox label="Reps" value={reps} onChange={onReps} />
        </div>
        <p className="bar-note" role="status">
          <b>{title}</b>
          <span>{detail}</span>
        </p>
        <button type="button" className="round bar-less" aria-label="One rep less" onClick={() => onReps(part ? whole : Math.max(0, whole - 1))}>
          <MinusIcon size={30} weight={3} />
        </button>
        <button type="button" className="round bar-more" aria-label="One rep more" onClick={() => onReps(whole + 1)}>
          <PlusIcon size={30} weight={3} />
        </button>
      </div>
      <div className="partial">
        <p>
          <label htmlFor="partial">How far the last rep got</label>
          <b>{part ? `${part * 10}% of the way` : 'Full reps only'}</b>
        </p>
        <div className="partial-ticks">
          {Array.from({ length: 10 }, (_, index) => (
            <i key={index} aria-hidden="true" data-on={index < part} style={{ height: 6 + index * 4.6 }} />
          ))}
          <input
            id="partial"
            type="range"
            min={0}
            max={9}
            step={1}
            value={part}
            aria-valuetext={part ? `${part * 10}%` : 'Full reps only'}
            onChange={(event) => onReps(round(whole + Number(event.target.value) / 10))}
          />
        </div>
      </div>
    </>
  );
}
