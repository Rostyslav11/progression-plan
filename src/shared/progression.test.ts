import { describe, expect, it } from 'vitest';
import { buildHistory } from './history';
import { goalsMove, isLightWeek, moveUps, nextLevel, weekGoals } from './progression';
import type { Exercise, Goal, LoggedSet, Plan, Session } from './records';
import type { Setting } from './target';

const hold: Exercise = { id: 'hold', name: 'Hold', measure: 'hold', levels: true, skill: 'planche' };
const raises: Exercise = { id: 'raises', name: 'Raises', measure: 'reps', bent: true, path: ['Slow', 'With a pause'] };
const press: Exercise = { id: 'press', name: 'Press', measure: 'weight', step: 2 };

const plan: Plan = {
  name: 'Made up',
  start: '2030-01-07',
  weeks: 4,
  days: [
    { weekday: 1, title: 'One', items: [{ exercise: 'hold', sets: [4, 6, 3, 6], from: [5, 6, 5, 8], to: [5, 6, 5, 8] }] },
    { weekday: 5, title: 'Two', items: [{ exercise: 'hold', sets: [2, 2, 1, 2], from: [4], to: [4] }, { exercise: 'press', sets: [2, 2, 1, 2], from: [5], to: [8] }] },
  ],
};

const settingFor = (exercise: Exercise, days: LoggedSet[][], today: LoggedSet[] = []): Setting => {
  const sessions = days.map((sets, index): Session => {
    const day = `2030-01-0${index + 1}`;
    return { id: day, day, title: 'Test', entries: [{ id: exercise.id, exercise: exercise.id, sets }] };
  });
  const past = buildHistory(sessions).get(exercise.id) ?? [];
  return { exercise, entry: { id: exercise.id, exercise: exercise.id, sets: today }, past, day: '2030-01-20', gym: undefined, weights: [], bands: [] };
};

describe('the weeks of a plan', () => {
  it('lists the goals of this weekday, or of the first day that has it', () => {
    expect(weekGoals(plan, 1, 'hold').map(({ goal, light }) => [goal.sets, goal.to, light])).toEqual([
      [4, 5, false],
      [6, 6, false],
      [3, 5, true],
      [6, 8, false],
    ]);
    expect(weekGoals(plan, 5, 'hold')[0]!.goal.sets).toBe(2);
    expect(weekGoals(plan, 3, 'hold')[0]!.goal.sets).toBe(4);
    expect(weekGoals(plan, 1, 'gone')).toEqual([]);
  });

  it('knows which are light, and whether the target moves', () => {
    expect([1, 2, 3, 4].map((week) => isLightWeek(plan, week))).toEqual([false, false, true, false]);
    expect(goalsMove(weekGoals(plan, 1, 'hold'))).toBe(true);
    expect(goalsMove(weekGoals(plan, 5, 'press'))).toBe(false);
  });
});

it('never suggests straddle', () => {
  expect(nextLevel('tuck')).toBe('advanced-tuck');
  expect(nextLevel('super-tuck')).toBe('half-lay');
  expect(nextLevel('full')).toBeNull();
});

describe('moveUps', () => {
  const goal: Goal = { sets: 3, from: 6, to: 6, bandAfter: 2, levelUp: 1 };
  const weeks = weekGoals(plan, 1, 'hold');
  const tuck = (seconds: number): LoggedSet => ({ level: 'tuck', seconds });
  const banded = (seconds: number): LoggedSet => ({ level: 'advanced-tuck', band: 'green', seconds });

  it('asks for the hardest week of the plan, with and without the band', () => {
    expect(moveUps(settingFor(hold, [[tuck(8), tuck(7), banded(8)]]), goal, weeks)).toEqual([
      { when: 'both sets reach 8 s without a band', next: 'Advanced tuck without a band', ready: false },
      { when: 'the set reaches 8 s with the band', next: 'A lighter band, then none', ready: true },
    ]);
  });

  it('is ready once every set of the latest workout got there', () => {
    const [free] = moveUps(settingFor(hold, [[tuck(8), tuck(9)]]), goal, weeks);
    expect(free?.ready).toBe(true);
    expect(moveUps(settingFor(hold, [[tuck(8)]]), goal, weeks)[0]?.ready).toBe(false);
    expect(moveUps(settingFor(hold, [[tuck(8), tuck(9)]], [tuck(4), tuck(3)]), goal, weeks)[0]?.ready).toBe(false);
  });

  it('asks for ten seconds when there is no plan', () => {
    const [free] = moveUps(settingFor(hold, [[tuck(10)]]), { sets: 1, from: 5, to: 6 }, []);
    expect(free).toMatchObject({ when: 'the set reaches 10 s without a band', ready: true });
  });

  it('has nothing after the last level or the last step', () => {
    expect(moveUps(settingFor(hold, [[{ level: 'full', seconds: 10 }]]), { sets: 1, from: 5, to: 6 }, [])).toEqual([]);
    const reps: Goal = { sets: 3, from: 4, to: 5 };
    expect(moveUps(settingFor(raises, [[{ reps: 5 }]]), reps, [])).toEqual([{ when: 'all 3 sets reach 5 reps', next: 'With a pause', ready: false }]);
    expect(moveUps(settingFor({ ...raises, pathAt: 1 }, []), reps, [])).toEqual([]);
    expect(moveUps(settingFor(raises, []), { ...reps, sets: 0 }, [])).toEqual([]);
  });

  it('names the next weight, once there is one', () => {
    const lift: Goal = { sets: 2, from: 5, to: 8 };
    expect(moveUps(settingFor(press, [[{ kg: 40, reps: 7 }]]), lift, [])).toEqual([{ when: 'both sets reach 8 reps at 40 kg', next: '42 kg', ready: false }]);
    expect(moveUps(settingFor(press, []), lift, [])[0]?.next).toBe('one step more weight');
  });
});
