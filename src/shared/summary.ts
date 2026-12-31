import type { Day } from './dates';
import { bestOf, bodyKgOn, hardSets, isBestAtWeight, lastLike, recordLike, type History, type Like } from './history';
import type { BodyWeight, Entry, Exercise, LoggedSet, Session } from './records';
import { stepOf } from './target';
import { formatNumber } from './text';
import { setText } from './words';

/** Record and up go above the bar on screen, the rest below. */
export type Verdict = 'record' | 'up' | 'same' | 'down' | 'first';

export type Result = { entry: Entry; exercise: Exercise; set: LoggedSet; verdict: Verdict; note: string };

const likeSet = (session: Session, entry: Entry, set: LoggedSet): Like => ({
  machine: entry.machine,
  gym: session.gym,
  level: set.level,
  band: set.band,
});

/** The best set of each exercise, held against the record and the last time. */
export function summarize(
  session: Session,
  exercises: ReadonlyMap<string, Exercise>,
  history: History,
  weights: readonly BodyWeight[],
): Result[] {
  return session.entries.flatMap((entry): Result[] => {
    const exercise = exercises.get(entry.exercise);
    const bodyKg = bodyKgOn(session.day, weights);
    const best = exercise && !entry.skipped && !entry.unsure && bestOf(hardSets(entry.sets), exercise, bodyKg);
    if (!exercise || !best) return [];
    const { set, score } = best;
    const like = likeSet(session, entry, set);
    const past = before(history, exercise.id, session.day);
    const result = { entry, exercise, set };
    const record = recordLike(past, exercise, like, weights);
    if (!record) return [{ ...result, verdict: 'first', note: 'First time' }];
    const was = setText(record.set, exercise);
    if (score > record.score) return [{ ...result, verdict: 'record', note: `New record, was ${was}` }];
    if (exercise.measure === 'weight' && isBestAtWeight(past, exercise, like, set)) {
      return [{ ...result, verdict: 'up', note: `Most reps yet at ${formatNumber(set.kg ?? 0)} kg` }];
    }
    const last = lastLike(past, exercise, like);
    const lastBest = last && bestOf(last.sets, exercise, bodyKgOn(last.session.day, weights));
    const lastText = lastBest ? setText(lastBest.set, exercise) : was;
    if (lastBest && score > lastBest.score * 1.0001) return [{ ...result, verdict: 'up', note: `Last time ${lastText}` }];
    if (entry.light) return [{ ...result, verdict: 'same', note: `Light day, last time ${lastText}` }];
    if (lastBest && score < lastBest.score * 0.9999) return [{ ...result, verdict: 'down', note: `Last time ${lastText}` }];
    return [{ ...result, verdict: 'same', note: `Same as last time, record ${was}` }];
  });
}

/** Everything of an exercise before a day. */
export const before = (history: History, exercise: string, day: Day) =>
  (history.get(exercise) ?? []).filter((item) => item.session.day < day);

/** What the next workout changes: lifts where every planned set reached the top of the range. */
export function nextSteps(results: readonly Result[]): string[] {
  return results.flatMap(({ entry, exercise, set }) => {
    const goal = entry.goal;
    if (exercise.measure !== 'weight' || !goal || goal.sets === 0 || set.kg === undefined || entry.light) return [];
    const kg = set.kg;
    const reached = hardSets(entry.sets).filter((item) => (item.kg ?? 0) >= kg && (item.reps ?? 0) >= goal.to).length;
    return reached >= goal.sets ? [`${exercise.name} goes up to ${formatNumber(kg + stepOf(exercise))} kg`] : [];
  });
}
