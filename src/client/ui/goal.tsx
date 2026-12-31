import { useState } from 'react';
import { MAX_KG, MIN_KG, parseKg } from '@/shared/bodyweight';
import { useServices } from '../services';

/** The weight to aim for. Leaving the box empty takes the goal away. */
export function Goal({ goalKg }: { goalKg: number | null }) {
  const { store } = useServices();
  const [text, setText] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  if (text === null) {
    return (
      <div className="row">
        <span>
          <b>Goal</b>
          <small>{goalKg === null ? 'Not set' : `${goalKg} kg`}</small>
        </span>
        <button type="button" className="chip" onClick={() => setText(goalKg?.toString() ?? '')}>
          {goalKg === null ? 'Set a goal' : 'Change'}
        </button>
      </div>
    );
  }

  async function save(value: string) {
    const next = value.trim() === '' ? null : parseKg(value);
    if (next === null && value.trim() !== '') {
      setProblem(`Type a weight between ${MIN_KG} and ${MAX_KG} kg, or leave it empty for no goal.`);
      return;
    }
    try {
      await store.save('settings', 'app', { goalKg: next });
      setText(null);
      setProblem(null);
    } catch {
      setProblem('This phone could not store it. Check that it has free space, then try again.');
    }
  }

  return (
    <form
      className="row"
      onSubmit={(event) => {
        event.preventDefault();
        void save(text);
      }}
    >
      <label className="field">
        <b>Goal in kg</b>
        <input
          inputMode="decimal"
          enterKeyHint="done"
          autoComplete="off"
          autoFocus
          value={text}
          aria-describedby={problem ? 'goal-problem' : undefined}
          onChange={(event) => setText(event.target.value)}
        />
        {problem && (
          <small id="goal-problem" className="warn" role="alert">
            {problem}
          </small>
        )}
      </label>
      <button type="submit" className="chip">
        Save
      </button>
    </form>
  );
}
