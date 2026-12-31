import { AREA_ORDER, areaOf, type Area } from './areas';
import { addDays, daysBetween, type Day } from './dates';
import { hardSets, type History } from './history';
import { easier } from './levels';
import { overview } from './progress';
import { isLightWeek, LIGHT_SHARE } from './progression';
import type { BodyWeight, Entry, Exercise, Goal, Light, Pain, Plan, PlanItem, Session } from './records';
import { defaultGoal } from './target';
import { listText } from './text';
import { goalInWeek, planDayOn, planItemFor, planWeek, weekAround, weekdayOf, type Eased } from './workout';

/** Light days: the same weights with half the sets, for all of the training or a part of it. */

/** This many hard weeks in a row are enough. */
const HARD_WEEKS = 5;
/** Weeks to look back at for how much a full week is. */
const WEEKS_BACK = 8;
/** An answer counts for this long, and so does a light week that is over. */
const RESTED_DAYS = 14;
export const WEEK = 7;

type Exercises = ReadonlyMap<string, Exercise>;

export const lightId = ({ answer, from, areas }: Pick<Light, 'answer' | 'from' | 'areas'>): string => [answer, from, ...areas].join('-');

export const lastDayOf = ({ from, days }: Pick<Light, 'from' | 'days'>): Day => addDays(from, days - 1);

const covers = (item: Light, day: Day) => item.from <= day && day <= lastDayOf(item);

/** How a part of the training is done on one day. */
type Mode = 'hard' | 'light' | 'plan' | 'usual';

