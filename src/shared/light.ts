import { AREA_ORDER, areaOf, type Area } from './areas';
import { addDays, daysBetween, type Day } from './dates';
import { type History } from './history';
import { easier } from './levels';
import { isLightWeek } from './progression';
import type { Entry, Exercise, Goal, Light, Plan, PlanItem, Session } from './records';
import { defaultGoal } from './target';
import { goalInWeek, hasSets, isDeload, planDayOn, planItemFor, planWeek, weekAround, weekdayOf, type Eased } from './workout';

/** Light days, which the screens call a deload: half the sets for all of the training or a part of it. */

export const WEEK = 7;

type Exercises = ReadonlyMap<string, Exercise>;

export const lightId = ({ answer, from, areas }: Pick<Light, 'answer' | 'from' | 'areas'>): string => [answer, from, ...areas].join('-');

export const lastDayOf = ({ from, days }: Pick<Light, 'from' | 'days'>): Day => addDays(from, days - 1);

const covers = (item: Light, day: Day) => item.from <= day && day <= lastDayOf(item);

/** How a part of the training is done on one day. */
type Mode = 'hard' | 'light' | 'plan' | 'usual';

/**
 * A day is only light when the person says so, and the answer for the shortest time wins: one
 * full day in a light week is full. In a week that the plan means to be light, `plan` takes the
 * plan's own numbers and `usual` those of the full week before.
 */
export function modeOn(plan: Plan | null, answers: readonly Light[], day: Day, area: Area): Mode {
  const given = answers.filter((item) => item.answer !== 'later' && item.areas.includes(area) && covers(item, day));
  const shortest = Math.min(...given.map((item) => item.days));
  const isLight = given.some((item) => item.answer === 'light' && item.days === shortest);
  const week = plan && planWeek(plan, day);
  const isPlanned = plan !== null && Boolean(week) && isLightWeek(plan, week!);
  if (isPlanned) return isLight ? 'plan' : 'usual';
  return isLight ? 'light' : 'hard';
}

export const isLightMode = (mode: Mode) => mode === 'light' || mode === 'plan';

/** The parts that are light on a day. */
export const lightOn = (plan: Plan | null, answers: readonly Light[], day: Day): Area[] =>
  AREA_ORDER.filter((area) => isLightMode(modeOn(plan, answers, day, area)));

/** Half the sets, and a skill one level easier, without a band. The weight stays. */
export function lighter({ sets, from, to, minutes, kg, level }: Goal, exercise: Exercise, history: History): Goal {
  const halved: Goal = {
    sets: Math.ceil(sets / 2),
    from,
    to,
    ...(minutes !== undefined && { minutes: Math.ceil(minutes / 2) }),
    ...(kg !== undefined && { kg }),
  };
  if (!exercise.levels) return halved;
  // From the last full day, or each light day would be easier than the one before.
  const last = level ?? history.get(exercise.id)?.find(({ entry, sets }) => !entry.light && sets[0]?.level)?.sets[0]?.level;
  return { ...halved, ...(last && { level: easier(last) }) };
}

/** The week whose numbers count when this one is trained in full: itself, or the last full one before a light one. */
export function fullWeek(plan: Plan, week: number): number {
  for (let back = 0; back < plan.weeks; back += 1) {
    const other = ((week - 1 - back + plan.weeks) % plan.weeks) + 1;
    if (!isLightWeek(plan, other)) return other;
  }
  return week;
}

export type Known = { plan: Plan | null; answers: readonly Light[]; exercises: Exercises; history: History };

/** What a line of the plan asks for on this day. */
export const goalsOn =
  ({ plan, answers, exercises, history }: Known, day: Day) =>
  (item: PlanItem): Eased => {
    const week = (plan && planWeek(plan, day)) ?? 1;
    const exercise = exercises.get(item.exercise);
    const goal = goalInWeek(item, week);
    if (!plan || !exercise) return { goal, light: false };
    const mode = modeOn(plan, answers, day, areaOf(exercise));
    if (mode === 'light') return { goal: lighter(goal, exercise, history), light: true };
    if (mode === 'usual') return { goal: goalInWeek(item, fullWeek(plan, week)), light: false };
    return { goal, light: mode === 'plan' };
  };

/** The same for the whole week around a day, by weekday. */
export const goalsInWeekOf =
  (known: Known, day: Day) =>
  (item: PlanItem, weekday: number): Goal =>
    goalsOn(known, weekAround(day)[weekday - 1]!)(item).goal;

/** One day on which everything is easy, as the button on that day saves it. */
export const deloadOf = (day: Day): Light => ({ from: day, days: 1, areas: [...AREA_ORDER], answer: 'light' });

/** One day in full, inside a longer light time. */
export const fullDayOf = (day: Day): Light => ({ ...deloadOf(day), answer: 'usual' });

/** An exercise with the goal of its day, full or light. The same object when nothing changes. */
function fitted(entry: Entry, exercise: Exercise, day: Day, known: Known): Entry {
  const { plan, answers, history } = known;
  const isLight = isLightMode(modeOn(plan, answers, day, areaOf(exercise)));
  if (isLight === Boolean(entry.light)) return entry;
  const { light, ...rest } = entry;
  // What was logged stays as it was asked for. Only the mark changes.
  if (entry.sets.length > 0 || entry.closed) return isLight ? { ...rest, light: true } : rest;
  const item = plan && planItemFor(plan, weekdayOf(day), exercise.id);
  if (item) return { ...rest, goal: goalsOn(known, day)(item).goal, ...(isLight && { light: true as const }) };
  const full = light ? defaultGoal(exercise) : (entry.goal ?? defaultGoal(exercise));
  return isLight ? { ...rest, goal: lighter(full, exercise, history), light: true } : { ...rest, goal: full };
}

