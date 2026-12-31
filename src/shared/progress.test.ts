import { describe, expect, it } from 'vitest';
import { addDays } from './dates';
import { buildHistory } from './history';
import { cameAfter, heaviestSet, overview, seriesOf, standingOf } from './progress';
import type { Entry, Exercise, LoggedSet, Session } from './records';

const START = '2030-01-01';
const press: Exercise = { id: 'press', name: 'Press', measure: 'weight', muscles: { chest: 1, triceps: 0.5 } };
const dips: Exercise = { id: 'dips', name: 'Dips', measure: 'weight', bodyweight: true, muscles: { chest: 1, triceps: 1 } };
const squat: Exercise = { id: 'squat', name: 'Squat', measure: 'weight', muscles: { quads: 1 } };
const raises: Exercise = { id: 'raises', name: 'Raises', measure: 'reps', muscles: { lats: 1 } };
const hold: Exercise = { id: 'hold', name: 'Hold', measure: 'hold', levels: true, skill: 'planche' };
const exercises = new Map([press, dips, squat, raises, hold].map((item) => [item.id, item]));

type Day = [day: number, sets: LoggedSet[], before?: [Exercise, number]];

/** One workout for each line: the day, the sets, and what came before them. */
const pastOf = (exercise: Exercise, days: Day[], more: Partial<Entry> = {}) => {
  const sessions = days.map(([ago, sets, before]): Session => {
    const day = addDays(START, ago);
    const first: Entry[] = before ? [{ id: 'first', exercise: before[0].id, sets: Array.from({ length: before[1] }, () => ({ kg: 20, reps: 8 })) }] : [];
    return { id: day, day, title: 'Test', entries: [...first, { id: exercise.id, exercise: exercise.id, sets, ...more }] };
  });
  return buildHistory(sessions).get(exercise.id) ?? [];
};
const flagOf = (exercise: Exercise, days: Day[]) => {
  const standing = standingOf(pastOf(exercise, days), exercise, exercises, []);
  return standing && [standing.flag, standing.note];
};
const kg = (weight: number, reps: number): LoggedSet[] => [{ kg: weight, reps }];
const reps = (count: number): LoggedSet[] => [{ reps: count }];

describe('the flag of an exercise', () => {
  it('needs two days before it says anything', () => {
    expect(flagOf(press, [[0, kg(40, 8)]])).toEqual(['new', 'First time']);
    expect(flagOf(press, [])).toBeNull();
  });

  it('is up after a new best, and still after one weaker day', () => {
    expect(flagOf(press, [[0, kg(40, 8)], [7, kg(42.5, 8)]])).toEqual(['up', 'Was 40 kg × 8']);
    const standing = standingOf(pastOf(press, [[0, kg(40, 8)], [7, kg(42.5, 8)], [14, kg(40, 7)]]), press, exercises, []);
    expect(standing).toMatchObject({ flag: 'up', set: { kg: 42.5, reps: 8 } });
  });

  it('never calls one bad day down', () => {
    expect(flagOf(press, [[0, kg(40, 8)], [7, kg(40, 8)], [14, kg(40, 4)]])).toEqual(['steady', 'Best 40 kg × 8']);
  });

  it('is down after two days in a row that are more than 5% under', () => {
    expect(flagOf(press, [[0, kg(40, 8)], [7, kg(40, 5)], [14, kg(40, 5)]])).toEqual(['down', 'Was 40 kg × 8, 2 weeks before']);
    expect(flagOf(press, [[0, kg(40, 8)], [7, kg(40, 7)], [14, kg(40, 7)]])).toEqual(['steady', 'Best 40 kg × 8']);
  });

  it('leaves light days out, unless one was the best ever', () => {
    const withLight = (light: LoggedSet[]) => {
      const full = pastOf(press, [[0, kg(40, 8)], [7, kg(40, 8)]]);
      const easy = [14, 21].flatMap((day) => pastOf(press, [[day, light]], { light: true }));
      return standingOf([...easy.reverse(), ...full], press, exercises, []);
    };
    expect(withLight(kg(40, 4))).toMatchObject({ flag: 'steady', note: 'Same as your best' });
    expect(withLight(kg(40, 10))).toMatchObject({ flag: 'up', set: { kg: 40, reps: 10 } });
  });

  it('takes a whole rep, not a share, when there are only a few', () => {
    expect(flagOf(raises, [[0, reps(5)], [7, reps(4)], [14, reps(4)]])?.[0]).toBe('steady');
    expect(flagOf(raises, [[0, reps(5)], [7, reps(3)], [14, reps(3.5)]])?.[0]).toBe('down');
  });

  it('does not punish the first days with more weight', () => {
    expect(flagOf(press, [[0, kg(40, 12)], [7, kg(45, 5)], [14, kg(45, 6)]])?.[0]).toBe('steady');
  });

  it('blames the order when the muscles were already tired', () => {
    const days: Day[] = [[0, kg(40, 10)], [7, kg(40, 6), [dips, 3]], [14, kg(40, 6), [dips, 3]]];
    expect(flagOf(press, days)).toEqual(['steady', 'Best 40 kg × 10, when it came earlier']);
    const other: Day[] = [[0, kg(40, 10)], [7, kg(40, 6), [squat, 3]], [14, kg(40, 6), [squat, 3]]];
    expect(flagOf(press, other)?.[0]).toBe('down');
  });

  it('is stalled after three weeks and three days without a better one', () => {
    const days: Day[] = [[0, kg(40, 8)], [7, kg(40, 8)], [14, kg(40, 8)]];
    expect(flagOf(press, days)).toEqual(['steady', 'Same as your best']);
    expect(flagOf(press, [...days, [21, kg(40, 8)]])).toEqual(['stalled', 'Best 40 kg × 8, no better for 3 weeks']);
  });

  it('calls a drop of long ago stalled, not down', () => {
    const days: Day[] = [[0, kg(60, 8)], [90, kg(50, 8)], [97, kg(50, 8)], [104, kg(50, 8)]];
    expect(flagOf(press, days)).toEqual(['stalled', 'Best 60 kg × 8, no better for 3 months']);
  });

  it('starts again on another machine', () => {
    const past = [...pastOf(press, [[7, kg(30, 8)]], { machine: 'new' }), ...pastOf(press, [[0, kg(60, 8)]], { machine: 'old' })];
    expect(standingOf(past, press, exercises, [])).toMatchObject({ flag: 'new', note: 'First time like this' });
  });

  it('is up when a harder level holds without a band', () => {
    const tuck: LoggedSet[] = [{ level: 'tuck', seconds: 12 }];
    const banded: LoggedSet[] = [{ level: 'tuck', seconds: 12 }, { level: 'advanced-tuck', band: 'green', seconds: 6 }];
    const free: LoggedSet[] = [{ level: 'advanced-tuck', seconds: 4 }];
    expect(flagOf(hold, [[0, tuck], [7, tuck], [14, banded]])?.[0]).toBe('steady');
    expect(flagOf(hold, [[0, tuck], [7, banded], [14, free]])).toEqual(['up', 'New level, advanced tuck']);
  });
});

