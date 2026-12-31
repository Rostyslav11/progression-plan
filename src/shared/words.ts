import { LEVELS } from './levels';
import type { Band, Exercise, Goal, LoggedSet } from './records';
import { formatNumber } from './text';

const n = formatNumber;
const range = (from: number, to: number) => (from === to ? n(to) : `${n(from)}–${n(to)}`);
const repsOf = (set: LoggedSet) => (set.reps === undefined ? '?' : n(set.reps) + (set.other === undefined ? '' : `/${n(set.other)}`));

/** "30 kg × 7.6", "6 s", "4 + 2". With `short`, lifts leave out the kg. */
export function setText(set: LoggedSet, exercise: Exercise, short = false): string {
  if (exercise.measure === 'hold') return set.seconds === undefined ? (set.note ?? '?') : `${n(set.seconds)} s`;
  if (exercise.measure === 'reps') return set.bent ? `${repsOf(set)} + ${n(set.bent)}` : repsOf(set);
  if (set.stack !== undefined) return `pin ${n(set.stack)} × ${repsOf(set)}`;
  if (set.kg === undefined || (exercise.bodyweight && set.kg === 0)) return `${repsOf(set)} reps`;
  return `${n(set.kg)}${short ? '' : ' kg'} × ${repsOf(set)}`;
}

const withReps = (text: string) => `${text} ${text === '1' ? 'rep' : 'reps'}`;

/** The same with "reps" where a number alone says too little: "6.5 reps". */
export const fullSetText = (set: LoggedSet, exercise: Exercise): string => {
  const text = setText(set, exercise);
  return exercise.measure === 'reps' ? withReps(text) : text;
};

const listOf = (parts: string[]) => (parts.length === 2 ? parts.join(' and ') : parts.join(', '));

/**
 * All sets of one day in a few words: "7.6 and 6" at one weight, "40 × 13, 50 × 8" at two.
 * `nowKg` is the weight on screen: "8 and 8 reps" at the same one, "8 and 8 at 30 kg" at another.
 */
export function setsText(sets: readonly LoggedSet[], exercise: Exercise, nowKg?: number): string {
  const [first] = sets;
  if (exercise.measure === 'weight' && first && sets.every((set) => set.kg === first.kg && set.stack === first.stack)) {
    const reps = listOf(sets.map(repsOf));
    if (nowKg === undefined || first.kg === undefined) return reps;
    return first.kg === nowKg ? `${reps} reps` : `${reps} at ${n(first.kg)} kg`;
  }
  if (exercise.measure === 'hold' && sets.every((set) => set.seconds !== undefined)) {
    return `${listOf(sets.map((set) => n(set.seconds ?? 0)))} s`;
  }
  return sets.map((set) => setText(set, exercise, true)).join(', ');
}

/** All sets of a day on their own: "7.6 and 6 at 30 kg", "6 and 5 reps", "6, 6, 5 s" */
export function daySetsText(sets: readonly LoggedSet[], exercise: Exercise): string {
  const text = setsText(sets, exercise);
  const kg = sets[0]?.kg;
  if (exercise.measure === 'hold' || sets.some((set) => set.kg !== kg || set.stack !== undefined)) return text;
  return kg ? `${text} at ${n(kg)} kg` : withReps(text);
}

/** "2 × 5–8", "3 × 6 s", "10 min" */
export function goalText(goal: Goal, exercise: Exercise): string {
  if (goal.sets === 0) return goal.minutes ? `${goal.minutes} min` : '';
  return `${goal.sets} × ${range(goal.from, goal.to)}${exercise.measure === 'hold' ? ' s' : ''}`;
}

export const aimText = (goal: Goal): string => (goal.from === goal.to ? `aim for ${n(goal.to)}` : `aim for ${n(goal.from)} to ${n(goal.to)}`);

const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

/** "Advanced tuck, light green band" */
export function shapeText(set: LoggedSet, bands: readonly Band[]): string {
  const band = set.band && (bands.find((item) => item.id === set.band)?.name ?? set.band.replaceAll('-', ' '));
  const side = set.side && (set.side === 'left' ? 'Left' : 'Right');
  const parts = [set.level && LEVELS[set.level], side, band && `${band} band`].filter((part): part is string => Boolean(part));
  return parts.map((part, index) => (index === 0 ? part : lower(part))).join(', ');
}

/** "1:05" */
export const clock = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
