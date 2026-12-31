import { describe, expect, it } from 'vitest';
import { buildHistory } from './history';
import type { Exercise, Goal, LoggedSet, Session } from './records';
import { levelRows } from './skills';

const hold: Exercise = { id: 'hold', name: 'Planche hold', measure: 'hold', levels: true, skill: 'planche' };
const pulls: Exercise = { id: 'pulls', name: 'Lever pull-ups', measure: 'reps', levels: true, skill: 'front-lever' };
const raises: Exercise = { id: 'raises', name: 'Lever raises', measure: 'reps', bent: true, skill: 'front-lever' };
const pushUps: Exercise = { id: 'push-ups', name: 'Handstand push-ups', measure: 'reps', skill: 'planche' };
const exercises = new Map([hold, pulls, raises, pushUps].map((item) => [item.id, item]));
const bands = [
  { id: 'gray', name: 'Gray', color: '#c9c9c9' },
  { id: 'green', name: 'Green', color: '#7bc67b' },
];

const historyOf = (exercise: Exercise, days: LoggedSet[][], goal?: Goal) =>
  buildHistory(
    days.map((sets, index): Session => {
      const day = `2030-01-0${index + 1}`;
      return { id: day, day, title: 'Test', entries: [{ id: exercise.id, exercise: exercise.id, sets, ...(goal && { goal }) }] };
    }),
  );

describe('levelRows', () => {
  it('goes from full down to tuck, with the best at each level and band', () => {
    const history = historyOf(hold, [
      [{ level: 'tuck', seconds: 20 }, { level: 'super-tuck', band: 'green', seconds: 6 }],
      [{ level: 'advanced-tuck', seconds: 8 }, { level: 'super-tuck', band: 'green', seconds: 5 }, { level: 'super-tuck', band: 'gray', seconds: 3 }],
      [{ level: 'advanced-tuck', seconds: 6 }],
    ]);
    const rows = levelRows('planche', history, exercises, bands);
    expect(rows.map((row) => row.level)).toEqual(['full', 'half-lay', 'straddle', 'super-tuck', 'advanced-tuck', 'tuck']);
    expect(rows.map((row) => row.bests.map(({ text, band, day }) => [text, band, day]))).toEqual([
      [],
      [],
      [],
      [
        ['3 s', 'Gray', '2030-01-02'],
        ['6 s', 'Green', '2030-01-01'],
      ],
      [['8 s', undefined, '2030-01-02']],
      [['20 s', undefined, '2030-01-01']],
    ]);
    expect(rows.filter((row) => row.now.length > 0).map((row) => row.level)).toEqual(['advanced-tuck']);
  });

  it('reads straight reps as full and bent ones as half lay', () => {
    const rows = levelRows('front-lever', historyOf(raises, [[{ reps: 5, bent: 2 }, { reps: 0, bent: 4 }]]), exercises, bands);
    expect(rows.slice(0, 2).map((row) => row.bests.map((best) => best.text))).toEqual([['5 reps'], ['4 reps']]);
    expect(rows[0]!.now).toEqual([raises]);
  });

  it('leaves out skills without levels', () => {
    expect(levelRows('planche', historyOf(pushUps, [[{ reps: 5 }]]), exercises, bands).every((row) => row.bests.length === 0)).toBe(true);
  });
});
