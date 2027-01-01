import { addDays, daysBetween, type Day } from './dates';
import { hardSets, type History } from './history';
import type { Entry, Exercise, Goal, LoggedSet, Plan, PlanDay, PlanItem, Session } from './records';
import { defaultGoal } from './target';
import { freeSlug } from './text';

/** By number: 1 is Monday, 7 is Sunday. */
export const WEEKDAYS = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** 1 is Monday, 7 is Sunday. */
export const weekdayOf = (day: Day): number => ((((daysBetween('2024-01-01', day) % 7) + 7) % 7) + 1);

/** Monday to Sunday around a day. */
export const weekAround = (day: Day): Day[] => {
  const monday = addDays(day, 1 - weekdayOf(day));
  return Array.from({ length: 7 }, (_, index) => addDays(monday, index));
};

/** Week 1, 2 and so on. After the last week the plan starts again. Null before it begins. */
export function planWeek(plan: Plan, day: Day): number | null {
  const days = daysBetween(plan.start, day);
  return days < 0 ? null : (Math.floor(days / 7) % plan.weeks) + 1;
}

export const planDayOn = (plan: Plan, day: Day): PlanDay | null =>
  plan.days.find((item) => item.weekday === weekdayOf(day) && item.items.length > 0) ?? null;

const inWeek = (values: readonly number[], week: number): number => values[Math.min(week, values.length) - 1] ?? 0;

export function goalInWeek(item: PlanItem, week: number): Goal {
  const { minutes, kg, level, bandAfter, levelUp } = item;
  return {
    sets: inWeek(item.sets, week),
    from: inWeek(item.from, week),
    to: inWeek(item.to, week),
    ...(minutes !== undefined && { minutes }),
    ...(kg !== undefined && { kg }),
    ...(level && { level }),
    ...(bandAfter !== undefined && { bandAfter }),
    ...(levelUp !== undefined && { levelUp }),
  };
}

const addEntry = (entries: readonly Entry[], exercise: string, more: Partial<Entry>): Entry[] => [
  ...entries,
  { sets: [], ...more, id: freeSlug(exercise, entries.map((entry) => entry.id)), exercise },
];

/** A goal, and whether it was made smaller on purpose. */
export type Eased = { goal: Goal; light: boolean };

type Start = {
  day: Day;
  /** The plan's day to do, which may belong to another weekday. */
  planDay: PlanDay | null;
  week: number;
  history: History;
  gym: string | undefined;
  /** What to ask for on a day that is not like the others. */
  goalOf?: ((item: PlanItem) => Eased) | undefined;
};

/** A new workout, with the exercises of the plan and the machines used last time. Nothing is saved yet. */
export function newSession({ day, planDay, week, history, gym, goalOf }: Start): Session {
  let entries: Entry[] = [];
  for (const item of planDay?.items ?? []) {
    const { goal, light } = goalOf?.(item) ?? { goal: goalInWeek(item, week), light: false };
    if (goal.sets === 0 && !goal.minutes) continue;
    const machine = usualMachine(history, item.exercise);
    entries = addEntry(entries, item.exercise, { goal, ...(light && { light }), ...(machine && { machine }), ...(item.note && { note: item.note }) });
  }
  return { id: day, day, title: planDay?.title ?? 'Workout', ...(gym && { gym }), entries };
}

export const usualMachine = (history: History, exercise: string): string | undefined => history.get(exercise)?.[0]?.entry.machine;

export const sessionOn = (sessions: readonly Session[], day: Day): Session | null =>
  sessions.find((session) => session.id === day) ?? sessions.find((session) => session.day === day) ?? null;

/** The gym of the latest day that names one. */
export const currentGym = (sessions: readonly Session[]): string | undefined =>
  sessions.reduce<Session | null>((best, item) => (item.gym && (!best || item.day > best.day) ? item : best), null)?.gym;

export type EntryState = 'open' | 'started' | 'done' | 'skipped';

export function entryState(entry: Entry): EntryState {
  if (entry.skipped) return 'skipped';
  const done = hardSets(entry.sets).length;
  if (entry.closed || (done > 0 && done >= (entry.goal?.sets || Infinity))) return 'done';
  return entry.sets.length > 0 ? 'started' : 'open';
}

const isLeft = (entry: Entry) => !entry.unsure && ['open', 'started'].includes(entryState(entry));

/** The next exercise to do: the first one left after this one, or else the first one left at all. */
export function nextEntry(session: Session, after?: string): Entry | null {
  const from = session.entries.findIndex((entry) => entry.id === after) + 1;
  const rest = [...session.entries.slice(from), ...session.entries.slice(0, from)];
  return rest.find((entry) => entry.id !== after && isLeft(entry)) ?? null;
}

