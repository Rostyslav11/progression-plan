import { daysBetween, formatShortWithYear, type Day } from '@/shared/dates';
import { chartScale, Grid, HEIGHT, lineThrough, PLOT, SteelBar, pickingFor, WIDTH } from './chart';

export type TrendPoint = { day: Day; value: number };

type Props = {
  points: readonly TrendPoint[];
  /** The best ever, also when it was before the first point. */
  record: { value: number; label: string };
  /** Days on which the plan changed. */
  marks: readonly { day: Day; text: string }[];
  picked: Day;
  onPick: (day: Day) => void;
  today: Day;
  summary: string;
};

/** The best set of each day, under the record as the bar to get over. */
export function TrendChart({ points, record, marks, picked, onPick, today, summary }: Props) {
  const scale = chartScale([...points.map((point) => point.value), record.value]);
  const { y } = scale;
  const first = points[0]!.day;
  const last = points.at(-1)!.day;
  const span = Math.max(daysBetween(first, last), 1);
  const left = PLOT.left + 8;
  const right = PLOT.right - 8;
  // One day alone stands at the end, where the next ones will follow it.
  const x = (day: Day) => (first === last ? right : left + (daysBetween(first, day) / span) * (right - left));
  const picking = pickingFor(points.map(({ day }) => ({ day, x: x(day) })), picked, onPick);
  // The name of the bar goes where the newest point is not in its way.
  const isLastHigh = PLOT.bottom - y(points.at(-1)!.value) > (PLOT.bottom - y(record.value)) * 0.8;
  const active = points.find((point) => point.day === picked);
  const shownMarks = marks.filter((mark) => mark.day > first && mark.day <= last);

  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={summary} {...picking}>
        <Grid scale={scale} />
        {shownMarks.map(({ day, text }) => (
          <g key={day + text}>
            <path d={`M${x(day)} ${PLOT.top}V${PLOT.bottom}`} className="chart-mark" />
            <text x={x(day) - 5} y={PLOT.bottom - 8} textAnchor="end" className="chart-tick">
              {text}
            </text>
          </g>
        ))}
        {active && <path d={`M${x(active.day)} ${PLOT.top}V${PLOT.bottom}`} className="chart-cursor" />}
        <SteelBar y={y(record.value)} label={record.label} atLeft={isLastHigh} />
        <path d={lineThrough(points.map((point) => [x(point.day), y(point.value)]))} className="chart-line" />
        {points.length <= 40 && points.map((point) => <circle key={point.day} cx={x(point.day)} cy={y(point.value)} r={3.5} className="chart-end" />)}
        {active && <circle cx={x(active.day)} cy={y(active.value)} r={6} className="chart-picked" />}
        {first !== last && (
          <text x={PLOT.left} y={HEIGHT - 6} className="chart-tick">
            {formatShortWithYear(first, today)}
          </text>
        )}
        <text x={PLOT.right} y={HEIGHT - 6} textAnchor="end" className="chart-tick">
          {formatShortWithYear(last, today)}
        </text>
      </svg>
    </figure>
  );
}
