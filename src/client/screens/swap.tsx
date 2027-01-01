import { useState } from 'react';
import { refit } from '@/shared/light';
import { routeTo } from '@/shared/paths';
import type { Exercise, Session } from '@/shared/records';
import { goalText } from '@/shared/words';
import { addExercise, alternatives, doLater, isInPlan, skipEntry, swapExercise, swapInPlan, weekdayOf } from '@/shared/workout';
import { navigate, useQuery } from '../router';
import { useServices, useToday } from '../services';
import { keepExercise, useDay, useTraining, useWorkout, type Training } from '../training';
import { Choice } from '../ui/choice';
import { ExerciseSearch, PickRow } from '../ui/exercise-search';
import { PlusIcon, SearchIcon, SkipIcon, TimerIcon } from '../ui/icons';
import { ScreenHead } from '../ui/screen-head';

const SCOPES = [
  { value: 'today', label: 'Today only' },
  { value: 'always', label: 'From now on' },
] as const;

/** Swap, skip or put off one exercise. Without one in the address, this adds an exercise. */
export function SwapScreen() {
  const { store } = useServices();
  const today = useToday();
  const day = useDay();
  const id = useQuery('entry');
  const training = useTraining();
  const { session, update } = useWorkout(day, training);
  const [picked, setPicked] = useState<Exercise | null>(null);
  const [scope, setScope] = useState<'today' | 'always'>('today');
  const [adding, setAdding] = useState(id === null);
  const [searching, setSearching] = useState(id === null);
  const [problem, setProblem] = useState(false);

  const { exercises, history, plan } = training;
  const entry = session.entries.find((item) => item.id === id);
  const current = entry && exercises.get(entry.exercise);
  const weekday = weekdayOf(day);
  const canChangePlan = !adding && current !== undefined && isInPlan(plan, weekday, current.id);
  const similar = current ? alternatives(current, [...exercises.values()], history).slice(0, 4) : [];
  const home = routeTo('/', { day });

  /** Makes the change, then opens the exercise that came in, if any. */
  async function apply(edit: (session: Session) => Session, comesIn?: Exercise) {
    const opens = comesIn?.id;
    try {
      if (comesIn) await keepExercise(store, training, comesIn);
      const before = new Set(session.entries.map((item) => item.id));
      let added: string | undefined;
      await update((latest) => {
        const next = edit(latest);
        added = opens && next.entries.find((item) => item.exercise === opens && !before.has(item.id))?.id;
        return next;
      });
      // A coming day only has a list so far.
      navigate(added && day <= today ? routeTo('/log', { day, entry: added }) : home, { replace: true });
    } catch {
      setProblem(true);
    }
  }

  async function confirm(exercise: Exercise) {
    if (adding || !entry) {
      // On a deload day an added exercise is easy too.
      const known = { ...training, exercises: new Map([...training.exercises, [exercise.id, exercise]]) };
      return apply((latest) => refit(addExercise(latest, exercise, history), known), exercise);
    }
    if (scope === 'always' && canChangePlan) {
      await store.update('plan', 'app', (latest) => swapInPlan(latest ?? plan!, weekday, current, exercise, today));
    }
    return apply((latest) => swapExercise(latest, entry.id, current, exercise, history), exercise);
  }

  const label = adding ? (day > today ? 'Add it to this day' : 'Add it') : scope === 'always' && canChangePlan ? 'Swap from now on' : 'Swap for today';
  return (
    <main className="screen tall">
      <ScreenHead title={adding ? 'Add an exercise' : 'Swap exercise'} fallback={home} />
      {!adding && current && entry && (
        <p>
          {current.name}
          {entry.goal && `, ${goalText(entry.goal, current)}`}
          <br />
          <span className="soft">{similar.length > 0 ? 'These train the same muscles.' : 'Find another one below.'}</span>
        </p>
      )}
      {!searching && (
        <div className="stack">
          {similar.map((item) => (
            <PickRow key={item.id} exercise={item} training={training} isPicked={picked?.id === item.id} onPick={setPicked} />
          ))}
          <button type="button" className="row link-row add-row" onClick={() => setSearching(true)}>
            <SearchIcon size={22} />
            <span>
              <b>Search all exercises</b>
            </span>
          </button>
        </div>
      )}
      {searching && <ExerciseSearch training={training} picked={picked} onPick={setPicked} />}
      {!adding && entry && !picked && (
        <div className="three">
          <button type="button" onClick={() => void apply((latest) => skipEntry(latest, entry.id))}>
            <SkipIcon />
            Skip today
          </button>
          <button type="button" onClick={() => void apply((latest) => doLater(latest, entry.id))}>
            <TimerIcon />
            Do it later
          </button>
          <button
            type="button"
            onClick={() => {
              setAdding(true);
              setSearching(true);
            }}
          >
            <PlusIcon />
            Add extra
          </button>
        </div>
      )}
      {problem && (
        <p className="warn" role="alert">
          This phone could not store it. Check that it has free space, then try again.
        </p>
      )}
      {picked && (
        <footer className="log-foot push-down">
          {canChangePlan && <Choice label="How long" options={SCOPES} value={scope} onChange={setScope} />}
          <button type="button" className="button" onClick={() => void confirm(picked)}>
            {label}
          </button>
          {exercises.has(picked.id) && isUnused(picked, training) && (
            <button type="button" className="text-button" onClick={() => void store.remove('exercise', picked.id).then(() => setPicked(null))}>
              Delete {picked.name} from the list
            </button>
          )}
        </footer>
      )}
    </main>
  );
}

/** Never logged and not planned, so nothing would point at it any more. */
const isUnused = ({ id }: Exercise, { sessions, plan }: Training) =>
  !sessions.some((session) => session.entries.some((entry) => entry.exercise === id)) &&
  !plan?.days.some((item) => item.items.some((planned) => planned.exercise === id));
