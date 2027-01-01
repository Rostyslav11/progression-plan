import { deloadOf, fullDayOf, lastDayOf, lightId, lightOn, refit, remark } from '@/shared/light';
import type { Light, Session } from '@/shared/records';
import type { Store } from './store';
import type { Training } from './training';

/**
 * Saves or takes back an answer about light days. Workouts of those days that are on the phone
 * already keep what was logged, and what is still to do gets its new number of sets.
 */
export async function answerLight(store: Store, training: Training, light: Light, today: string, isBack = false) {
  await (isBack ? store.remove('light', lightId(light)) : store.save('light', lightId(light), light));
  const known = { ...training, answers: store.list('light') };
  for (const session of training.sessions) {
    if (session.day < today || session.day < light.from || session.day > lastDayOf(light)) continue;
    if (refit(session, known) !== session) await store.update('session', session.id, (latest) => refit(latest ?? session, known));
  }
}

/** Makes one workout a deload, or a full one again. Works before it, during it and after it. */
export async function setDeload(store: Store, training: Training, { id, day }: Session, on: boolean) {
  const [light, full] = [deloadOf(day), fullDayOf(day)];
  const isSaved = (answer: Light) => store.list('light').some((item) => lightId(item) === lightId(answer));
  const give = (answer: Light) => store.save('light', lightId(answer), answer);
  if (isSaved(on ? full : light)) await store.remove('light', lightId(on ? full : light));
  // A day in a longer light time needs an answer of its own to be full.
  if (on) await give(light);
  else if (lightOn(training.plan, store.list('light'), day).length > 0) await give(full);
  const known = { ...training, answers: store.list('light') };
  // A workout that is not saved yet follows the answer by itself.
  if (training.sessions.some((session) => session.id === id)) await store.update('session', id, (latest) => remark(latest!, known));
}
