import { lastDayOf, lightId, refit } from '@/shared/light';
import type { Light } from '@/shared/records';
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
