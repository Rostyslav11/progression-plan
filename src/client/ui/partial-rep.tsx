type Props = { reps: number; onReps: (reps: number) => void };

const round = (value: number) => Math.round(value * 10) / 10;

/** How far the last rep got, in tenths. Sliding over the bars sets it. */
export function PartialRep({ reps, onReps }: Props) {
  const whole = Math.floor(reps + 0.001);
  const part = Math.round((reps - whole) * 10);
  return (
    <div className="card partial">
      <p>
        <label htmlFor="partial">How far the last rep got</label>
        <b>{part ? `${part * 10}% of the way` : 'Full reps only'}</b>
      </p>
      <div className="partial-ticks">
        {Array.from({ length: 10 }, (_, index) => (
          <i key={index} aria-hidden="true" data-on={index < part}>
            <i style={{ height: `${(index + 1) * 10}%` }} />
          </i>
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
  );
}
