import { useState } from 'react';
import type { Exercise } from '@/shared/records';
import { freeSlug, matches, toSlug } from '@/shared/text';
import { setsText } from '@/shared/words';
import { useServices } from '../services';
import { lastLevel, type Training } from '../training';
import { Choice } from './choice';
import { ExerciseFigure } from './exercise-figure';
import { CheckIcon, SearchIcon } from './icons';

const COUNTED = [
  { value: 'weight', label: 'Weight' },
  { value: 'reps', label: 'Reps' },
  { value: 'hold', label: 'Seconds' },
] as const;

type PickProps = { exercise: Exercise; training: Training; isPicked: boolean; onPick: (exercise: Exercise) => void };

export function PickRow({ exercise, training, isPicked, onPick }: PickProps) {
  const last = training.history.get(exercise.id)?.[0];
  return (
    <button type="button" className="pick" aria-pressed={isPicked} onClick={() => onPick(exercise)}>
      <ExerciseFigure exercise={exercise} level={lastLevel(training, exercise)} />
      <span>
        <b>{exercise.name}</b>
        <small>{last ? `Last time ${setsText(last.sets, exercise, Infinity)}` : 'Not logged yet'}</small>
      </span>
      <i aria-hidden="true">{isPicked && <CheckIcon size={18} weight={3} />}</i>
    </button>
  );
}

/** Every exercise there is, by name, and a way to make a new one. */
export function ExerciseSearch({ training, picked, onPick }: { training: Training; picked: Exercise | null; onPick: (exercise: Exercise) => void }) {
  const [text, setText] = useState('');
  const { exercises, history } = training;
  const lastDay = (item: Exercise) => history.get(item.id)?.[0]?.session.day ?? '';
  const found = [...exercises.values()]
    .filter((item) => matches(item.name, text))
    .sort((a, b) => lastDay(b).localeCompare(lastDay(a)) || a.name.localeCompare(b.name));
  const name = text.trim();
  const isNew = name.length > 1 && !found.some((item) => item.name.toLowerCase() === name.toLowerCase());
  return (
    <div className="stack">
      <label className="search">
        <SearchIcon size={20} />
        <input type="search" aria-label="Search exercises" placeholder="Search exercises" value={text} onChange={(event) => setText(event.target.value)} />
      </label>
      {found.map((item) => (
        <PickRow key={item.id} exercise={item} training={training} isPicked={picked?.id === item.id} onPick={onPick} />
      ))}
      {isNew && <NewExercise key={name} name={name} taken={[...exercises.keys()]} onMade={onPick} />}
    </div>
  );
}

function NewExercise({ name, taken, onMade }: { name: string; taken: string[]; onMade: (exercise: Exercise) => void }) {
  const { store } = useServices();
  const [measure, setMeasure] = useState<Exercise['measure']>('weight');
  const [withBody, setWithBody] = useState(false);

  async function make() {
    const exercise: Exercise = {
      id: freeSlug(toSlug(name), taken),
      name,
      measure,
      ...(measure === 'weight' && withBody && { bodyweight: true }),
    };
    await store.save('exercise', exercise.id, exercise);
    onMade(exercise);
  }

  return (
    <div className="card">
      <h2>New: {name}</h2>
      <Choice label="Counted in" options={COUNTED} value={measure} onChange={setMeasure} />
      {measure === 'weight' && (
        <label className="check">
          <input type="checkbox" checked={withBody} onChange={(event) => setWithBody(event.target.checked)} />
          My body weight counts too, as in pull-ups
        </label>
      )}
      <button type="button" className="button quiet" onClick={() => void make()}>
        Create it
      </button>
    </div>
  );
}
