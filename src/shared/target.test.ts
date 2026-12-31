import { describe, expect, it } from 'vitest';
import { buildHistory } from './history';
import type { Entry, Exercise, Goal, LoggedSet, Session } from './records';
import { defaultGoal, draftSet, targetKg, type Setting } from './target';

const lift: Exercise = { id: 'lift', name: 'Lift', measure: 'weight' };
const hold: Exercise = { id: 'hold', name: 'Hold', measure: 'hold', levels: true };
const goal: Goal = { sets: 2, from: 5, to: 8 };

const day = (date: string, exercise: Exercise, sets: LoggedSet[], more: Partial<Entry> = {}): Session => ({
  id: date,
  day: date,
  title: 'Test',
  entries: [{ id: 'e', exercise: exercise.id, sets, ...more }],
});

function setting(exercise: Exercise, earlier: Session[], entry: Partial<Entry> = {}, more: Partial<Setting> = {}): Setting {
  return {
    exercise,
    entry: { id: 'e', exercise: exercise.id, sets: [], goal, ...entry },
    past: buildHistory(earlier).get(exercise.id) ?? [],
    day: '2030-02-01',
    gym: undefined,
    weights: [],
    bands: [],
    ...more,
  };
}

describe('today’s weight', () => {
  it('stays until both sets reach the top of the range', () => {
    const past = [day('2030-01-25', lift, [{ kg: 60, reps: 8 }, { kg: 60, reps: 7.6 }])];
    expect(targetKg(setting(lift, past))).toEqual({ kg: 60, up: false });
  });

  it('goes up one step once both did', () => {
    const past = [day('2030-01-25', lift, [{ kg: 60, reps: 8 }, { kg: 60, reps: 8 }])];
    expect(targetKg(setting(lift, past))).toEqual({ kg: 62.5, up: true });
    expect(targetKg(setting({ ...lift, step: 5 }, past))).toEqual({ kg: 65, up: true });
  });

  it('is not pulled down by a lighter set', () => {
    const past = [day('2030-01-25', lift, [{ kg: 40, reps: 13 }, { kg: 50, reps: 8 }])];
    expect(targetKg(setting(lift, past)).kg).toBe(50);
  });

  it('is not pulled up by one try that was too heavy', () => {
    const past = [day('2030-01-25', lift, [{ kg: 60, reps: 2 }, { kg: 55, reps: 9 }, { kg: 55, reps: 7 }])];
    expect(targetKg(setting(lift, past)).kg).toBe(55);
  });

  it('does not go up after a light week with fewer sets', () => {
    const past = [day('2030-01-25', lift, [{ kg: 60, reps: 8 }], { goal: { sets: 1, from: 5, to: 8 } })];
    expect(targetKg(setting(lift, past)).up).toBe(false);
  });

  it('keeps the weight on a light day, whatever the last one earned', () => {
    const past = [day('2030-01-25', lift, [{ kg: 60, reps: 8 }, { kg: 60, reps: 8 }])];
    expect(targetKg(setting(lift, past, { light: true }))).toEqual({ kg: 60, up: false });
  });

  it('starts from the plan when there is no history, and is open without one', () => {
    expect(targetKg(setting(lift, [], { goal: { ...goal, kg: 40 } })).kg).toBe(40);
    expect(targetKg(setting(lift, [])).kg).toBeUndefined();
  });
});

describe('the next set of a lift', () => {
  const past = [day('2030-01-25', lift, [{ kg: 60, reps: 7.6 }, { kg: 60, reps: 6 }])];

  it('opens with the same set of last time', () => {
    expect(draftSet(setting(lift, past))).toEqual({ kg: 60, reps: 7.6 });
    expect(draftSet(setting(lift, past, { sets: [{ kg: 60, reps: 8 }] }))).toEqual({ kg: 60, reps: 6 });
  });

  it('keeps the weight that was just used', () => {
    expect(draftSet(setting(lift, past, { sets: [{ kg: 65, reps: 5 }] }))).toEqual({ kg: 65, reps: 5 });
  });

  it('does not count a warm-up as the first set', () => {
    expect(draftSet(setting(lift, past, { sets: [{ kg: 30, reps: 10, warmup: true }] }))).toEqual({ kg: 60, reps: 7.6 });
  });

  it('starts at the bottom of the range at a new weight', () => {
    const both = [day('2030-01-25', lift, [{ kg: 60, reps: 8 }, { kg: 60, reps: 8 }])];
    expect(draftSet(setting(lift, both))).toEqual({ kg: 62.5, reps: 5 });
    expect(draftSet(setting(lift, []))).toEqual({ reps: 5 });
  });
});

