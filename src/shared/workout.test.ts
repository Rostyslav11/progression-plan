import { describe, expect, it } from 'vitest';
import { buildHistory } from './history';
import { RECORD_SCHEMAS, type Exercise, type Plan, type Session } from './records';
import {
  addExercise,
  addSet,
  alternatives,
  bringAllBack,
  bringBack,
  changeSet,
  closeEntry,
  currentGym,
  doLater,
  entryState,
  hasOwnOrder,
  hasSets,
  isDeload,
  isInPlan,
  isSkipped,
  moveEntry,
  newSession,
  nextEntry,
  orderInPlan,
  planDayOn,
  planWeek,
  removeEntry,
  removeSet,
  sessionOn,
  setMachine,
  skipAll,
  skipEntry,
  swapExercise,
  swapInPlan,
  trustEntry,
  weekAround,
  weekdayOf,
} from './workout';

const press: Exercise = { id: 'press', name: 'Press', measure: 'weight', muscles: { chest: 1, triceps: 0.5 } };
const fly: Exercise = { id: 'fly', name: 'Fly', measure: 'weight', muscles: { chest: 1 } };
const dip: Exercise = { id: 'dip', name: 'Dip', measure: 'weight', bodyweight: true, muscles: { chest: 1, triceps: 0.5 } };
const curl: Exercise = { id: 'curl', name: 'Curl', measure: 'weight', muscles: { biceps: 1 } };
const hold: Exercise = { id: 'hold', name: 'Hold', measure: 'hold', levels: true };

/** 2030-01-07 is a Monday. */
const plan: Plan = {
  name: 'Made-up plan',
  start: '2030-01-07',
  weeks: 4,
  days: [
    {
      weekday: 1,
      title: 'Push',
      items: [
        { exercise: 'hold', sets: [3, 3, 4, 1], from: [5, 6], to: [5, 6], bandAfter: 2, levelUp: 1, level: 'tuck' },
        { exercise: 'press', sets: [2], from: [5], to: [8], kg: 40, note: 'Slow down' },
        { exercise: 'fly', sets: [0, 2], from: [8], to: [10] },
      ],
    },
    { weekday: 3, title: 'Balance', items: [{ exercise: 'hold', sets: [0], from: [0], to: [0], minutes: 10 }] },
    { weekday: 4, title: 'Rest', items: [] },
  ],
};

const none = buildHistory([]);
const start = (week = 1, history = none): Session =>
  newSession({ day: '2030-01-07', planDay: planDayOn(plan, '2030-01-07'), week, history, gym: 'home' });
const ids = (session: Session) => session.entries.map((entry) => entry.id);
const find = (session: Session, id: string) => session.entries.find((entry) => entry.id === id)!;

describe('the calendar', () => {
  it('knows the weekday and the week around a day', () => {
    expect(weekdayOf('2030-01-07')).toBe(1);
    expect(weekdayOf('2030-01-13')).toBe(7);
    expect(weekdayOf('2023-12-31')).toBe(7);
    expect(weekAround('2030-01-09')).toEqual([
      '2030-01-07', '2030-01-08', '2030-01-09', '2030-01-10', '2030-01-11', '2030-01-12', '2030-01-13',
    ]);
  });

  it('counts the weeks of the plan and starts over after the last', () => {
    expect(planWeek(plan, '2030-01-06')).toBeNull();
    expect(planWeek(plan, '2030-01-07')).toBe(1);
    expect(planWeek(plan, '2030-01-20')).toBe(2);
    expect(planWeek(plan, '2030-02-04')).toBe(1);
  });

  it('finds the day of the plan, and none on a rest day', () => {
    expect(planDayOn(plan, '2030-01-14')?.title).toBe('Push');
    expect(planDayOn(plan, '2030-01-10')).toBeNull();
    expect(planDayOn(plan, '2030-01-11')).toBeNull();
  });
});

