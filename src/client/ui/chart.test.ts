import { expect, it } from 'vitest';
import { chartScale, PLOT } from './chart';

it('picks round grid lines that hold every value', () => {
  expect(chartScale([69.4, 70.2])).toMatchObject({ min: 69, max: 71, lines: [69, 70, 71] });
  expect(chartScale([70])).toMatchObject({ min: 70, max: 71, lines: [70, 71] });
  expect(chartScale([61, 72])).toMatchObject({ min: 60, max: 75, lines: [60, 65, 70, 75] });
  const wide = chartScale([30, 249]);
  expect(wide.lines.length).toBeLessThanOrEqual(6);
  expect(wide.min).toBeLessThanOrEqual(30);
  expect(wide.max).toBeGreaterThanOrEqual(249);
});

it('puts the lowest line at the bottom and the highest at the top', () => {
  const { y } = chartScale([69.4, 70.2]);
  expect([y(69), y(70), y(71)]).toEqual([PLOT.bottom, (PLOT.bottom + PLOT.top) / 2, PLOT.top]);
});