export const hasSets = (session: Session): boolean => session.entries.some((entry) => entry.sets.length > 0);

/** The whole workout was passed over: every exercise skipped, and no set done. */
export const isSkipped = (session: Session): boolean =>
  session.entries.length > 0 && !hasSets(session) && session.entries.every((entry) => entry.skipped);

/** Everything that was done was light, or everything there is to do. */
export function isDeload(session: Session): boolean {
  const done = session.entries.filter((entry) => entry.sets.length > 0);
  const counted = done.length > 0 ? done : session.entries;
  return counted.length > 0 && counted.every((entry) => entry.light);
}

// ------------------------------------------------------------------ changes, each giving a new session

/** Optional marks are taken off by leaving them out, because the schema only knows `true`. */
function without(entry: Entry, ...marks: ('skipped' | 'closed' | 'unsure')[]): Entry {
  const copy = { ...entry };
  for (const mark of marks) delete copy[mark];
  return copy;
}

const change = (session: Session, id: string, edit: (entry: Entry) => Entry): Session => ({
  ...session,
  entries: session.entries.map((entry) => (entry.id === id ? edit(entry) : entry)),
});

export const addSet = (session: Session, id: string, set: LoggedSet): Session =>
  change(session, id, (entry) => ({ ...without(entry, 'skipped'), sets: [...entry.sets, set] }));

export const changeSet = (session: Session, id: string, index: number, set: LoggedSet): Session =>
  change(session, id, (entry) => ({ ...entry, sets: entry.sets.map((old, i) => (i === index ? set : old)) }));

export const removeSet = (session: Session, id: string, index: number): Session =>
  change(session, id, (entry) => ({ ...without(entry, 'closed'), sets: entry.sets.filter((_, i) => i !== index) }));

export const closeEntry = (session: Session, id: string): Session => change(session, id, (entry) => ({ ...entry, closed: true }));

export const skipEntry = (session: Session, id: string): Session => change(session, id, (entry) => ({ ...entry, skipped: true }));

export const bringBack = (session: Session, id: string): Session =>
  change(session, id, (entry) => without(entry, 'skipped', 'closed'));

export const skipAll = (session: Session): Session => session.entries.reduce((all, { id }) => skipEntry(all, id), session);

export const bringAllBack = (session: Session): Session => session.entries.reduce((all, { id }) => bringBack(all, id), session);

export const setMachine = (session: Session, id: string, machine: string): Session =>
  change(session, id, (entry) => ({ ...entry, machine }));

/** An old line that turned out to be right after all. */
export const trustEntry = (session: Session, id: string): Session => change(session, id, (entry) => without(entry, 'unsure'));

export const removeEntry = (session: Session, id: string): Session => ({
  ...session,
  entries: session.entries.filter((entry) => entry.id !== id),
});

/** Undoes `removeEntry`: the exercise goes back to its place, with its sets. */
export function putBack(session: Session, entry: Entry, index: number): Session {
  if (session.entries.some((item) => item.id === entry.id)) return session;
  return { ...session, entries: [...session.entries.slice(0, index), entry, ...session.entries.slice(index)] };
}

/** Puts one thing of a list at another place. */
export function moved<T>(list: readonly T[], from: number, to: number): T[] {
  const item = list[from];
  const rest = list.filter((_, index) => index !== from);
  return item === undefined ? rest : [...rest.slice(0, to), item, ...rest.slice(to)];
}

export const moveEntry = (session: Session, id: string, to: number): Session => {
  const from = session.entries.findIndex((entry) => entry.id === id);
  return from < 0 ? session : { ...session, entries: moved(session.entries, from, to) };
};

export const doLater = (session: Session, id: string): Session => moveEntry(session, id, session.entries.length - 1);

/** Another exercise keeps the number of sets. The reps stay too when both count the same thing. */
function goalAfterSwap(goal: Goal | undefined, from: Exercise | undefined, to: Exercise): Goal {
  const fresh = defaultGoal(to);
  if (!goal) return fresh;
  const sets = goal.sets || fresh.sets;
  return from?.measure === to.measure ? { sets, from: goal.from || fresh.from, to: goal.to || fresh.to } : { ...fresh, sets };
}

export function addExercise(session: Session, to: Exercise, history: History): Session {
  const machine = usualMachine(history, to.id);
  return { ...session, entries: addEntry(session.entries, to.id, { goal: defaultGoal(to), ...(machine && { machine }) }) };
}

