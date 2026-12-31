import type { KeyboardEvent, PointerEvent } from 'react';
import type { Day } from '@/shared/dates';

/** The parts every chart is made of. */

export const WIDTH = 350;
export const HEIGHT = 232;
export const PLOT = { left: 32, right: 342, top: 20, bottom: 200 };

export type Scale = { min: number; max: number; lines: number[]; y: (value: number) => number };

/** Whole-number grid lines around the values: at most six, and never closer than 1. */
export function chartScale(values: readonly number[]): Scale {
  const low = Math.min(...values);
  const high = Math.max(...values);
  const step = [1, 2, 5, 10, 20, 50].find((size) => Math.ceil(high / size) - Math.floor(low / size) <= 5) ?? 100;
  const min = Math.floor(low / step) * step;
  const max = Math.max(Math.ceil(high / step) * step, min + step);
  const lines = Array.from({ length: Math.round((max - min) / step) + 1 }, (_, index) => min + index * step);
  return { min, max, lines, y: (value) => PLOT.bottom - ((value - min) / (max - min)) * (PLOT.bottom - PLOT.top) };
}

export function Grid({ scale: { lines, y } }: { scale: Scale }) {
  return lines.map((value) => (
    <g key={value}>
      <path d={`M${PLOT.left} ${y(value)}H${PLOT.right}`} className="chart-grid" />
      <text x={PLOT.left - 8} y={y(value) + 4.5} textAnchor="end" className="chart-tick">
        {value}
      </text>
    </g>
  ));
}

/** The bar to get over: a goal or a record. */
export function SteelBar({ y, label, atLeft = false }: { y: number; label: string; atLeft?: boolean }) {
  return (
    <>
      <defs>
        <linearGradient id="steel" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: 'var(--steel-1)' }} />
          <stop offset=".55" style={{ stopColor: 'var(--steel-2)' }} />
          <stop offset="1" style={{ stopColor: 'var(--steel-3)' }} />
        </linearGradient>
      </defs>
      <rect x={PLOT.left} y={y - 3} width={PLOT.right - PLOT.left} height={6} rx={3} fill="url(#steel)" />
      <text x={atLeft ? PLOT.left : PLOT.right} y={y - 10} textAnchor={atLeft ? 'start' : 'end'} className="chart-label">
        {label}
      </text>
    </>
  );
}

export const lineThrough = (points: readonly (readonly [number, number])[]): string =>
  points.map(([x, y], index) => `${index ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');

/** Sliding a finger over the chart picks the nearest day, the arrow keys step through them. */
export function pickingFor(points: readonly { day: Day; x: number }[], picked: Day | null, onPick: (day: Day) => void) {
  function pickAt(event: PointerEvent<SVGSVGElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const at = ((event.clientX - box.left) / box.width) * WIDTH;
    onPick(points.reduce((best, point) => (Math.abs(point.x - at) < Math.abs(best.x - at) ? point : best)).day);
  }

  function pickByKey(event: KeyboardEvent) {
    const move = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!move) return;
    event.preventDefault();
    const at = points.findIndex((point) => point.day === picked);
    const index = at < 0 ? points.length - 1 : at + move;
    onPick(points[Math.min(points.length - 1, Math.max(0, index))]!.day);
  }

  return { tabIndex: 0, onPointerDown: pickAt, onPointerMove: pickAt, onKeyDown: pickByKey };
}