/** Fits the exercises that `wants` picks, and gives the same session when none of them changes. */
function fitAll(session: Session, known: Known, wants: (entry: Entry) => boolean): Session {
  const entries = session.entries.map((entry) => {
    const exercise = known.exercises.get(entry.exercise);
    return exercise && wants(entry) ? fitted(entry, exercise, session.day, known) : entry;
  });
  return entries.some((entry, index) => entry !== session.entries[index]) ? { ...session, entries } : session;
}

/** Marks a whole workout as its day is now, also what was logged or skipped, and also once it is finished. */
export const remark = (session: Session, known: Known): Session => fitAll(session, known, (entry) => !entry.unsure);

const isUntouched = (entry: Entry) => entry.sets.length === 0 && !entry.skipped && !entry.closed && !entry.unsure;

/** Gives the exercises of a saved workout that are still to do the goals of a day that became light, or is no longer. */
export const refit = (session: Session, known: Known): Session => (session.finished ? session : fitAll(session, known, isUntouched));

/** The sets the plan has for these days, as they are now and if they were light. */
export function setsBetween(known: Known, { from, days, areas }: Pick<Light, 'from' | 'days' | 'areas'>): { full: number; light: number } {
  const { plan, answers, exercises } = known;
  const wanted: Light = { from, days, areas, answer: 'light' };
  const sum = (goals: Known) =>
    Array.from({ length: days }, (_, index) => addDays(from, index)).reduce((total, day) => {
      const items = (plan && planWeek(plan, day) && planDayOn(plan, day)?.items) || [];
      const inAreas = items.filter((item) => exercises.has(item.exercise) && areas.includes(areaOf(exercises.get(item.exercise)!)));
      return total + inAreas.reduce((all, item) => all + goalsOn(goals, day)(item).goal.sets, 0);
    }, 0);
  return { full: sum(known), light: sum({ ...known, answers: [...answers, wanted] }) };
}

/** The next week that the plan means to be light, the running one included. */
export function plannedLightWeek(plan: Plan | null, today: Day): { week: number; monday: Day } | null {
  if (!plan) return null;
  for (let ahead = 0; ahead < plan.weeks; ahead += 1) {
    const monday = addDays(weekAround(today)[0]!, ahead * WEEK);
    const week = planWeek(plan, monday);
    if (week && isLightWeek(plan, week)) return { week, monday };
  }
  return null;
}

// ------------------------------------------------------------------ when to remind

/** Weeks in a row without a deload, before it is worth a word and before it is worth a warning. */
const REMIND_AFTER = 4;
const WARN_AFTER = 6;
/** Further back makes no difference. */
const WEEKS_BACK = 26;

export type Reminder = {
  /** `plan` when it is the plan that has a light week now. */
  kind: 'plan' | 'gentle' | 'strong';
  weeks: number;
  /** What to save when the person closes it. */
  close: Light;
};

type Look = { plan: Plan | null; answers: readonly Light[]; sessions: readonly Session[]; today: Day };

/** What was trained in the week from this Monday on: nothing, mostly light, or a full week. */
function weekFrom(monday: Day, sessions: readonly Session[]): 'none' | 'guess' | 'light' | 'full' {
  const trained = sessions.filter((session) => session.day >= monday && session.day < addDays(monday, WEEK) && hasSets(session));
  if (trained.length === 0) return 'none';
  // Dates that are a guess cannot say how many weeks it has been.
  if (trained.some((session) => session.estimated)) return 'guess';
  return trained.filter(isDeload).length * 2 >= trained.length ? 'light' : 'full';
}

/** Full weeks in a row before this one. A week without training rests the body too. */
function fullWeeksBefore(monday: Day, sessions: readonly Session[]): number {
  const weeks = Array.from({ length: WEEKS_BACK }, (_, index) => weekFrom(addDays(monday, -WEEK * (index + 1)), sessions));
  const first = weeks.findIndex((week) => week !== 'full');
  return first < 0 ? weeks.length : first;
}

/**
 * Says when it has been a while since a deload. It only reminds, and it can be closed: a gentle
 * one until it gets serious, a serious one for a week, one from the plan for the rest of its week.
 */
export function deloadReminder({ plan, answers, sessions, today }: Look): Reminder | null {
  const monday = weekAround(today)[0]!;
  const isChosen = answers.some((item) => item.answer === 'light' && item.days >= WEEK && lastDayOf(item) >= today);
  const isClosed = answers.some((item) => item.answer === 'later' && covers(item, today));
  if (isChosen || isClosed || weekFrom(monday, sessions) === 'light') return null;
  const weeks = fullWeeksBefore(monday, sessions);
  const week = plan && planWeek(plan, today);
  const until = (day: Day): Light => ({ from: today, days: daysBetween(today, day), areas: [...AREA_ORDER], answer: 'later' });
  if (weeks >= WARN_AFTER) return { kind: 'strong', weeks, close: until(addDays(today, WEEK)) };
  if (weeks >= REMIND_AFTER) return { kind: 'gentle', weeks, close: until(addDays(monday, (WARN_AFTER - weeks) * WEEK)) };
  if (plan && week && isLightWeek(plan, week) && weeks > 0) return { kind: 'plan', weeks, close: until(addDays(monday, WEEK)) };
  return null;
}