describe('seriesOf', () => {
  it('keeps levels and bands apart, with what the last workout began with first', () => {
    const past = pastOf(hold, [
      [0, [{ level: 'tuck', seconds: 9 }]],
      [7, [{ level: 'advanced-tuck', seconds: 5 }, { level: 'straddle', band: 'green', seconds: 4 }]],
      [14, [{ level: 'advanced-tuck', seconds: 7 }, { level: 'straddle', band: 'green', seconds: 3 }]],
    ]);
    const series = seriesOf(past, hold, exercises, []);
    expect(series.map(({ shape, points }) => [shape, points.map((point) => point.score)])).toEqual([
      [{ level: 'advanced-tuck' }, [5, 7]],
      [{ level: 'straddle', band: 'green' }, [4, 3]],
      [{ level: 'tuck' }, [9]],
    ]);
    expect(series[0]!.points.map((point) => point.record)).toEqual([false, true]);
  });

  it('knows what came right before', () => {
    const [series] = seriesOf(pastOf(press, [[0, kg(40, 8)], [7, kg(40, 8), [dips, 2]]]), press, exercises, []);
    expect(series!.points.map((point) => cameAfter(point, exercises))).toEqual([null, 'Dips']);
    expect(series!.points.map((point) => point.tired)).toEqual([0, 2]);
  });
});

it('sorts out what is still being trained', () => {
  const session = (day: string, exercise: string): Session => ({ id: day, day, title: 'Test', entries: [{ id: exercise, exercise, sets: kg(40, 8) }] });
  const history = buildHistory([session('2030-01-01', 'squat'), session('2030-03-01', 'press'), session('2030-03-02', 'dips'), session('2030-03-03', 'gone')]);
  const { now, older } = overview(history, exercises, [], '2030-03-10');
  expect(now.map((item) => item.exercise.id)).toEqual(['dips', 'press']);
  expect(older.map((item) => item.exercise.id)).toEqual(['squat']);
});

it('finds the heaviest set, which need not be the best one', () => {
  const [series] = seriesOf(pastOf(press, [[0, kg(50, 2)], [7, [...kg(40, 12), ...kg(50, 3)]], [14, kg(60, 0)]]), press, exercises, []);
  expect(heaviestSet(series!.points)).toEqual({ day: addDays(START, 7), set: { kg: 50, reps: 3 } });
  expect(heaviestSet([])).toBeNull();
});