/** Puts another exercise in the same place. Sets already done stay where they were. */
export function swapExercise(session: Session, id: string, from: Exercise | undefined, to: Exercise, history: History): Session {
  const machine = usualMachine(history, to.id);
  const entries = session.entries.flatMap((entry): Entry[] => {
    if (entry.id !== id) return [entry];
    const fresh: Entry = {
      id: freeSlug(to.id, session.entries.map((item) => item.id)),
      exercise: to.id,
      goal: goalAfterSwap(entry.goal, from, to),
      sets: [],
      ...(machine && { machine }),
      ...(entry.light && { light: true as const }),
    };
    return entry.sets.length > 0 ? [{ ...entry, closed: true }, fresh] : [fresh];
  });
  return { ...session, entries };
}

/** The same swap for every week to come. */
export function swapInPlan(plan: Plan, weekday: number, from: Exercise, to: Exercise, today: Day): Plan {
  const days = plan.days.map((day) =>
    day.weekday !== weekday
      ? day
      : {
          ...day,
          items: day.items.map((item): PlanItem => {
            if (item.exercise !== from.id) return item;
            const sets = item.sets.some((count) => count > 0) ? item.sets : [defaultGoal(to).sets];
            const range = from.measure === to.measure ? item : { from: [defaultGoal(to).from], to: [defaultGoal(to).to] };
            return { exercise: to.id, sets, from: range.from, to: range.to };
          }),
        },
  );
  return { ...plan, days, changes: [...(plan.changes ?? []), { day: today, text: `${to.name} in place of ${from.name}` }] };
}

/** Takes an exercise off one weekday, for every week to come. */
export const removeFromPlan = (plan: Plan, weekday: number, exercise: Exercise, today: Day): Plan => ({
  ...plan,
  days: plan.days.map((day) => (day.weekday === weekday ? { ...day, items: day.items.filter((item) => item.exercise !== exercise.id) } : day)),
  changes: [...(plan.changes ?? []), { day: today, text: `${exercise.name} taken out` }],
});

/**
 * The plan's exercises of a weekday in the order of this workout. One that is only in the plan
 * keeps its place, and one that is only in the workout does not count.
 */
function reordered(plan: Plan, weekday: number, session: Session): PlanItem[] | null {
  const items = plan.days.find((day) => day.weekday === weekday)?.items ?? [];
  const at = (item: PlanItem) => session.entries.findIndex((entry) => entry.exercise === item.exercise);
  const inBoth = items.filter((item) => at(item) >= 0).sort((a, b) => at(a) - at(b));
  const next = items.map((item) => (at(item) >= 0 ? inBoth.shift()! : item));
  return next.some((item, index) => item !== items[index]) ? next : null;
}

export const hasOwnOrder = (plan: Plan | null, session: Session): boolean => plan !== null && reordered(plan, weekdayOf(session.day), session) !== null;

/** Gives a weekday the order of this workout, for every week to come. */
export function orderInPlan(plan: Plan, session: Session, today: Day): Plan {
  const weekday = weekdayOf(session.day);
  const items = reordered(plan, weekday, session);
  if (!items) return plan;
  return {
    ...plan,
    days: plan.days.map((day) => (day.weekday === weekday ? { ...day, items } : day)),
    changes: [...(plan.changes ?? []), { day: today, text: `New order on ${WEEKDAYS[weekday]}` }],
  };
}

/** The plan's line for an exercise, on this weekday or else on the first day that has it. */
export function planItemFor(plan: Plan, weekday: number, exercise: string): PlanItem | null {
  const days = [...plan.days].sort((a, b) => Number(b.weekday === weekday) - Number(a.weekday === weekday));
  return days.flatMap((day) => day.items).find((item) => item.exercise === exercise) ?? null;
}

export const isInPlan = (plan: Plan | null, weekday: number, exercise: string): boolean =>
  plan?.days.some((day) => day.weekday === weekday && day.items.some((item) => item.exercise === exercise)) ?? false;

/** Exercises for the same muscles, the closest first. Those done before win a tie. */
export function alternatives(exercise: Exercise, all: readonly Exercise[], history: History): Exercise[] {
  const wanted = Object.entries(exercise.muscles ?? {});
  const likeness = (other: Exercise) =>
    wanted.reduce((sum, [muscle, share]) => sum + share * (other.muscles?.[muscle as keyof NonNullable<Exercise['muscles']>] ?? 0), 0);
  const lastDay = (other: Exercise) => history.get(other.id)?.[0]?.session.day ?? '';
  return all
    .filter((other) => other.id !== exercise.id && likeness(other) >= 1)
    .sort((a, b) => likeness(b) - likeness(a) || lastDay(b).localeCompare(lastDay(a)));
}
