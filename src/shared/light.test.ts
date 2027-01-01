import { describe, expect, it } from 'vitest';
import { areaOf } from './areas';
import { addDays, type Day } from './dates';
import { buildHistory } from './history';
import { easier } from './levels';
import { deloadOf, deloadReminder, fullDayOf, goalsOn, lighter, lightId, lightOn, plannedLightWeek, refit, remark, setsBetween } from './light';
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

  it('never comes from the plan alone: its light week is a full one until it is chosen', () => {
    expect(goals(WEEK_4)['hold']).toMatchObject({ goal: { sets: 5 }, light: false });
    // Chosen, it has the numbers of the plan, not half of them.
    expect(goals(WEEK_4, [light(WEEK_4, { areas: ['skills'] })])['hold']).toMatchObject({ goal: { sets: 2 }, light: true });
  });

  it('can be a full one in the middle of a light week', () => {
    const answers = [light(MONDAY, { areas: ['legs', 'upper', 'skills'] }), fullDayOf(addDays(MONDAY, 3))];
    expect(lightOn(PLAN, answers, MONDAY)).toEqual(['legs', 'upper', 'skills']);
    expect(lightOn(PLAN, answers, addDays(MONDAY, 3))).toEqual([]);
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

  it('can be marked as a whole, with what was logged, skipped or finished', () => {
    const [hold, ...rest] = start().entries;
    const over: Session = { ...start(), finished: true, entries: [{ ...hold!, sets: [{ seconds: 6 }] }, ...rest.map((entry) => ({ ...entry, skipped: true as const }))] };
    const easy = remark(over, known([deloadOf(MONDAY)]));
    expect(easy.entries[0]).toEqual({ ...over.entries[0], light: true });
    expect(easy.entries.every((entry) => entry.light)).toBe(true);
    expect(entryOf(easy, 'squat')).toMatchObject({ goal: { sets: 2 }, skipped: true });
    expect(remark(easy, known())).toEqual(over);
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

describe('the reminder', () => {
  const day = (index: number) => addDays(MONDAY, index);
  const squats = (index: number, more: Partial<Entry> = {}) => session(day(index), [done('squat', [{ kg: 50, reps: 5 }], more)]);
  /** One letter a week, two workouts each: full, deload, one of the two a deload, or none. */
  const weeks = (pattern: string) =>
    [...pattern].flatMap((kind, index) => {
      const easy = { light: true as const };
      if (kind === '-') return [];
      return [squats(index * 7, kind === 'f' ? {} : easy), squats(index * 7 + 3, kind === 'd' ? easy : {}), ...(kind === '1' ? [squats(index * 7 + 4)] : [])];
    });
  const ask = (sessions: Session[], today: Day, answers: Light[] = [], plan: Plan | null = null) => deloadReminder({ plan, answers, sessions, today });
  const kind = (...args: Parameters<typeof ask>) => ask(...args)?.kind ?? null;

  it('is gentle after four weeks and strong after six', () => {
    expect(ask(weeks('fff'), day(21))).toBeNull();
    expect(ask(weeks('ffff'), day(28))).toMatchObject({ kind: 'gentle', weeks: 4 });
    expect(ask(weeks('fffff'), day(41))).toMatchObject({ kind: 'gentle', weeks: 5 });
    expect(ask(weeks('ffffff'), day(42))).toMatchObject({ kind: 'strong', weeks: 6 });
  });

  it('counts from the last week that was mostly a deload, or without training', () => {
    expect(kind(weeks('ffdfff'), day(42))).toBeNull();
    expect(kind(weeks('ff-fff'), day(42))).toBeNull();
    // One easy workout of three is not an easy week.
    expect(kind(weeks('ff1fff'), day(42))).toBe('strong');
  });

  it('goes away with a deload in this week, or one that is chosen', () => {
    expect(kind([...weeks('ffffff'), squats(42, { light: true })], day(43))).toBeNull();
    expect(kind(weeks('ffffff'), day(42), [light(day(49))])).toBeNull();
    expect(kind(weeks('ffffff'), day(42), [light(day(20))])).toBe('strong');
  });

  it('does not count weeks whose dates are a guess', () => {
    expect(kind(weeks('ffffff').map((item) => ({ ...item, estimated: true as const })), day(42))).toBeNull();
  });

  it('stays closed: a gentle one until it gets serious, a strong one for a week', () => {
    const gentle = ask(weeks('ffff'), day(30))!.close;
    expect(kind(weeks('fffff'), day(41), [gentle])).toBeNull();
    expect(kind(weeks('ffffff'), day(42), [gentle])).toBe('strong');
    const strong = ask(weeks('ffffff'), day(44))!.close;
    expect(kind(weeks('fffffff'), day(50), [strong])).toBeNull();
    expect(kind(weeks('fffffff'), day(51), [strong])).toBe('strong');
  });

  it('passes on what the plan suggests, for that week', () => {
    expect(kind(weeks('fff'), day(21), [], PLAN)).toBe('plan');
    expect(kind(weeks('ff'), day(14), [], PLAN)).toBeNull();
    expect(kind(weeks('ffd'), day(21), [], PLAN)).toBeNull();
    const { close } = ask(weeks('fff'), day(23), [], PLAN)!;
    expect(close).toMatchObject({ from: day(23), days: 5, answer: 'later' });
  });
});
