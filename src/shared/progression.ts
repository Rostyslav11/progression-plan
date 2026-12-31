import { hardSets, type Past } from './history';
import { LEVEL_ORDER, LEVELS, type Level } from './levels';
import type { Goal, LoggedSet, Plan } from './records';
import { draftSet, stepOf, targetKg, type Setting } from './target';
import { formatNumber } from './text';
import { goalInWeek, planItemFor } from './workout';

/** Where an exercise is heading: the plan's goals for each week, and what comes after them. */

/** Seconds that open the next level when no plan says how long to hold. */
const READY_SECONDS = 10;
/** A week with this share of the fullest one, or less, is meant to be light. */
export const LIGHT_SHARE = 0.65;

const setsInWeek = (plan: Plan, week: number) =>
  plan.days.reduce((sum, day) => sum + day.items.reduce((all, item) => all + goalInWeek(item, week).sets, 0), 0);

export function isLightWeek(plan: Plan, week: number): boolean {
  const all = Array.from({ length: plan.weeks }, (_, index) => setsInWeek(plan, index + 1));
  return setsInWeek(plan, week) <= Math.max(...all) * LIGHT_SHARE;
}

export type WeekGoal = { week: number; goal: Goal; light: boolean };

/** What the plan asks of an exercise in each week, on this weekday or else on the first one that has it. */
export function weekGoals(plan: Plan, weekday: number, exercise: string): WeekGoal[] {
  const item = planItemFor(plan, weekday, exercise);
  if (!item) return [];
  return Array.from({ length: plan.weeks }, (_, index) => ({ week: index + 1, goal: goalInWeek(item, index + 1), light: isLightWeek(plan, index + 1) }));
}

/** Two sets of 5 to 8 in every week say nothing new. A list is worth it when the target moves. */
export const goalsMove = (weeks: readonly WeekGoal[]): boolean =>
  new Set(weeks.filter((item) => !item.light).map(({ goal }) => `${goal.sets}/${goal.from}/${goal.to}`)).size > 1;

/** Straddle is there to log, but never suggested: half lay follows super advanced tuck. */
export const nextLevel = (level: Level): Level | null =>
  LEVEL_ORDER.slice(LEVEL_ORDER.indexOf(level) + 1).find((item) => item !== 'straddle') ?? null;

export type MoveUp = {
  /** "both sets reach 8 reps at 30 kg" */
  when: string;
  /** "32.5 kg" */
  next: string;
  /** The latest workout did it. */
  ready: boolean;
};

const setsReach = (sets: number) => (sets <= 1 ? 'the set reaches' : sets === 2 ? 'both sets reach' : `all ${sets} sets reach`);

/** The latest day with sets, today's own included. */
const latestSets = ({ entry, past }: Setting): readonly LoggedSet[] => {
  const today = hardSets(entry.sets);
  return today.length > 0 ? today : ((past as readonly (Past | undefined)[])[0]?.sets ?? []);
};

/** What it takes to make an exercise harder, and how. `weeks` are the plan's goals for it. */
export function moveUps(setting: Setting, goal: Goal, weeks: readonly WeekGoal[]): MoveUp[] {
  const { exercise } = setting;
  if (goal.sets === 0) return [];
  if (exercise.measure === 'weight') {
    const { kg } = targetKg(setting);
    const reach = `${setsReach(goal.sets)} ${formatNumber(goal.to)} reps`;
    if (kg === undefined) return [{ when: reach, next: 'one step more weight', ready: false }];
    return [{ when: `${reach} at ${formatNumber(kg)} kg`, next: `${formatNumber(kg + stepOf(exercise))} kg`, ready: false }];
  }

  const isHold = exercise.measure === 'hold';
  // The plan's hardest week is the bar to clear. Without a plan, today's goal is.
  const planned = Math.max(0, ...weeks.map((item) => item.goal.to));
  const top = planned || (isHold ? READY_SECONDS : goal.to);
  const amount = `${formatNumber(top)} ${isHold ? 's' : 'reps'}`;
  const latest = latestSets(setting);
  const clears = (sets: readonly LoggedSet[], needed: number) =>
    sets.length >= Math.max(1, needed) && sets.every((set) => ((isHold ? set.seconds : set.reps) ?? 0) >= top);

  const harderWay = exercise.path?.[(exercise.pathAt ?? 0) + 1];
  if (!exercise.levels) {
    const ready = clears(latest, goal.sets);
    return harderWay ? [{ when: `${setsReach(goal.sets)} ${amount}`, next: harderWay, ready }] : [];
  }

  const level = draftSet({ ...setting, entry: { ...setting.entry, sets: [] } }).level ?? 'tuck';
  const next = nextLevel(level);
  const free = goal.bandAfter ?? goal.sets;
  const banded = goal.sets - free;
  const isFree = (set: LoggedSet) => !set.band && set.level === level;
  const steps: MoveUp[] = [];
  const nextText = harderWay ?? (next && `${LEVELS[next]} without a band`);
  if (nextText) {
    steps.push({ when: `${setsReach(free)} ${amount} without a band`, next: nextText, ready: clears(latest.filter(isFree), free) });
  }
  if (banded > 0) {
    steps.push({
      when: `${setsReach(banded)} ${amount} with the band`,
      next: 'A lighter band, then none',
      ready: clears(latest.filter((set) => set.band), banded),
    });
  }
  return steps;
}

