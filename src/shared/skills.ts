import type { Day } from './dates';
import type { History, Past } from './history';
import { LEVEL_ORDER, type Level } from './levels';
import type { Band, Exercise, LoggedSet } from './records';
import { fullSetText } from './words';

/** The way from tuck to full, with what was reached at each level. */

export type LevelSkill = 'planche' | 'front-lever';

export type LevelBest = { exercise: Exercise; text: string; day: Day; band?: string };

export type LevelRow = {
  level: Level;
  bests: LevelBest[];
  /** The exercises that are done at this level without a band now. */
  now: Exercise[];
};

type At = { level: Level; set: LoggedSet; score: number };

/** One set can reach two levels: straight reps are full, the bent ones after them half lay. */
function levelsOf(set: LoggedSet, exercise: Exercise): At[] {
  if (exercise.bent) {
    return [
      ...(set.reps ? [{ level: 'full' as const, set: { reps: set.reps }, score: set.reps }] : []),
      ...(set.bent ? [{ level: 'half-lay' as const, set: { reps: set.bent }, score: set.bent }] : []),
    ];
  }
  const score = (exercise.measure === 'hold' ? set.seconds : set.reps) ?? 0;
  return set.level && score > 0 ? [{ level: set.level, set, score }] : [];
}

const onPath = (exercise: Exercise, skill: LevelSkill) => exercise.skill === skill && Boolean(exercise.levels || exercise.bent);

/** The level of the latest workout, by its first set without a band. */
function levelNow(past: readonly Past[], exercise: Exercise): Level | null {
  const sets = past[0]?.sets ?? [];
  const free = sets.find((set) => !set.band && levelsOf(set, exercise).length > 0);
  return free ? levelsOf(free, exercise)[0]!.level : null;
}

export function levelRows(skill: LevelSkill, history: History, exercises: ReadonlyMap<string, Exercise>, bands: readonly Band[]): LevelRow[] {
  const rows = new Map(LEVEL_ORDER.map((level): [Level, LevelRow] => [level, { level, bests: [], now: [] }]));
  for (const [id, past] of history) {
    const exercise = exercises.get(id);
    if (!exercise || !onPath(exercise, skill)) continue;
    const now = levelNow(past, exercise);
    if (now) rows.get(now)!.now.push(exercise);
    const best = new Map<string, At & { day: Day }>();
    for (const { session, sets } of past) {
      for (const set of sets) {
        for (const at of levelsOf(set, exercise)) {
          const key = `${at.level}/${set.band ?? ''}`;
          const old = best.get(key);
          if (!old || at.score >= old.score) best.set(key, { ...at, day: session.day });
        }
      }
    }
    // Without a band first, then from the lightest band to the strongest.
    const rank = (band: string | undefined) => (band === undefined ? -1 : bands.findIndex((item) => item.id === band));
    for (const { level, set, day } of [...best.values()].sort((a, b) => rank(a.set.band) - rank(b.set.band))) {
      const band = set.band && (bands.find((item) => item.id === set.band)?.name ?? set.band.replaceAll('-', ' '));
      rows.get(level)!.bests.push({ exercise, text: fullSetText(set, exercise), day, ...(band && { band }) });
    }
  }
  return [...rows.values()].reverse();
}
