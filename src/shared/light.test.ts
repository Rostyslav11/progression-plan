import { describe, expect, it } from 'vitest';
import { areaOf } from './areas';
import { addDays, type Day } from './dates';
import { buildHistory } from './history';
import { easier } from './levels';
import { goalsOn, lighter, lightId, lightOn, lightReasons, plannedLightWeek, refit, setsBetween } from './light';
import type { Entry, Exercise, Light, LoggedSet, Plan, Session } from './records';
import { newSession, planDayOn } from './workout';

const MONDAY = '2030-01-07';
const HOLD: Exercise = { id: 'hold', name: 'Planche hold', measure: 'hold', skill: 'planche', levels: true, muscles: { 'front-delts': 1 } };
const SQUAT: Exercise = { id: 'squat', name: 'Squat', measure: 'weight', muscles: { quads: 1, 'lower-back': 0.5 } };
const PRESS: Exercise = { id: 'leg-press', name: 'Leg press', measure: 'weight', muscles: { quads: 1 } };
const BENCH: Exercise = { id: 'bench', name: 'Bench press', measure: 'weight', muscles: { chest: 1 } };
const exercises = new Map([HOLD, SQUAT, PRESS, BENCH].map((item) => [item.id, item]));

/** Four weeks, the last one light. The same on Monday and Thursday. */
const PLAN: Plan = {
  name: 'Made up',
  start: MONDAY,
  weeks: 4,
  days: [1, 4].map((weekday) => ({
    weekday,
    title: 'All',
    items: [
      { exercise: 'hold', sets: [4, 4, 5, 2], from: [6], to: [6], bandAfter: 2, levelUp: 1 },
      { exercise: 'squat', sets: [3, 3, 3, 1], from: [5], to: [8] },
      { exercise: 'bench', sets: [2, 2, 2, 1], from: [5], to: [8] },
    ],
  })),
};
const WEEK_4 = addDays(MONDAY, 21);

const light = (from: Day, more: Partial<Light> = {}): Light => ({ from, days: 7, areas: ['legs'], answer: 'light', ...more });
const done = (exercise: string, sets: LoggedSet[], more: Partial<Entry> = {}): Entry => ({ id: exercise, exercise, sets, ...more });
const session = (day: Day, entries: Entry[], more: Partial<Session> = {}): Session => ({ id: day, day, title: 'All', entries, ...more });
const known = (answers: Light[] = [], sessions: Session[] = [], plan: Plan | null = PLAN) => ({ plan, answers, exercises, history: buildHistory(sessions) });
const goals = (day: Day, answers: Light[] = [], sessions: Session[] = []) => {
  const goalOf = goalsOn(known(answers, sessions), day);
  return Object.fromEntries(planDayOn(PLAN, day)!.items.map((item) => [item.exercise, goalOf(item)]));
};

describe('parts of the training', () => {
  it('goes by the skill first, then by the muscles', () => {
    expect([HOLD, SQUAT, BENCH].map(areaOf)).toEqual(['skills', 'legs', 'upper']);
    expect(areaOf({})).toBe('upper');
  });
});