describe('a new workout', () => {
  it('takes this week’s sets and targets from the plan', () => {
    const session = start(2);
    expect(session).toMatchObject({ id: '2030-01-07', title: 'Push', gym: 'home' });
    expect(session.entries.map((entry) => entry.goal)).toEqual([
      { sets: 3, from: 6, to: 6, bandAfter: 2, levelUp: 1, level: 'tuck' },
      { sets: 2, from: 5, to: 8, kg: 40 },
      { sets: 2, from: 8, to: 10 },
    ]);
    expect(RECORD_SCHEMAS.session.safeParse(session).success).toBe(true);
  });

  it('leaves out what has no sets this week, and keeps what is planned in minutes', () => {
    expect(ids(start(1))).toEqual(['hold', 'press']);
    const balance = newSession({ day: '2030-01-09', planDay: planDayOn(plan, '2030-01-09'), week: 1, history: none, gym: undefined });
    expect(balance.entries[0]?.goal?.minutes).toBe(10);
  });

  it('remembers the machine of last time', () => {
    const history = buildHistory([addSet(setMachine(start(), 'press', 'blue-one'), 'press', { kg: 40, reps: 5 })]);
    expect(find(start(1, history), 'press').machine).toBe('blue-one');
  });

  it('can start empty', () => {
    const empty = newSession({ day: '2030-01-10', planDay: null, week: 1, history: none, gym: undefined });
    expect(empty).toEqual({ id: '2030-01-10', day: '2030-01-10', title: 'Workout', entries: [] });
  });
});

describe('logging', () => {
  it('goes from open to started to done', () => {
    let session = start();
    expect(entryState(find(session, 'press'))).toBe('open');
    expect(hasSets(session)).toBe(false);
    session = addSet(session, 'press', { kg: 20, reps: 8, warmup: true });
    session = addSet(session, 'press', { kg: 40, reps: 8 });
    expect(entryState(find(session, 'press'))).toBe('started');
    session = addSet(session, 'press', { kg: 40, reps: 7 });
    expect(entryState(find(session, 'press'))).toBe('done');
    expect(hasSets(session)).toBe(true);
  });

  it('corrects and deletes a set', () => {
    let session = addSet(start(), 'press', { kg: 40, reps: 8 });
    session = changeSet(addSet(session, 'press', { kg: 40, reps: 7 }), 'press', 0, { kg: 42.5, reps: 8 });
    expect(find(session, 'press').sets).toEqual([{ kg: 42.5, reps: 8 }, { kg: 40, reps: 7 }]);
    session = removeSet(closeEntry(session, 'press'), 'press', 1);
    expect(entryState(find(session, 'press'))).toBe('started');
  });

  it('finishes early, and minutes only finish when told', () => {
    expect(entryState(find(closeEntry(start(), 'press'), 'press'))).toBe('done');
    const session = newSession({ day: '2030-01-09', planDay: planDayOn(plan, '2030-01-09'), week: 1, history: none, gym: undefined });
    expect(entryState(find(addSet(session, 'hold', { seconds: 4 }), 'hold'))).toBe('started');
  });

  it('points to the next exercise, then back to one that was passed over', () => {
    let session = start(2);
    expect(nextEntry(session)?.id).toBe('hold');
    expect(nextEntry(session, 'press')?.id).toBe('fly');
    session = skipEntry(session, 'fly');
    expect(nextEntry(session, 'press')?.id).toBe('hold');
    session = closeEntry(session, 'hold');
    expect(nextEntry(session, 'press')).toBeNull();
  });
});

