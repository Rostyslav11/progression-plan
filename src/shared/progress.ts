import { daysBetween, type Day } from './dates';
import { bestOf, bodyKgOn, comparable, hardSets, type History, type Past } from './history';
import { LEVEL_ORDER, LEVELS, type Level } from './levels';
import type { BodyWeight, Entry, Exercise, LoggedSet, Session } from './records';
import { counted } from './text';
import { setText } from './words';

/** What goes up and what goes down. A flag never rests on one day alone. */

/** More than this under the best counts as low. Less is what one good or bad day does. */
const LOW_SHARE = 0.05;
/** Few reps or seconds: one rep of five is already 20%, so these take the place of the share. */
const LOW_STEP = { weight: 0, reps: 1, hold: 2 } as const;
/** This many more sets for the same muscles beforehand, and two days cannot be compared. */
const TIRED_SETS = 1;
/** Down means lately. Against an older best it is only stalled. */
const RECENT_DAYS = 84;
const STALLED_DAYS = 21;
/** Not done for this long: it is no longer part of the training. */
export const ACTIVE_DAYS = 28;

type Exercises = ReadonlyMap<string, Exercise>;

/** One day of an exercise, with only the sets that belong to its series. */
export type Point = {
  session: Session;
  entry: Entry;
  day: Day;
  sets: LoggedSet[];
  best: LoggedSet;
  score: number;
  /** Better than every day before it. */
  record: boolean;
  /** Hard sets for the same muscles earlier in that workout. */
  tired: number;
};

export type Shape = Pick<LoggedSet, 'level' | 'band' | 'side'>;

/** Days that can be compared with each other, oldest first. */
export type Series = { key: string; shape: Shape; points: Point[] };

/** 1 when both work the same muscles, 0 when they share none. */
function overlap(a: Exercise, b: Exercise): number {
  const other: Partial<Record<string, number>> = b.muscles ?? {};
  return Math.min(1, Object.entries(a.muscles ?? {}).reduce((sum, [muscle, share]) => sum + share * (other[muscle] ?? 0), 0));
}

const counts = (entry: Entry) => !entry.skipped && !entry.unsure && hardSets(entry.sets).length > 0;

/** What was done before this exercise in the same workout. */
const doneBefore = (session: Session, entry: Entry): Entry[] => {
  const at = session.entries.findIndex((item) => item.id === entry.id);
  return session.entries.slice(0, Math.max(0, at)).filter(counts);
};

/** The name of the exercise right before this one, or null when it came first. */
export const cameAfter = ({ session, entry }: Pick<Point, 'session' | 'entry'>, exercises: Exercises): string | null => {
  const last = doneBefore(session, entry).at(-1);
  return last ? (exercises.get(last.exercise)?.name ?? null) : null;
};

function tiredSets(session: Session, entry: Entry, exercise: Exercise, exercises: Exercises): number {
  return doneBefore(session, entry).reduce((sum, item) => {
    const other = exercises.get(item.exercise);
    return other ? sum + hardSets(item.sets).length * overlap(exercise, other) : sum;
  }, 0);
}

const shapeOf = (set: LoggedSet, exercise: Exercise): Shape => ({
  ...(exercise.levels && set.level && { level: set.level }),
  ...(exercise.levels && set.band && { band: set.band }),
  ...(exercise.measure === 'hold' && exercise.eachSide && set.side && { side: set.side }),
});

const keyOf = ({ level, band, side }: Shape) => [level, band, side].join('/');

function markRecords(points: Omit<Point, 'record'>[]): Point[] {
  let best = 0;
  return points.flatMap((point): Point[] => {
    // A hair more is rounding, not a record.
    const record = best > 0 && point.score > best * 1.0001;
    // A light day is easy on purpose. It only counts when it went better than ever.
    if (point.entry.light && !record) return [];
    best = Math.max(best, point.score);
    return [{ ...point, record }];
  });
}

/**
 * Splits the past of an exercise into series that can be compared: one for each level, band
 * and side. The first is what the latest workout began with. Days on another machine or in
 * another gym than the latest one are left out.
 */
export function seriesOf(past: readonly Past[], exercise: Exercise, exercises: Exercises, weights: readonly BodyWeight[]): Series[] {
  const [latest] = past;
  if (!latest) return [];
  const shapes = new Map(past.flatMap((item) => item.sets.map((set) => shapeOf(set, exercise))).map((shape) => [keyOf(shape), shape]));
  const order = past.flatMap((item) => item.sets.map((set) => keyOf(shapeOf(set, exercise))));
  return [...new Set(order)].flatMap((key): Series[] => {
    const shape = shapes.get(key)!;
    const like = { ...shape, machine: latest.entry.machine, gym: latest.session.gym };
    const points = past.flatMap((item): Omit<Point, 'record'>[] => {
      const { session, entry } = item;
      const sets = comparable(item, exercise, like);
      const best = bestOf(sets, exercise, bodyKgOn(session.day, weights));
      if (!best) return [];
      return [{ session, entry, day: session.day, sets, best: best.set, score: best.score, tired: tiredSets(session, entry, exercise, exercises) }];
    });
    const marked = markRecords(points.reverse());
    return marked.length > 0 ? [{ key, shape, points: marked }] : [];
  });
}

export const bestPoint = (points: readonly Point[]): Point | undefined =>
  points.reduce<Point | undefined>((best, point) => (!best || point.score > best.score ? point : best), undefined);