describe('a light day', () => {
  it('halves the sets and keeps the reps, for the chosen part only', () => {
    const { squat, bench } = goals(MONDAY, [light(MONDAY)]);
    expect(squat).toEqual({ goal: { sets: 2, from: 5, to: 8 }, light: true });
    expect(bench).toEqual({ goal: { sets: 2, from: 5, to: 8 }, light: false });
    expect(goals(addDays(MONDAY, 3), [light(MONDAY, { days: 3 })])['squat']!.light).toBe(false);
  });

  it('holds one level easier than on the last full day, without a band', () => {
    const full = session(addDays(MONDAY, -4), [done('hold', [{ seconds: 6, level: 'super-tuck' }])]);
    const easy = session(addDays(MONDAY, -1), [done('hold', [{ seconds: 6, level: 'advanced-tuck' }], { light: true })]);
    const { hold } = goals(MONDAY, [light(MONDAY, { areas: ['skills'] })], [full, easy]);
    expect(hold!.goal).toEqual({ sets: 2, from: 6, to: 6, level: 'advanced-tuck' });
    // Straddle is no step on the way, and nothing is easier than a tuck.
    expect([easier('half-lay'), easier('tuck')]).toEqual(['super-tuck', 'tuck']);
  });

  it('halves the minutes of practice too', () => {
    expect(lighter({ sets: 0, from: 0, to: 0, minutes: 9, kg: 20 }, BENCH, new Map())).toEqual({ sets: 0, from: 0, to: 0, minutes: 5, kg: 20 });
  });

  it('leaves the week that the plan keeps light as it is, unless it is to be trained in full', () => {
    expect(goals(WEEK_4)['hold']).toMatchObject({ goal: { sets: 2 }, light: true });
    expect(goals(WEEK_4, [light(WEEK_4, { areas: ['skills'] })])['hold']).toMatchObject({ goal: { sets: 2 }, light: true });
    expect(goals(WEEK_4, [light(WEEK_4, { areas: ['skills'], answer: 'usual' })])['hold']).toMatchObject({ goal: { sets: 5 }, light: false });
    expect(lightOn(PLAN, [light(WEEK_4, { areas: ['skills'], answer: 'usual' })], WEEK_4)).toEqual(['legs', 'upper']);
  });

  it('knows no light days without a plan or for an exercise that is gone', () => {
    const item = { exercise: 'gone', sets: [3], from: [5], to: [8] };
    expect(goalsOn(known([light(MONDAY)]), MONDAY)(item)).toEqual({ goal: { sets: 3, from: 5, to: 8 }, light: false });
    expect(goalsOn(known([], [], null), MONDAY)({ ...item, exercise: 'squat' }).light).toBe(false);
  });

  it('is one answer when given twice', () => {
    expect(lightId(light(MONDAY))).toBe('light-2030-01-07-legs');
    expect(lightId(light(MONDAY, { days: 1 }))).toBe(lightId(light(MONDAY)));
  });
});

describe('a workout that is already on the phone', () => {
  const start = (answers: Light[] = []) =>
    newSession({ day: MONDAY, planDay: planDayOn(PLAN, MONDAY), week: 1, history: new Map(), gym: undefined, goalOf: goalsOn(known(answers), MONDAY) });
  const entryOf = (from: Session, id: string) => from.entries.find((entry) => entry.id === id)!;

  it('gets fewer sets where nothing is logged yet, and gets them back', () => {
    const started = { ...start(), entries: start().entries.map((entry) => (entry.id === 'hold' ? { ...entry, sets: [{ seconds: 6 }] } : entry)) };
    const answers = [light(MONDAY, { areas: ['legs', 'upper', 'skills'] })];
    const easy = refit(started, known(answers));
    expect(entryOf(easy, 'hold')).toEqual(entryOf(started, 'hold'));
    expect(entryOf(easy, 'squat')).toMatchObject({ goal: { sets: 2 }, light: true });
    expect(refit(easy, known(answers))).toBe(easy);
    const back = refit(easy, known());
    expect(entryOf(back, 'squat')).toEqual(entryOf(start(), 'squat'));
  });

  it('does the same for an exercise that is not in the plan', () => {
    const added = session(MONDAY, [done('leg-press', [], { goal: { sets: 4, from: 8, to: 10 } })]);
    const easy = refit(added, known([light(MONDAY)]));
    expect(easy.entries[0]).toMatchObject({ goal: { sets: 2, from: 8, to: 10 }, light: true });
    expect(refit(easy, known()).entries[0]).toEqual({ id: 'leg-press', exercise: 'leg-press', sets: [], goal: { sets: 2, from: 5, to: 8 } });
  });

  it('leaves a finished one alone', () => {
    const over = { ...start(), finished: true as const };
    expect(refit(over, known([light(MONDAY)]))).toBe(over);
  });
});

describe('what it comes to', () => {
  it('counts the sets of these days, in full and light', () => {
    expect(setsBetween(known(), light(MONDAY))).toEqual({ full: 6, light: 4 });
    expect(setsBetween(known(), light(MONDAY, { days: 1, areas: ['legs', 'upper', 'skills'] }))).toEqual({ full: 9, light: 5 });
    expect(setsBetween(known([], [], null), light(MONDAY))).toEqual({ full: 0, light: 0 });
  });

  it('finds the next light week of the plan', () => {
    expect(plannedLightWeek(PLAN, MONDAY)).toEqual({ week: 4, monday: WEEK_4 });
    expect(plannedLightWeek(PLAN, addDays(WEEK_4, 2))).toEqual({ week: 4, monday: WEEK_4 });
    expect(plannedLightWeek({ ...PLAN, weeks: 3 }, MONDAY)).toBeNull();
    expect(plannedLightWeek(null, MONDAY)).toBeNull();
  });
});