describe('leaving the plan', () => {
  it('skips and brings back', () => {
    const skipped = skipEntry(start(), 'press');
    expect(entryState(find(skipped, 'press'))).toBe('skipped');
    expect(entryState(find(bringBack(skipped, 'press'), 'press'))).toBe('open');
    expect(entryState(find(addSet(skipped, 'press', { reps: 1 }), 'press'))).toBe('started');
  });

  it('is a deload when all that was done was light', () => {
    const [first, ...rest] = start().entries;
    const light = { ...first!, light: true as const };
    expect(isDeload(start())).toBe(false);
    expect(isDeload({ ...start(), entries: [light, ...rest] })).toBe(false);
    expect(isDeload({ ...start(), entries: [{ ...light, sets: [{ reps: 1 }] }, ...rest] })).toBe(true);
    expect(isDeload({ ...start(), entries: [] })).toBe(false);
  });

  it('skips a whole day, which one set or no exercise at all is not', () => {
    const all = skipAll(start());
    expect(isSkipped(all)).toBe(true);
    expect(nextEntry(all)).toBeNull();
    expect(isSkipped(skipEntry(start(), 'press'))).toBe(false);
    expect(isSkipped(addSet(all, 'press', { reps: 1 }))).toBe(false);
    expect(isSkipped({ ...all, entries: [] })).toBe(false);
    expect(bringAllBack(all)).toEqual(start());
  });

  it('moves an exercise to the end, or takes it off', () => {
    expect(ids(doLater(start(2), 'hold'))).toEqual(['press', 'fly', 'hold']);
    expect(ids(removeEntry(start(2), 'press'))).toEqual(['hold', 'fly']);
  });

  it('gives the plan the order of a workout, around what was only in one of them', () => {
    const session = start();
    expect(hasOwnOrder(plan, session)).toBe(false);
    expect(hasOwnOrder(null, session)).toBe(false);
    // Fly rests this week, so it is not in the workout and keeps its place.
    const changed = moveEntry(addExercise(session, curl, none), 'press', 0);
    expect(ids(changed)).toEqual(['press', 'hold', 'curl']);
    expect(hasOwnOrder(plan, changed)).toBe(true);
    const next = orderInPlan(plan, changed, '2030-01-07');
    expect(next.days[0]!.items.map((item) => item.exercise)).toEqual(['press', 'hold', 'fly']);
    expect(next.days.slice(1)).toEqual(plan.days.slice(1));
    expect(next.changes).toEqual([{ day: '2030-01-07', text: 'New order on Monday' }]);
    expect(hasOwnOrder(next, changed)).toBe(false);
    expect(orderInPlan(next, changed, '2030-01-07')).toBe(next);
    expect(moveEntry(session, 'gone', 0)).toBe(session);
  });

  it('swaps in place with the same sets and reps', () => {
    const session = swapExercise(start(), 'press', press, dip, none);
    expect(ids(session)).toEqual(['hold', 'dip']);
    expect(find(session, 'dip').goal).toEqual({ sets: 2, from: 5, to: 8 });
  });

  it('uses new targets when the other exercise is counted differently', () => {
    expect(find(swapExercise(start(), 'press', press, hold, none), 'hold-2').goal).toEqual({ sets: 2, from: 5, to: 6 });
  });

  it('keeps sets that were already done', () => {
    const session = swapExercise(addSet(start(), 'press', { kg: 40, reps: 8 }), 'press', press, dip, none);
    expect(ids(session)).toEqual(['hold', 'press', 'dip']);
    expect(entryState(find(session, 'press'))).toBe('done');
  });

  it('adds an exercise, even one that is already there', () => {
    const session = addExercise(addExercise(start(), curl, none), curl, none);
    expect(ids(session)).toEqual(['hold', 'press', 'curl', 'curl-2']);
    expect(find(session, 'curl').goal).toEqual({ sets: 2, from: 5, to: 8 });
  });

  it('swaps in the plan from now on and notes the change', () => {
    const next = swapInPlan(plan, 1, press, dip, '2030-01-14');
    expect(next.days[0]?.items[1]).toEqual({ exercise: 'dip', sets: [2], from: [5], to: [8] });
    expect(next.changes).toEqual([{ day: '2030-01-14', text: 'Dip in place of Press' }]);
    expect(isInPlan(next, 1, 'press')).toBe(false);
    expect(isInPlan(plan, 1, 'press')).toBe(true);
    expect(isInPlan(null, 1, 'press')).toBe(false);
    expect(swapInPlan(plan, 1, press, hold, '2030-01-14').days[0]?.items[1]).toEqual({ exercise: 'hold', sets: [2], from: [5], to: [6] });
  });

  it('suggests exercises for the same muscles, the closest first', () => {
    const history = buildHistory([addSet(addExercise(start(), fly, none), 'fly', { kg: 10, reps: 8 })]);
    expect(alternatives(press, [press, curl, fly, dip], history).map((item) => item.id)).toEqual(['dip', 'fly']);
    expect(alternatives({ ...press, muscles: { chest: 1 } }, [dip, fly], history).map((item) => item.id)).toEqual(['fly', 'dip']);
    expect(alternatives(hold, [press], none)).toEqual([]);
  });
});

describe('finding workouts', () => {
  const old: Session = { id: 'old-1', day: '2030-01-02', title: 'Old', gym: 'first', entries: [] };
  it('finds a day by its id or by its date', () => {
    expect(sessionOn([old, start()], '2030-01-02')).toBe(old);
    expect(sessionOn([{ ...old, day: '2030-01-07' }, start()], '2030-01-07')?.id).toBe('2030-01-07');
    expect(sessionOn([old], '2030-01-03')).toBeNull();
  });
  it('takes the gym of the latest day', () => {
    expect(currentGym([start(), old])).toBe('home');
    expect(currentGym([])).toBeUndefined();
  });
  it('counts an unclear line once the person says it is right', () => {
    const session: Session = { ...old, entries: [{ id: 'a', exercise: 'press', sets: [{ kg: 40, reps: 5 }], unsure: 'Copied?' }] };
    expect(nextEntry(session)).toBeNull();
    expect(buildHistory([session]).size).toBe(0);
    expect(buildHistory([trustEntry(session, 'a')]).get('press')).toHaveLength(1);
  });
});
