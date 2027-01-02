import { useState } from 'react';
import { sevenDayAverage } from '@/shared/bodyweight';
import { addDays, daysBetween, formatLong, formatShort, type Day } from '@/shared/dates';
import type { BodyWeight } from '@/shared/records';
import { chartScale, Grid, HEIGHT, lineThrough, PLOT, GoalLine, pickingFor, WIDTH } from './chart';

type Props = { entries: readonly BodyWeight[]; goalKg: number | null; from: Day; today: Day };

/** Dots are single days, the line is the 7-day average, the dashed one is the goal. */
export function WeightChart({ entries, goalKg, from, today }: Props) {
  const [picked, setPicked] = useState<Day | null>(null);
  const all = [...entries].sort((a, b) => a.day.localeCompare(b.day));
  const shown = all.filter((entry) => entry.day >= from && entry.day <= today);
  if (shown.length === 0) return null;

  // Averages come from all entries, so the line does not start late at the left edge.
  const average = sevenDayAverage(all).filter((point) => point.day >= from && point.day <= today);
  const scale = chartScale([...shown.map((entry) => entry.kg), ...(goalKg === null ? [] : [goalKg])]);
  const first = shown[0]!.day;
  const span = Math.max(daysBetween(first, today), 6);
  const x = (day: Day) => PLOT.left + 6 + (daysBetween(first, day) / span) * (PLOT.right - PLOT.left - 12);
  const { y } = scale;
  const picking = pickingFor(shown.map((entry) => ({ day: entry.day, x: x(entry.day) })), picked, setPicked);

  const last = average.at(-1);
  const active = shown.find((entry) => entry.day === picked) ?? null;
  const activeAverage = average.find((point) => point.day === active?.day);

  const summary = `Body weight from ${formatLong(first)} to ${formatLong(shown.at(-1)!.day)}, from ${shown[0]!.kg} to ${shown.at(-1)!.kg} kg.`;

  return (
    <figure className="chart">
      <figcaption className="chart-readout" aria-live="polite">
        {active
          ? `${formatLong(active.day)}: ${active.kg} kg${activeAverage ? `, average ${activeAverage.kg.toFixed(1)}` : ''}`
          : last
            ? `Average now ${last.kg.toFixed(1)} kg`
            : 'The average line starts after three weigh-ins in a week'}
      </figcaption>
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label={summary}
        {...picking}
        onPointerLeave={() => setPicked(null)}
        onBlur={() => setPicked(null)}
      >
        <Grid scale={scale} days={shown.map((entry) => x(entry.day))} />
        {goalKg !== null && <GoalLine y={y(goalKg)} label={`Goal ${goalKg} kg`} />}
        {active && <path d={`M${x(active.day)} ${PLOT.top}V${PLOT.bottom}`} className="chart-cursor" />}
        {shown.map((entry) => (
          <circle key={entry.day} cx={x(entry.day)} cy={y(entry.kg)} r={3} className="chart-dot" />
        ))}
        {average.length > 1 && (
          <path d={lineThrough(average.map((point) => [x(point.day), y(point.kg)]))} className="chart-line" />
        )}
        {last && <circle cx={x(last.day)} cy={y(last.kg)} r={7} className="chart-end" />}
        {active && <circle cx={x(active.day)} cy={y(active.kg)} r={7} className="chart-picked" />}
        <text x={x(first)} y={HEIGHT - 6} className="chart-tick">
          {formatShort(first)}
        </text>
        <text x={PLOT.right} y={HEIGHT - 6} textAnchor="end" className="chart-tick">
          {formatShort(addDays(first, span))}
        </text>
      </svg>
    </figure>
  );
}
