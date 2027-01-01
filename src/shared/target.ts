import type { Day } from './dates';
import { bestOf, bodyKgOn, hardSets, lastLike, type Like, type Past } from './history';
import { harder } from './levels';
import type { Band, BodyWeight, Entry, Exercise, Goal, LoggedSet } from './records';

export const DEFAULT_STEP = 2.5;
export const stepOf = (exercise: Exercise): number => exercise.step ?? DEFAULT_STEP;

const FIRST_GOAL: Record<Exercise['measure'], Goal> = {
  weight: { sets: 2, from: 5, to: 8 },
  reps: { sets: 2, from: 3, to: 5 },
  hold: { sets: 3, from: 5, to: 6 },
};

/** For an exercise added on the spot, without a plan behind it. */
export const defaultGoal = (exercise: Exercise): Goal => ({ ...FIRST_GOAL[exercise.measure] });

export type Setting = {
  exercise: Exercise;
  entry: Entry;
  /** Earlier days of this exercise, newest first, without today. */
  past: readonly Past[];
  day: Day;
  gym: string | undefined;
  weights: readonly BodyWeight[];
  bands: readonly Band[];
};

/** What the sets of today can be compared with. */
export const likeOf = ({ entry, gym }: Setting, set: LoggedSet = {}): Like => ({
  machine: entry.machine,
  gym,
  level: set.level,
  band: set.band,
  side: set.side,
});

/**
 * Today's weight: the same as last time, or one step more once every planned set reached
 * the top of the range. "Last time" is judged by its best set, so one light set does not
 * pull the weight down. A light day keeps the weight.
 */
export function targetKg(setting: Setting): { kg: number | undefined; up: boolean } {
  const { exercise, day, weights } = setting;
  const goal = setting.entry.goal ?? defaultGoal(exercise);
  const last = lastLike(setting.past, exercise, likeOf(setting));
  const best = last && bestOf(last.sets, exercise, bodyKgOn(day, weights));
  if (!last || !best) return { kg: goal.kg, up: false };
  const kg = best.set.kg ?? 0;
  if (setting.entry.light) return { kg, up: false };
  const needed = Math.max(goal.sets, last.entry.goal?.sets ?? 0, 1);
  const reached = last.sets.filter((set) => (set.kg ?? 0) >= kg && (set.reps ?? 0) >= goal.to).length;
  return reached >= needed ? { kg: kg + stepOf(exercise), up: true } : { kg, up: false };
}

/** Which level and band the next set is likely to have. */
function nextShape(setting: Setting, done: LoggedSet[]): Pick<LoggedSet, 'level' | 'band'> {
  const { entry, past, bands } = setting;
  const goal = entry.goal;
  const before = done.at(-1);
  const lastTime = past.find((item) => item.sets.some((set) => set.level))?.sets.find((set) => set.level);
  const start = done[0]?.level ?? goal?.level ?? lastTime?.level ?? 'tuck';

  if (goal?.bandAfter !== undefined) {
    if (before?.band) return { level: before.level ?? start, band: before.band };
    if (done.length < goal.bandAfter) return { level: before?.level ?? start };
    const usedBand = past.flatMap((item) => item.sets).find((set) => set.band)?.band ?? bands[0]?.id;
    return { level: harder(start, goal.levelUp ?? 0), ...(usedBand && { band: usedBand }) };
  }
  const shape = before ?? (goal?.level ? { level: goal.level } : lastTime);
  return { level: shape?.level ?? start, ...(shape?.band && { band: shape.band }) };
}

/** The next set, filled in with what is most likely, so most sets only need a small nudge. */
export function draftSet(setting: Setting): LoggedSet {
  const { exercise, entry, past } = setting;
  const goal = entry.goal ?? defaultGoal(exercise);
  const done = hardSets(entry.sets);
  const before = done.at(-1);

  if (exercise.measure === 'weight') {
    const kg = before?.kg ?? targetKg(setting).kg;
    const lastSets = lastLike(past, exercise, likeOf(setting))?.sets.filter((set) => set.kg === kg) ?? [];
    const reps = lastSets[done.length]?.reps ?? before?.reps ?? lastSets.at(-1)?.reps ?? goal.from;
    return { ...(kg !== undefined && { kg }), reps };
  }

  const shape: LoggedSet = exercise.levels ? nextShape(setting, done) : {};
  if (exercise.measure === 'hold' && exercise.eachSide) shape.side = before?.side === 'left' ? 'right' : 'left';
  const lastSets = lastLike(past, exercise, likeOf(setting, shape))?.sets ?? [];
  const same = lastSets[done.length] ?? lastSets.at(-1);
  if (exercise.measure === 'hold') return { ...shape, seconds: goal.sets > 0 ? goal.to : (same?.seconds ?? 0) };
  if (exercise.bent) return { reps: same?.reps ?? goal.to, bent: same?.bent ?? 0 };
  return { ...shape, reps: exercise.levels ? goal.to : (same?.reps ?? goal.from) };
}
