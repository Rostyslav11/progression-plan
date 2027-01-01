import { addDays, type Day } from './dates';
import { hardSets } from './history';
import { MUSCLES, type Muscle } from './muscles';
import type { Exercise, Goal, Plan, PlanItem, Session } from './records';
import { formatNumber } from './text';
import { goalInWeek, planWeek, weekAround } from './workout';

export type MuscleSets = {
  muscle: Muscle;
  lifts: number;
  /** Planche, front lever and handstand work. */
  skills: number;
  /** Which exercises these sets came from, the most first. */
  parts: { name: string; sets: number }[];
};

type Exercises = ReadonlyMap<string, Exercise>;
/** How many hard sets of each exercise. */
type Counts = Map<Exercise, number>;

/** To the nearest half set. */
export const half = (sets: number): string => formatNumber(Math.round(sets * 2) / 2);

const MUSCLE_ORDER = Object.keys(MUSCLES) as Muscle[];

const total = (counts: Counts) => [...counts.values()].reduce((sum, sets) => sum + sets, 0);

function add(counts: Counts, exercise: Exercise, sets: number) {
  counts.set(exercise, (counts.get(exercise) ?? 0) + sets);
}

/** The hard sets done between two days, both included. */
function doneSets(sessions: readonly Session[], exercises: Exercises, from: Day, to: Day): Counts {
  const counts: Counts = new Map();
  for (const session of sessions) {
    if (session.day < from || session.day > to) continue;
    for (const entry of session.entries) {
      const exercise = exercises.get(entry.exercise);
      if (!exercise || entry.skipped || entry.unsure) continue;
      // A hold on the left and one on the right are one set of work for each side.
      add(counts, exercise, hardSets(entry.sets).reduce((sum, set) => sum + (set.side ? 0.5 : 1), 0));
    }
  }
  return counts;
}

/** What the plan asks for on a weekday, when that is not simply its week. */
export type GoalOn = (item: PlanItem, weekday: number) => Goal;

/** The sets the plan asks for in one of its weeks. */
function plannedSets(plan: Plan, exercises: Exercises, week: number, goalOn: GoalOn = (item) => goalInWeek(item, week)): Counts {
  const counts: Counts = new Map();
  for (const { weekday, items } of plan.days) {
    for (const item of items) {
      const exercise = exercises.get(item.exercise);
      if (exercise) add(counts, exercise, goalOn(item, weekday).sets);
    }
  }
  return counts;
}

/** Shares the sets out over the muscles. A helping muscle gets half a set. */
function perMuscle(counts: Counts, weeks = 1): MuscleSets[] {
  return MUSCLE_ORDER.map((muscle) => {
    const row: MuscleSets = { muscle, lifts: 0, skills: 0, parts: [] };
    for (const [exercise, count] of counts) {
      const sets = (count * (exercise.muscles?.[muscle] ?? 0)) / weeks;
      if (sets === 0) continue;
      row[exercise.skill ? 'skills' : 'lifts'] += sets;
      row.parts.push({ name: exercise.name, sets });
    }
    row.parts.sort((a, b) => b.sets - a.sets || a.name.localeCompare(b.name));
    return row;
  });
}

/** Hard sets for each muscle between two days. With `weeks`, it is the average of that many weeks. */
export const muscleSets = (sessions: readonly Session[], exercises: Exercises, from: Day, to: Day, weeks = 1): MuscleSets[] =>
  perMuscle(doneSets(sessions, exercises, from, to), weeks);

/** What the plan asks of each muscle in one of its weeks. */
export const plannedMuscleSets = (plan: Plan, exercises: Exercises, week: number, goalOn?: GoalOn): MuscleSets[] =>
  perMuscle(plannedSets(plan, exercises, week, goalOn));

export type WeekSets = { monday: Day; sets: Record<Muscle, number> };

/** The last weeks one after the other, the running one at the end. */
export function weeklySets(sessions: readonly Session[], exercises: Exercises, today: Day, weeks: number): WeekSets[] {
  const thisMonday = weekAround(today)[0]!;
  return Array.from({ length: weeks }, (_, index) => {
    const monday = addDays(thisMonday, 7 * (index + 1 - weeks));
    const rows = muscleSets(sessions, exercises, monday, addDays(monday, 6));
    return { monday, sets: Object.fromEntries(rows.map((row) => [row.muscle, row.lifts + row.skills])) as Record<Muscle, number> };
  });
}

/** All hard sets of the week around a day, whatever muscle they are for. */
export function setsOfWeek(
  sessions: readonly Session[],
  plan: Plan | null,
  exercises: Exercises,
  day: Day,
  goalOn?: GoalOn,
): { done: number; planned: number } {
  const days = weekAround(day);
  const week = plan && planWeek(plan, day);
  return {
    done: total(doneSets(sessions, exercises, days[0]!, days[6]!)),
    planned: plan && week ? total(plannedSets(plan, exercises, week, goalOn)) : 0,
  };
}