/** The most weight ever lifted, with the most reps at it. */
export function heaviestSet(points: readonly Point[]): { day: Day; set: LoggedSet } | null {
  const all = points.flatMap(({ day, sets }) => sets.filter((set) => set.reps).map((set) => ({ day, set })));
  const isOver = (a: LoggedSet, b: LoggedSet) => (a.kg ?? 0) - (b.kg ?? 0) || (a.reps ?? 0) - (b.reps ?? 0);
  return all.reduce<(typeof all)[number] | null>((best, item) => (!best || isOver(item.set, best.set) > 0 ? item : best), null);
}

export type Flag = 'up' | 'steady' | 'stalled' | 'down' | 'new';

export type Standing = {
  exercise: Exercise;
  flag: Flag;
  /** The set to show for it, and why, in a few words. */
  set: LoggedSet;
  note: string;
  lastDay: Day;
};

const isLow = (score: number, best: number, exercise: Exercise) => best - score > Math.max(best * LOW_SHARE, LOW_STEP[exercise.measure]) + 1e-9;

/** Someone who puts more weight on than ever before is not getting weaker, whatever the formula says. */
const beatenBy = (point: Point, earlier: readonly Point[], exercise: Exercise) =>
  exercise.measure !== 'weight' ||
  earlier.some((old) => old.sets.some((set) => (set.kg ?? 0) >= (point.best.kg ?? 0) && (set.reps ?? 0) >= (point.best.reps ?? 0)));

const lately = (points: readonly Point[], index: number): Point[] =>
  points.slice(0, index).filter((old) => daysBetween(old.day, points[index]!.day) <= RECENT_DAYS);

/** Low against the last months, and if so, also against days when the muscles were as tired? */
function lowAt(points: readonly Point[], index: number, exercise: Exercise): 'no' | 'order' | 'yes' {
  const point = points[index]!;
  const earlier = lately(points, index);
  const low = (days: readonly Point[]) => {
    const best = bestPoint(days);
    return best !== undefined && isLow(point.score, best.score, exercise) && beatenBy(point, days, exercise);
  };
  if (!low(earlier)) return 'no';
  return low(earlier.filter((old) => old.tired > point.tired - TIRED_SETS)) ? 'yes' : 'order';
}

/** A level without a band that is harder than all before, reached in one of the last two workouts. */
function newLevel(past: readonly Past[], exercise: Exercise): Level | null {
  if (!exercise.levels) return null;
  const hardest = (items: readonly Past[]) =>
    Math.max(-1, ...items.flatMap((item) => item.sets.map((set) => (set.level && !set.band ? LEVEL_ORDER.indexOf(set.level) : -1))));
  const before = hardest(past.slice(2));
  const now = hardest(past.slice(0, 2));
  return before >= 0 && now > before ? LEVEL_ORDER[now]! : null;
}

const timeText = (days: number) => (days < 63 ? counted(Math.max(1, Math.round(days / 7)), 'week') : counted(Math.round(days / 30.4), 'month'));

/** Where an exercise stands. Null when it was never done in a way that can be compared. */
export function standingOf(
  past: readonly Past[],
  exercise: Exercise,
  exercises: Exercises,
  weights: readonly BodyWeight[],
): Standing | null {
  const [series] = seriesOf(past, exercise, exercises, weights);
  const last = series?.points.at(-1);
  if (!series || !last || !past[0]) return null;
  const { points } = series;
  const base = { exercise, set: last.best, lastDay: past[0].session.day };
  const text = (point: Point) => setText(point.best, exercise);

  const level = newLevel(past, exercise);
  if (level) return { ...base, flag: 'up', note: `New level, ${LEVELS[level].toLowerCase()}` };
  if (points.length < 2) return { ...base, flag: 'new', note: past.length > 1 ? 'First time like this' : 'First time' };

  const recent = points.findLastIndex((point) => point.record);
  if (recent >= points.length - 2) {
    return { ...base, set: points[recent]!.best, flag: 'up', note: `Was ${text(bestPoint(points.slice(0, recent))!)}` };
  }

  const best = bestPoint(points)!;
  const age = daysBetween(best.day, last.day);
  const lows = points.length < 3 ? [] : [lowAt(points, points.length - 1, exercise), lowAt(points, points.length - 2, exercise)];
  if (lows.length > 0 && lows.every((low) => low === 'yes')) {
    const from = bestPoint(lately(points, points.length - 1))!;
    return { ...base, flag: 'down', note: `Was ${text(from)}, ${timeText(daysBetween(from.day, last.day))} before` };
  }
  if (lows.length > 0 && lows.every((low) => low !== 'no')) return { ...base, flag: 'steady', note: `Best ${text(best)}, when it came earlier` };

  const since = points.length - 1 - points.indexOf(best);
  if (age >= STALLED_DAYS && since >= 3) return { ...base, flag: 'stalled', note: `Best ${text(best)}, no better for ${timeText(age)}` };
  return { ...base, flag: 'steady', note: last.score >= best.score * 0.9999 ? 'Same as your best' : `Best ${text(best)}` };
}

export type Overview = {
  /** Exercises that are part of the training now, the latest first. */
  now: Standing[];
  /** The others, which rest or were replaced. */
  older: Standing[];
};

/** Every exercise with its flag. */
export function overview(
  history: History,
  exercises: Exercises,
  weights: readonly BodyWeight[],
  today: Day,
): Overview {
  const all = [...history].flatMap(([id, past]) => {
    const exercise = exercises.get(id);
    return (exercise && standingOf(past, exercise, exercises, weights)) || [];
  });
  all.sort((a, b) => b.lastDay.localeCompare(a.lastDay) || a.exercise.name.localeCompare(b.exercise.name));
  const isActive = ({ lastDay }: Standing) => daysBetween(lastDay, today) < ACTIVE_DAYS;
  return { now: all.filter(isActive), older: all.filter((standing) => !isActive(standing)) };
}