/** `plan` is a week that the plan itself keeps light, and `usual` one that is trained in full all the same. */
export function modeOn(plan: Plan | null, answers: readonly Light[], day: Day, area: Area): Mode {
  const has = (answer: Light['answer']) => answers.some((item) => item.answer === answer && item.areas.includes(area) && covers(item, day));
  const week = plan && planWeek(plan, day);
  const isPlanned = plan !== null && Boolean(week) && isLightWeek(plan, week!);
  if (!isPlanned) return has('light') ? 'light' : 'hard';
  return has('usual') && !has('light') ? 'usual' : 'plan';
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

/** The last week before this one that the plan does not keep light. */
function fullWeekBefore(plan: Plan, week: number): number {
  for (let back = 1; back < plan.weeks; back += 1) {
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
    if (mode === 'usual') return { goal: goalInWeek(item, fullWeekBefore(plan, week)), light: false };
    return { goal, light: mode === 'plan' };
  };

/** The same for the whole week around a day, by weekday. */
export const goalsInWeekOf =
  (known: Known, day: Day) =>
  (item: PlanItem, weekday: number): Goal =>
    goalsOn(known, weekAround(day)[weekday - 1]!)(item).goal;

const isUntouched = (entry: Entry) => entry.sets.length === 0 && !entry.skipped && !entry.closed && !entry.unsure;

/** Gives the exercises of a saved workout that are still to do the goals of a day that became light, or is no longer. */
export function refit(session: Session, known: Known): Session {
  if (session.finished) return session;
  const { plan, answers, exercises, history } = known;
  const goalOf = goalsOn(known, session.day);
  let changed = false;
  const entries = session.entries.map((entry): Entry => {
    const exercise = exercises.get(entry.exercise);
    if (!exercise || !isUntouched(entry)) return entry;
    const isLight = isLightMode(modeOn(plan, answers, session.day, areaOf(exercise)));
    if (isLight === Boolean(entry.light)) return entry;
    changed = true;
    const { light, ...rest } = entry;
    const item = plan && planItemFor(plan, weekdayOf(session.day), exercise.id);
    if (item) return { ...rest, goal: goalOf(item).goal, ...(isLight && { light: true as const }) };
    const full = light ? defaultGoal(exercise) : (entry.goal ?? defaultGoal(exercise));
    return isLight ? { ...rest, goal: lighter(full, exercise, history), light: true } : { ...rest, goal: full };
  });
  return changed ? { ...session, entries } : session;
}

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

/** The next week that the plan keeps light, the running one included. */
export function plannedLightWeek(plan: Plan | null, today: Day): { week: number; monday: Day } | null {
  if (!plan) return null;
  for (let ahead = 0; ahead < plan.weeks; ahead += 1) {
    const monday = addDays(weekAround(today)[0]!, ahead * WEEK);
    const week = planWeek(plan, monday);
    if (week && isLightWeek(plan, week)) return { week, monday };
  }
  return null;
}

// ------------------------------------------------------------------ when to offer one

export type Reason = { area: Area; text: string };

type Look = Known & { sessions: readonly Session[]; weights: readonly BodyWeight[]; today: Day };

/** Full weeks in a row before this one, in which this part of the training got its usual share of sets. */
function hardWeeksBefore({ sessions, exercises, plan, answers, today }: Look, area: Area): number {
  const thisMonday = weekAround(today)[0]!;
  const weeks = Array.from({ length: WEEKS_BACK }, (_, index) => {
    const monday = addDays(thisMonday, -WEEK * (index + 1));
    const sunday = addDays(monday, WEEK - 1);
    const inWeek = sessions.filter((session) => session.day >= monday && session.day <= sunday);
    // Dates that are a guess cannot say how many weeks it has been.
    if (inWeek.some((session) => session.estimated)) return 0;
    if (lightOn(plan, answers, monday).includes(area)) return 0;
    return inWeek
      .flatMap((session) => session.entries)
      .filter((entry) => !entry.light && !entry.skipped && !entry.unsure)
      .filter((entry) => exercises.has(entry.exercise) && areaOf(exercises.get(entry.exercise)!) === area)
      .reduce((sum, entry) => sum + hardSets(entry.sets).length, 0);
  });
  const full = Math.max(...weeks);
  const firstEasy = weeks.findIndex((sets) => sets === 0 || sets <= full * LIGHT_SHARE);
  return firstEasy < 0 ? weeks.length : firstEasy;
}

const JOINTS = ['elbows', 'wrists', 'shoulders'] as const satisfies readonly (keyof Pain)[];

/** Joints that hurt in the last two workouts, both of them. */
function sore({ sessions, today }: Look): string[] {
  const [last, before] = sessions
    .filter((session) => !session.estimated && session.day <= today && session.entries.some((entry) => entry.sets.length > 0))
    .sort((a, b) => b.day.localeCompare(a.day));
  if (!last?.pain || !before?.pain || daysBetween(last.day, today) >= RESTED_DAYS) return [];
  return JOINTS.filter((joint) => last.pain![joint] > 0 && before.pain![joint] > 0);
}

/** A light day of this part between two days, both included. */
const isLightWithin = ({ plan, answers }: Look, area: Area, from: Day, to: Day) =>
  Array.from({ length: daysBetween(from, to) + 1 }, (_, index) => addDays(from, index)).some((day) => lightOn(plan, answers, day).includes(area));

/**
 * Which parts could do with a light week, and why. Nothing while one is on or already chosen,
 * nor for a while after one. A light week that the plan has coming up is reason enough to wait
 * when nothing hurts and nothing goes down.
 */
export function lightReasons(look: Look): Reason[] {
  const { answers, exercises, history, weights, today } = look;
  const down = overview(history, exercises, weights, today).now.filter(({ flag, lastDay }) => flag === 'down' && daysBetween(lastDay, today) < RESTED_DAYS);
  const joints = sore(look);
  return AREA_ORDER.flatMap((area): Reason[] => {
    const isPutOff = answers.some((item) => item.answer === 'later' && item.areas.includes(area) && covers(item, today));
    const isChosen = answers.some((item) => item.answer === 'light' && item.areas.includes(area) && item.from > today);
    if (isPutOff || isChosen || isLightWithin(look, area, addDays(today, -RESTED_DAYS), today)) return [];
    if (area === 'skills' && joints.length > 0) return [{ area, text: `${listText(joints.map(capital))} hurt in two workouts in a row` }];
    const names = down.filter(({ exercise }) => areaOf(exercise) === area).map(({ exercise }) => exercise.name);
    if (names.length >= 2) return [{ area, text: `${listNames(names)} went down` }];
    const weeks = hardWeeksBefore(look, area);
    if (weeks >= HARD_WEEKS && !isLightWithin(look, area, today, addDays(today, RESTED_DAYS))) return [{ area, text: `${weeks} hard weeks in a row` }];
    return [];
  });
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Names keep their capitals: "Leg press and Squat". */
function listNames(names: readonly string[]): string {
  const shown = names.slice(0, 3);
  return names.length > 3 ? `${shown.slice(0, 2).join(', ')} and ${names.length - 2} more` : `${shown.slice(0, -1).join(', ')} and ${shown.at(-1)}`;
}