describe('the next set of a skill', () => {
  const holds: Goal = { sets: 3, from: 6, to: 6 };
  const lastTime = [day('2030-01-25', hold, [{ level: 'advanced-tuck', seconds: 9 }])];

  it('opens at the level of last time with the planned seconds', () => {
    expect(draftSet(setting(hold, lastTime, { goal: holds }))).toEqual({ level: 'advanced-tuck', seconds: 6 });
    expect(draftSet(setting(hold, [], { goal: holds })).level).toBe('tuck');
  });

  it('puts the band on after the planned free holds, one level harder', () => {
    const bands = [{ id: 'thin', name: 'Thin', color: '#aaaaaa' }];
    const planned = { ...holds, bandAfter: 2, levelUp: 1 };
    const free = { level: 'advanced-tuck', seconds: 6 } as const;
    expect(draftSet(setting(hold, lastTime, { goal: planned, sets: [free] }, { bands }))).toEqual(free);
    expect(draftSet(setting(hold, lastTime, { goal: planned, sets: [free, free] }, { bands }))).toEqual({ level: 'super-tuck', band: 'thin', seconds: 6 });
  });

  it('remembers the band used last, and keeps it on', () => {
    const banded = [day('2030-01-25', hold, [{ level: 'tuck', seconds: 9 }, { level: 'tuck', band: 'thick', seconds: 9 }])];
    const planned = { ...holds, bandAfter: 1 };
    const first = draftSet(setting(hold, banded, { goal: planned, sets: [{ level: 'tuck', seconds: 6 }] }));
    expect(first).toEqual({ level: 'tuck', band: 'thick', seconds: 6 });
    expect(draftSet(setting(hold, banded, { goal: planned, sets: [{ level: 'tuck', seconds: 6 }, { ...first, level: 'full' }] }))).toEqual({
      level: 'full',
      band: 'thick',
      seconds: 6,
    });
  });

  it('changes sides on one-arm work', () => {
    const oneArm: Exercise = { id: 'one-arm', name: 'One arm', measure: 'hold', eachSide: true };
    const minutes: Goal = { sets: 0, from: 0, to: 0, minutes: 10 };
    const past = [day('2030-01-25', oneArm, [{ side: 'left', seconds: 3 }, { side: 'right', seconds: 5 }])];
    expect(draftSet(setting(oneArm, past, { goal: minutes }))).toEqual({ side: 'left', seconds: 3 });
    expect(draftSet(setting(oneArm, past, { goal: minutes, sets: [{ side: 'left', seconds: 2 }] }))).toEqual({ side: 'right', seconds: 5 });
  });

  it('opens raises with both parts of last time', () => {
    const raises: Exercise = { id: 'raises', name: 'Raises', measure: 'reps', bent: true };
    expect(draftSet(setting(raises, [day('2030-01-25', raises, [{ reps: 4, bent: 2 }])]))).toEqual({ reps: 4, bent: 2 });
    expect(draftSet(setting(raises, [], { goal: { sets: 2, from: 3, to: 4 } }))).toEqual({ reps: 4, bent: 0 });
  });

  it('opens plain reps with last time’s number', () => {
    const plain: Exercise = { id: 'plain', name: 'Plain', measure: 'reps' };
    expect(draftSet(setting(plain, [day('2030-01-25', plain, [{ reps: 3.6 }])]))).toEqual({ reps: 3.6 });
    expect(draftSet(setting(plain, []))).toEqual({ reps: 5 });
  });
});

it('gives an exercise without a plan a sensible first goal', () => {
  expect(defaultGoal(lift)).toEqual({ sets: 2, from: 5, to: 8 });
  expect(defaultGoal(hold)).toEqual({ sets: 3, from: 5, to: 6 });
});
