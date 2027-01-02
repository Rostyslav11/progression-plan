import { hardSets } from '@/shared/history';
import type { Route } from '@/shared/paths';
import type { Session } from '@/shared/records';
import { entryState } from '@/shared/workout';
import { PlayIcon } from './icons';
import { ScreenLink } from './link';

/** How far the workout is, in exercises and in sets, and the way to go on. */
export function WorkoutProgress({ session, next }: { session: Session; next: Route | null }) {
  const states = session.entries.map((entry) => entryState(entry));
  const count = (state: (typeof states)[number]) => states.filter((item) => item === state).length;
  const skipped = count('skipped');
  // Sets that were left out on purpose are not missing.
  const planned = session.entries.reduce((sum, entry, index) => {
    const done = hardSets(entry.sets).length;
    return sum + (states[index] === 'done' || states[index] === 'skipped' ? done : Math.max(done, entry.goal?.sets ?? 0));
  }, 0);
  const done = session.entries.reduce((sum, entry) => sum + hardSets(entry.sets).length, 0);
  return (
    <section className="workout-progress" aria-label="How far you are">
      <p>
        <b>
          {count('done')} of {states.length - skipped} exercises done
        </b>
        {skipped > 0 && <small>{skipped} skipped</small>}
      </p>
      {next && (
        <ScreenLink to={next} className="play" aria-label="Go on with the workout">
          <PlayIcon size={24} weight={2.4} />
        </ScreenLink>
      )}
      <p className="set-bar">
        <i aria-hidden="true" style={{ width: `${planned > 0 ? (done / planned) * 100 : 0}%` }} />
        <span>
          <b>{done}</b>/{planned} sets
        </span>
      </p>
    </section>
  );
}
