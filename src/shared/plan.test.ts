import { describe, expect, it } from 'vitest';
import { addToPlan, changeItem, dayOf, dayText, emptyPlan, moveDay, moveItem, ownLists, renameDay, weekNow, withAmounts, withNote } from './plan';
import type { Exercise, Plan, PlanItem, Session } from './records';

const today = '2030-01-09';
const item = (exercise: string, sets: number[] = [3]): PlanItem => ({ exercise, sets, from: [5], to: [8] });
const plan: Plan = {
  name: 'Made-up plan',
  start: '2030-01-07',
  weeks: 4,
  days: [
    { weekday: 1, title: 'Push', items: [item('press', [3, 4, 4, 2]), item('dips', [3, 3, 3, 1])] },
    { weekday: 3, title: 'Pull', items: [item('rows', [4, 4, 4, 2])] },
  ],
};
const curls: Exercise = { id: 'curls', name: 'Curls', measure: 'weight' };
const ids = (of: Plan, weekday: number) => dayOf(of, weekday)?.items.map((entry) => entry.exercise);

describe('one weekday', () => {
  it('puts its exercises in another order', () => {
    const next = moveItem(plan, 1, 'dips', 0, today);
    expect(ids(next, 1)).toEqual(['dips', 'press']);
    expect(next.changes).toEqual([{ day: today, text: 'New order on Monday' }]);
    expect(moveItem(plan, 1, 'rows', 0, today)).toBe(plan);
  });

  it('gets an exercise with fewer sets in the light weeks', () => {
    const next = addToPlan(plan, 3, curls, today);
    expect(ids(next, 3)).toEqual(['rows', 'curls']);
    expect(dayOf(next, 3)?.items[1]).toEqual({ exercise: 'curls', sets: [2, 2, 2, 1], from: [5], to: [8] });
    expect(addToPlan(next, 3, curls, today)).toBe(next);
  });

  it('starts on a day that was free, also in a plan without any', () => {
    expect(ids(addToPlan(plan, 6, curls, today), 6)).toEqual(['curls']);
    const first = addToPlan(emptyPlan(today), 2, curls, today);
    expect(first).toMatchObject({ start: '2030-01-07', days: [{ weekday: 2, title: 'Workout', items: [{ exercise: 'curls', sets: [2] }] }] });
  });

  it('gets another name', () => {
    expect(dayOf(renameDay(plan, 1, 'Chest'), 1)?.title).toBe('Chest');
  });

  it('moves to a free day, or changes places with another one', () => {
    const free = moveDay(plan, 1, 2, today);
    expect([ids(free, 1), ids(free, 2)]).toEqual([undefined, ['press', 'dips']]);
    const swapped = moveDay(plan, 1, 3, today);
    expect([dayOf(swapped, 1)?.title, dayOf(swapped, 3)?.title]).toEqual(['Pull', 'Push']);
    expect(swapped.changes?.at(-1)?.text).toBe('Monday moved to Wednesday');
    expect(moveDay(plan, 5, 1, today)).toBe(plan);
  });

  it('says what it holds this week', () => {
    expect(dayText(dayOf(plan, 1), 1)).toBe('2 exercises, 6 sets');
    expect(dayText(dayOf(plan, 3), 4)).toBe('1 exercise, 2 sets');
    expect(dayText(null, 1)).toBe('Rest');
  });
});

describe('one exercise', () => {
  const climbing: PlanItem = { exercise: 'press', sets: [3, 4, 4, 2], from: [5], to: [8, 8, 9, 8] };

  it('moves the other weeks along with the one that is changed', () => {
    expect(withAmounts(climbing, 2, { sets: 3, from: 6, to: 10 })).toEqual({ exercise: 'press', sets: [2, 3, 3, 1], from: [6], to: [10, 10, 11, 10] });
  });

  it('keeps every week at one set or more, and leaves out weeks out', () => {
    expect(withAmounts({ ...climbing, sets: [3, 0, 1, 20] }, 1, { sets: 1, from: 5, to: 8 }).sets).toEqual([1, 0, 1, 18]);
    expect(withAmounts({ ...climbing, sets: [3, 0, 1, 20] }, 1, { sets: 5, from: 5, to: 8 }).sets).toEqual([5, 0, 3, 20]);
    expect(withAmounts({ ...climbing, sets: [0, 3] }, 1, { sets: 2, from: 5, to: 8 }).sets).toEqual([2, 5]);
  });

  it('changes minutes, the band and the note', () => {
    expect(withAmounts(climbing, 2, { sets: 4, from: 5, to: 8, minutes: 10, bandAfter: 1 })).toMatchObject({ sets: climbing.sets, minutes: 10, bandAfter: 1 });
    expect(withNote(climbing, ' Slowly ')).toEqual({ ...climbing, note: 'Slowly' });
    expect(withNote({ ...climbing, note: 'Slowly' }, ' ')).toEqual(climbing);
  });

  it('writes the same change down once a day', () => {
    const once = changeItem(plan, 3, item('rows', [5]), 'Rows', today);
    const twice = changeItem(once, 3, item('rows', [6]), 'Rows', today);
    expect(dayOf(twice, 3)?.items).toEqual([item('rows', [6])]);
    expect(twice.changes).toEqual([{ day: today, text: 'Rows changed' }]);
    expect(changeItem(twice, 3, item('rows', [7]), 'Rows', '2030-01-10').changes).toHaveLength(2);
  });
});

it('finds coming days with a list of their own', () => {
  const session = (day: string, more: Partial<Session> = {}): Session => ({ id: day, day, title: 'Pull', entries: [{ id: 'rows', exercise: 'rows', sets: [] }], ...more });
  const logged = { entries: [{ id: 'rows', exercise: 'rows', sets: [{ kg: 40, reps: 8 }] }] };
  const all = [session('2030-01-23'), session('2030-01-16'), session('2030-01-02'), session('2030-01-10'), session(today, logged), session('2030-01-30', { finished: true })];
  expect(ownLists(all, 3, today).map(({ day }) => day)).toEqual(['2030-01-16', '2030-01-23']);
});

it('is in week 1 until the plan begins', () => {
  expect([weekNow(plan, '2030-01-01'), weekNow(plan, '2030-01-15')]).toEqual([1, 2]);
});
