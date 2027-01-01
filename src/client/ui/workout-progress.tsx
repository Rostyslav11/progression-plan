import type { Session } from '@/shared/records';
import { entryState } from '@/shared/workout';

/** How far the workout is: one piece of the line for each exercise, in their order. */
export function WorkoutProgress({ session }: { session: Session }) {
  const states = session.entries.map((entry) => entryState(entry));
  const count = (state: (typeof states)[number]) => states.filter((item) => item === state).length;
  const skipped = count('skipped');
  const text = `${count('done')} of ${states.length - skipped} done${skipped > 0 ? `, ${skipped} skipped` : ''}`;
  return (
    <div className="workout-progress">
      <p>{text}</p>
      <div aria-hidden="true">
        {states.map((state, index) => (
          <i key={index} data-state={state} />
        ))}
      </div>
    </div>
  );
}
