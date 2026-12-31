import type { Day } from './dates';
import type { BodyWeight, Entry, Exercise, LoggedSet, Session } from './records';

/** One exercise on one past day. */
export type Past = { session: Session; entry: Entry; sets: LoggedSet[] };
export type History = ReadonlyMap<string, readonly Past[]>;

/** Used to rank pull-ups and dips while no body weight is logged. It never shows on screen. */
const NEUTRAL_BODY_KG = 75;

export const hardSets = (sets: readonly LoggedSet[]): LoggedSet[] => sets.filter((set) => !set.warmup);

const newestFirst = (a: Session, b: Session) => b.day.localeCompare(a.day) || b.id.localeCompare(a.id);

/** Every exercise with the days it was done, newest first. Skipped and unclear lines are left out. */
export function buildHistory(sessions: readonly Session[]): History {
  const history = new Map<string, Past[]>();
  for (const session of [...sessions].sort(newestFirst)) {
    for (const entry of session.entries) {
      const sets = hardSets(entry.sets);
      if (entry.skipped || entry.unsure || sets.length === 0) continue;
      const list = history.get(entry.exercise);
      if (list) list.push({ session, entry, sets });
      else history.set(entry.exercise, [{ session, entry, sets }]);
    }
  }
  return history;
}

/** The body weight closest to a day. */
export function bodyKgOn(day: Day, weights: readonly BodyWeight[]): number {
  let best: BodyWeight | undefined;
  for (const weight of weights) {
    const before = weight.day <= day;
    const bestBefore = best !== undefined && best.day <= day;
    if (!best || (before && (!bestBefore || weight.day > best.day)) || (!before && !bestBefore && weight.day < best.day)) best = weight;
  }
  return best?.kg ?? NEUTRAL_BODY_KG;
}

/**
 * How good a set is, as one number. Lifts use an estimated one-rep max, so sets with
 * different weights can be compared. Holds use seconds and the rest uses reps.
 */
export function scoreOf(set: LoggedSet, exercise: Exercise, bodyKg: number): number {
  if (exercise.measure === 'hold') return set.seconds ?? 0;
  const reps = set.reps ?? 0;
  // Bent-knee reps only decide between sets with the same number of straight ones.
  if (exercise.measure === 'reps') return reps + (set.bent ?? 0) / 1000;
  if (reps === 0) return 0;
  const load = (set.kg ?? set.stack ?? 0) + (exercise.bodyweight ? bodyKg : 0);
  return load * (1 + reps / 30);
}

/** What has to be equal before two sets say anything about each other. */
export type Like = {
  machine?: string | undefined;
  gym?: string | undefined;
  level?: LoggedSet['level'];
  band?: string | undefined;
  side?: LoggedSet['side'];
};

/** A machine that was not written down may have been this one, so it does not split the history. */
const sameWhenKnown = (a: string | undefined, b: string | undefined) => a === undefined || b === undefined || a === b;

/** The sets of one day that can be held against sets done like this. */
export function comparable({ session, entry, sets }: Past, exercise: Exercise, like: Like): LoggedSet[] {
  if (!sameWhenKnown(entry.machine, like.machine)) return [];
  if (exercise.sameGymOnly && !sameWhenKnown(session.gym, like.gym)) return [];
  return sets.filter(
    (set) =>
      (!exercise.levels || (set.level === like.level && set.band === like.band)) &&
      (like.side === undefined || set.side === undefined || set.side === like.side) &&
      // Pin numbers and kilograms cannot be compared.
      (exercise.measure !== 'weight' || set.stack === undefined),
  );
}

/** The last day with sets like these, holding only those sets. */
export function lastLike(past: readonly Past[], exercise: Exercise, like: Like): Past | null {
  for (const item of past) {
    const sets = comparable(item, exercise, like);
    if (sets.length > 0) return { ...item, sets };
  }
  return null;
}

export type Best = { set: LoggedSet; day: Day; score: number };

export function bestOf(sets: readonly LoggedSet[], exercise: Exercise, bodyKg: number): { set: LoggedSet; score: number } | null {
  let best: { set: LoggedSet; score: number } | null = null;
  for (const set of sets) {
    const score = scoreOf(set, exercise, bodyKg);
    if (score > 0 && (!best || score > best.score)) best = { set, score };
  }
  return best;
}

/** The best set ever among those that can be compared. An equal later one does not replace it. */
export function recordLike(past: readonly Past[], exercise: Exercise, like: Like, weights: readonly BodyWeight[]): Best | null {
  let record: Best | null = null;
  for (const item of past) {
    const best = bestOf(comparable(item, exercise, like), exercise, bodyKgOn(item.session.day, weights));
    if (best && (!record || best.score >= record.score)) record = { ...best, day: item.session.day };
  }
  return record;
}

/** True when no earlier set had this weight or more for this many reps or more. */
export function isBestAtWeight(past: readonly Past[], exercise: Exercise, like: Like, set: LoggedSet): boolean {
  const kg = set.kg ?? 0;
  const reps = set.reps ?? 0;
  return !past.some((item) => comparable(item, exercise, like).some((old) => (old.kg ?? 0) >= kg && (old.reps ?? 0) >= reps));
}
