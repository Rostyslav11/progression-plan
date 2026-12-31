import type { Day } from './dates';
import { isLightWeek } from './progression';
import type { Exercise, Plan, PlanDay, PlanItem, Session } from './records';
import { defaultGoal } from './target';
import { counted } from './text';
import { goalInWeek, moved, planWeek, weekAround, WEEKDAYS, weekdayOf } from './workout';

/** Changes to the plan. Workouts are records of their own, so those already done stay as they were. */

const MAX_CHANGES = 500;

/** Writes down what was changed. The same change twice on one day is one change. */
function noted(plan: Plan, day: Day, text: string): Plan {
  const changes = plan.changes ?? [];
  const last = changes.at(-1);
  if (last?.day === day && last.text === text) return plan;
  return { ...plan, changes: [...changes, { day, text }].slice(-MAX_CHANGES) };
}

export const emptyPlan = (today: Day): Plan => ({ name: 'My plan', start: weekAround(today)[0]!, weeks: 8, days: [] });

export const dayOf = (plan: Plan, weekday: number): PlanDay | null => plan.days.find((day) => day.weekday === weekday) ?? null;

const editDay = (plan: Plan, weekday: number, edit: (day: PlanDay) => PlanDay): Plan => ({
  ...plan,
  days: plan.days.map((day) => (day.weekday === weekday ? edit(day) : day)),
});

export const renameDay = (plan: Plan, weekday: number, title: string): Plan => editDay(plan, weekday, (day) => ({ ...day, title }));

export function moveItem(plan: Plan, weekday: number, exercise: string, to: number, today: Day): Plan {
  const from = dayOf(plan, weekday)?.items.findIndex((item) => item.exercise === exercise) ?? -1;
  if (from < 0) return plan;
  return noted(
    editDay(plan, weekday, (day) => ({ ...day, items: moved(day.items, from, to) })),
    today,
    `New order on ${WEEKDAYS[weekday]}`,
  );
}

/** Adds an exercise at the end of a weekday, with fewer sets in the plan's light weeks. */
export function addToPlan(plan: Plan, weekday: number, exercise: Exercise, today: Day): Plan {
  if (dayOf(plan, weekday)?.items.some((item) => item.exercise === exercise.id)) return plan;
  const { sets, from, to } = defaultGoal(exercise);
  const light = Array.from({ length: plan.weeks }, (_, index) => plan.days.length > 0 && isLightWeek(plan, index + 1));
  const item: PlanItem = {
    exercise: exercise.id,
    sets: light.includes(true) ? light.map((isLight) => (isLight ? Math.ceil(sets / 2) : sets)) : [sets],
    from: [from],
    to: [to],
  };
  const withDay = dayOf(plan, weekday) ? plan : { ...plan, days: [...plan.days, { weekday, title: 'Workout', items: [] }] };
  return noted(
    editDay(withDay, weekday, (day) => ({ ...day, items: [...day.items, item] })),
    today,
    `${exercise.name} added`,
  );
}

/** Puts a day on another weekday. When that one is taken, the two change places. */
export function moveDay(plan: Plan, from: number, to: number, today: Day): Plan {
  if (from === to || !dayOf(plan, from)) return plan;
  const places = new Map([
    [from, to],
    [to, from],
  ]);
  const days = plan.days.map((day) => ({ ...day, weekday: places.get(day.weekday) ?? day.weekday }));
  return noted({ ...plan, days }, today, `${WEEKDAYS[from]} moved to ${WEEKDAYS[to]}`);
}

export type Amounts = { sets: number; from: number; to: number; minutes?: number; bandAfter?: number };

/**
 * Sets the value of one week and moves the other weeks by the same amount, so that a plan that
 * goes up still does. A week with 0 stays out.
 */
function shifted(values: readonly number[], week: number, value: number, most: number): number[] {
  const at = Math.min(week, values.length) - 1;
  const by = value - values[at]!;
  return values.map((old, index) => (index === at ? value : old === 0 ? 0 : Math.min(most, Math.max(1, old + by))));
}

const MOST_SETS = 20;
const MOST_REPS = 600;

/** The plan's line for an exercise after one week was given other amounts. */
export function withAmounts(item: PlanItem, week: number, { sets, from, to, minutes, bandAfter }: Amounts): PlanItem {
  return {
    ...item,
    sets: shifted(item.sets, week, sets, MOST_SETS),
    from: shifted(item.from, week, from, MOST_REPS),
    to: shifted(item.to, week, to, MOST_REPS),
    ...(minutes !== undefined && { minutes }),
    ...(bandAfter !== undefined && { bandAfter }),
  };
}

export function withNote(item: PlanItem, note: string): PlanItem {
  const next = { ...item };
  if (note.trim()) next.note = note.trim();
  else delete next.note;
  return next;
}

export const changeItem = (plan: Plan, weekday: number, item: PlanItem, name: string, today: Day): Plan =>
  noted(
    editDay(plan, weekday, (day) => ({ ...day, items: day.items.map((old) => (old.exercise === item.exercise ? item : old)) })),
    today,
    `${name} changed`,
  );

/** "9 exercises, 22 sets" in one week. */
export function dayText(day: PlanDay | null, week: number): string {
  if (!day || day.items.length === 0) return 'Rest';
  const sets = day.items.reduce((sum, item) => sum + goalInWeek(item, week).sets, 0);
  return `${counted(day.items.length, 'exercise')}, ${counted(sets, 'set')}`;
}

/**
 * Workouts from today on that were changed by themselves before anything was logged. They keep
 * their own list, so the plan does not reach them.
 */
export const ownLists = (sessions: readonly Session[], weekday: number, today: Day): Session[] =>
  sessions
    .filter((session) => session.day >= today && weekdayOf(session.day) === weekday && !session.finished)
    .filter((session) => session.entries.every((entry) => entry.sets.length === 0 && !entry.skipped && !entry.closed))
    .sort((a, b) => a.day.localeCompare(b.day));

/** The week the plan is in now, or its first one before it begins. */
export const weekNow = (plan: Plan, today: Day): number => planWeek(plan, today) ?? 1;
