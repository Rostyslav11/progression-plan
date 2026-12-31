import { routeTo } from '@/shared/paths';
import type { Entry } from '@/shared/records';
import { offerUndo } from '../removed';
import { navigate } from '../router';
import { takeOut, type Workout } from '../training';

/** Takes the exercise on screen out of the workout and goes back to the list, where it can be undone. */
export function RemoveButton({ workout, entry, name }: { workout: Workout; entry: Entry; name: string }) {
  async function remove() {
    const removed = await takeOut(workout, entry, name);
    navigate(routeTo('/', { day: workout.session.day }), { replace: true });
    offerUndo(removed);
  }
  return (
    <button type="button" className="text-button remove" onClick={() => void remove()}>
      Remove from this workout
    </button>
  );
}
