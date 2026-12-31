import { expect, it } from 'vitest';
import { weightScale } from './weight-chart';

it('picks round grid lines that hold every value', () => {
  expect(weightScale([69.4, 70.2])).toEqual({ min: 69, max: 71, lines: [69, 70, 71] });
  expect(weightScale([70])).toEqual({ min: 70, max: 71, lines: [70, 71] });
  expect(weightScale([61, 72])).toEqual({ min: 60, max: 75, lines: [60, 65, 70, 75] });
  const wide = weightScale([30, 249]);
  expect(wide.lines.length).toBeLessThanOrEqual(6);
  expect(wide.min).toBeLessThanOrEqual(30);
  expect(wide.max).toBeGreaterThanOrEqual(249);
});
