import { useState, type KeyboardEvent, type PointerEvent } from 'react';
import { sevenDayAverage } from '@/shared/bodyweight';
import { addDays, daysBetween, formatLong, formatShort, type Day } from '@/shared/dates';
import type { BodyWeight } from '@/shared/records';

const WIDTH = 350;
const HEIGHT = 232;
const PLOT = { left: 32, right: 342, top: 20, bottom: 200 };

/** Whole-number grid lines around the values: at most six, and never closer than 1 kg. */
export function weightScale(values: number[]): { min: number; max: number; lines: number[] } {
  const low = Math.min(...values);
  const high = Math.max(...values);
  const step = [1, 2, 5, 10, 20, 50].find((size) => Math.ceil(high / size) - Math.floor(low / size) <= 5) ?? 100;
  const min = Math.floor(low / step) * step;
  const max = Math.max(Math.ceil(high / step) * step, min + step);
  const lines = Array.from({ length: Math.round((max - min) / step) + 1 }, (_, index) => min + index * step);
  return { min, max, lines };
}

type Props = { entries: readonly BodyWeight[]; goalKg: number | null; from: Day; today: Day };

/** Dots are single days, the line is the 7-day average, the steel bar is the goal. */
export function WeightChart({ entries, goalKg, from, today }: Props) {
  const [picked, setPicked] = useState<Day | null>(null);
  const all = [...entries].sort((a, b) => a.day.localeCompare(b.day));
  const shown = all.filter((entry) => entry.day >= from && entry.day <= today);
  if (shown.length === 0) return null;

  // Averages come from all entries, so the line does not start late at the left edge.
  const average = sevenDayAverage(all).filter((point) => point.day >= from && point.day <= today);
  const { min, max, lines } = weightScale([...shown.map((entry) => entry.kg), ...(goalKg === null ? [] : [goalKg])]);
  const first = shown[0]!.day;
  const span = Math.max(daysBetween(first, today), 6);
  const x = (day: Day) => PLOT.left + 6 + (daysBetween(first, day) / span) * (PLOT.right - PLOT.left - 12);
  const y = (kg: number) => PLOT.bottom - ((kg - min) / (max - min)) * (PLOT.bottom - PLOT.top);

  const last = average.at(-1);
  const active = shown.find((entry) => entry.day === picked) ?? null;
  const activeAverage = average.find((point) => point.day === active?.day);

  function pickAt(event: PointerEvent<SVGSVGElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const at = ((event.clientX - box.left) / box.width) * WIDTH;
    const nearest = shown.reduce((best, entry) => (Math.abs(x(entry.day) - at) < Math.abs(x(best.day) - at) ? entry : best));
    setPicked(nearest.day);
  }

  function pickByKey(event: KeyboardEvent) {
    const move = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!move) return;
    event.preventDefault();
    const index = active ? shown.indexOf(active) + move : shown.length - 1;
    setPicked(shown[Math.min(shown.length - 1, Math.max(0, index))]!.day);
  }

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
        tabIndex={0}
        onPointerDown={pickAt}
        onPointerMove={pickAt}
        onPointerLeave={() => setPicked(null)}
        onKeyDown={pickByKey}
        onBlur={() => setPicked(null)}
      >
        <defs>
          <linearGradient id="steel" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style={{ stopColor: 'var(--steel-1)' }} />
            <stop offset=".55" style={{ stopColor: 'var(--steel-2)' }} />
            <stop offset="1" style={{ stopColor: 'var(--steel-3)' }} />
          </linearGradient>
        </defs>
        {lines.map((kg) => (
          <g key={kg}>
            <path d={`M${PLOT.left} ${y(kg)}H${PLOT.right}`} className="chart-grid" />
            <text x={PLOT.left - 8} y={y(kg) + 4.5} textAnchor="end" className="chart-tick">
              {kg}
            </text>
          </g>
        ))}
        {goalKg !== null && (
          <>
            <rect x={PLOT.left} y={y(goalKg) - 3} width={PLOT.right - PLOT.left} height={6} rx={3} fill="url(#steel)" />
            <text x={PLOT.right} y={y(goalKg) - 9} textAnchor="end" className="chart-label">
              Goal {goalKg} kg
            </text>
          </>
        )}
        {active && <path d={`M${x(active.day)} ${PLOT.top}V${PLOT.bottom}`} className="chart-cursor" />}
        {shown.map((entry) => (
          <circle key={entry.day} cx={x(entry.day)} cy={y(entry.kg)} r={3} className="chart-dot" />
        ))}
        {average.length > 1 && (
          <path d={average.map((point, i) => `${i ? 'L' : 'M'}${x(point.day).toFixed(1)} ${y(point.kg).toFixed(1)}`).join('')} className="chart-line" />
        )}
        {last && <circle cx={x(last.day)} cy={y(last.kg)} r={5} className="chart-end" />}
        {active && <circle cx={x(active.day)} cy={y(active.kg)} r={5.5} className="chart-picked" />}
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