describe('when to offer one', () => {
  const ask = (sessions: Session[], today: Day, answers: Light[] = [], plan: Plan | null = null) =>
    lightReasons({ ...known(answers, sessions, plan), sessions, weights: [], today });
  const day = (index: number) => addDays(MONDAY, index);
  const NO_PAIN = { elbows: 0, wrists: 0, shoulders: 0 };

  /** A best day, then two bad ones in a row. */
  const falling = (exercise: string) => [100, 100, 80, 80].map((kg, index) => session(day(index * 3), [done(exercise, [{ kg, reps: 5 }])], { id: `${exercise}-${index}` }));

  it('does when two exercises for the same part go down', () => {
    const both = [...falling('squat'), ...falling('leg-press')];
    expect(ask(both, day(10))).toEqual([{ area: 'legs', text: expect.stringMatching(/^(Leg press and Squat|Squat and Leg press) went down$/) }]);
    expect(ask(falling('squat'), day(10))).toEqual([]);
    expect(ask([...falling('squat'), ...falling('bench')], day(10))).toEqual([]);
  });

  it('does when the same joint hurts in two workouts in a row', () => {
    const sore = (index: number, elbows: number) => session(day(index), [done('hold', [{ seconds: 5 }])], { pain: { ...NO_PAIN, elbows } });
    expect(ask([sore(0, 1), sore(2, 2)], day(3))).toEqual([{ area: 'skills', text: 'Elbows hurt in two workouts in a row' }]);
    expect(ask([sore(0, 1), sore(2, 0)], day(3))).toEqual([]);
    expect(ask([sore(0, 1), sore(2, 2)], day(30))).toEqual([]);
  });

  /** Weeks with this many sets of squats, the last one right before `day(7 * weeks.length)`. */
  const weeks = (sets: number[], more: Partial<Session> = {}) =>
    sets.map((count, index) => session(day(index * 7), count ? [done('squat', Array.from({ length: count }, () => ({ kg: 50 + index, reps: 5 })))] : [], more));

  it('does after five hard weeks', () => {
    expect(ask(weeks([6, 6, 6, 6]), day(28))).toEqual([]);
    expect(ask(weeks([6, 6, 6, 6, 6]), day(35))).toEqual([{ area: 'legs', text: '5 hard weeks in a row' }]);
    expect(ask(weeks([6, 6, 6, 3, 6, 6]), day(42))).toEqual([]);
    expect(ask(weeks([6, 6, 6, 6, 6], { estimated: true }), day(35))).toEqual([]);
  });

  it('waits when the plan has a light week coming up, or one is chosen or just over', () => {
    const hard = weeks([6, 6, 6, 6, 6, 6]);
    const soon: Plan = { ...PLAN, start: day(28) };
    expect(ask(hard, day(42), [], { ...soon, start: day(49) })).toHaveLength(1);
    expect(ask(hard, day(42), [], soon)).toEqual([]);
    expect(ask(hard, day(42), [light(day(44))])).toEqual([]);
    expect(ask([...falling('squat'), ...falling('leg-press')], day(10), [light(day(6), { days: 2 })])).toEqual([]);
  });

  it('comes back a week after "Not now"', () => {
    const hard = weeks([6, 6, 6, 6, 6, 6, 6]);
    const later = light(day(42), { answer: 'later' });
    expect(ask(hard, day(48), [later])).toEqual([]);
    expect(ask(hard, day(49), [later])).toHaveLength(1);
  });

  it('names at most three', () => {
    const more = ['a', 'b', 'c', 'd'].map((id): Exercise => ({ id, name: id.toUpperCase(), measure: 'weight', muscles: { quads: 1 } }));
    const all = new Map(more.map((item) => [item.id, item]));
    const texts = (count: number) => {
      const sessions = more.slice(0, count).flatMap(({ id }) => falling(id));
      return lightReasons({ plan: null, answers: [], exercises: all, history: buildHistory(sessions), sessions, weights: [], today: day(10) })[0]!.text;
    };
    expect(texts(3)).toMatch(/^[A-C], [A-C] and [A-C] went down$/);
    expect(texts(4)).toMatch(/^[A-D], [A-D] and 2 more went down$/);
  });
});
