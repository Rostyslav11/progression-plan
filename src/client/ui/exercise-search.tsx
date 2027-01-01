import { useState } from 'react';
import { commonBesides, musclesText } from '@/shared/common-exercises';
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

type PickProps = {
  exercise: Exercise;
  training: Training;
  isPicked: boolean;
  onPick: (exercise: Exercise) => void;
  /** Says what it is for, instead of how it went last time. */
  isCommon?: boolean;
};

export function PickRow({ exercise, training, isPicked, onPick, isCommon = false }: PickProps) {
  const last = training.history.get(exercise.id)?.[0];
  return (
    <button type="button" className="pick" aria-pressed={isPicked} onClick={() => onPick(exercise)}>
      <ExerciseFigure exercise={exercise} level={lastLevel(training, exercise)} />
      <span>
        <b>{exercise.name}</b>
        <small>{isCommon ? musclesText(exercise) : last ? `Last time ${setsText(last.sets, exercise, Infinity)}` : 'Not logged yet'}</small>
      </span>
      <i aria-hidden="true">{isPicked && <CheckIcon size={18} weight={3} />}</i>
    </button>
  );
}

/**
 * Every exercise this person has, then the common ones they do not have yet, and a way to
 * make a new one. A common one that is picked is not saved yet: `keepExercise` does that.
 */
export function ExerciseSearch({ training, picked, onPick }: { training: Training; picked: Exercise | null; onPick: (exercise: Exercise) => void }) {
  const [text, setText] = useState('');
  const { exercises, history } = training;
  const lastDay = (item: Exercise) => history.get(item.id)?.[0]?.session.day ?? '';
  const found = [...exercises.values()]
    .filter((item) => matches(item.name, text))
    .sort((a, b) => lastDay(b).localeCompare(lastDay(a)) || a.name.localeCompare(b.name));
  const common = commonBesides(exercises.values()).filter((item) => matches(`${item.name} ${musclesText(item)}`, text));
  const name = text.trim();
  const isNew = name.length > 1 && ![...found, ...common].some((item) => item.name.toLowerCase() === name.toLowerCase());
  return (
    <div className="stack">
      <label className="search">
        <SearchIcon size={20} />
        <input type="search" aria-label="Search exercises" placeholder="Search exercises" value={text} onChange={(event) => setText(event.target.value)} />
      </label>
      {found.map((item) => (
        <PickRow key={item.id} exercise={item} training={training} isPicked={picked?.id === item.id} onPick={onPick} />
      ))}
      {common.length > 0 && found.length > 0 && <h2 className="more-exercises">Not in your list yet</h2>}
      {common.map((item) => (
        <PickRow key={item.id} exercise={item} training={training} isPicked={picked?.id === item.id} onPick={onPick} isCommon />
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
