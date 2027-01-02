import { useState } from 'react';
import { MAX_KG, MIN_KG, parseKg, stepKg } from '@/shared/bodyweight';
import { formatLong, isDay, type Day } from '@/shared/dates';
import type { BodyWeight } from '@/shared/records';
import { useRecords, useServices, useToday } from '../services';
import { ChevronIcon, MinusIcon, PlusIcon } from './icons';

const latestUpTo = (entries: readonly BodyWeight[], day: Day) =>
  entries.reduce<BodyWeight | null>((best, entry) => (entry.day <= day && (!best || entry.day > best.day) ? entry : best), null);

type Props = { day: Day; onDay: (day: Day) => void };

/** Weighing in: starts at the last weight, so most days take two taps. */
export function WeightForm({ day, onDay }: Props) {
  const { store } = useServices();
  const today = useToday();
  const entries = useRecords('bodyweight');
  const [draft, setDraft] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const saved = entries.find((entry) => entry.day === day) ?? null;
  const start = saved ?? latestUpTo(entries, day) ?? entries[0] ?? null;
  const text = draft ?? start?.kg.toFixed(1) ?? '';
  const kg = parseKg(text);
  const isSaved = saved !== null && saved.kg === kg;

  function changeDay(value: string) {
    if (!isDay(value) || value > today) return;
    setDraft(null);
    setProblem(null);
    onDay(value);
  }

  async function run(work: Promise<void>, keep: string | null) {
    try {
      await work;
      setDraft(keep);
      setProblem(null);
    } catch {
      setProblem('This phone could not store it. Check that it has free space, then try again.');
    }
  }

  const step = (by: number) => kg !== null && setDraft(stepKg(kg, by).toFixed(1));
  const save = () => {
    if (kg === null) setProblem(`Type a weight between ${MIN_KG} and ${MAX_KG} kg.`);
    else void run(store.save('bodyweight', day, { day, kg }), null);
  };
  // The number stays in the box, so saving again brings back a slip.
  const remove = () => void run(store.remove('bodyweight', day), text);

  const when = day === today ? 'today' : formatLong(day);
  const hint = isSaved
    ? `Saved for ${formatLong(day)}`
    : start
      ? 'Starts at your last weight, so you only nudge it'
      : 'Type your weight once. After that you only nudge it';

  return (
    <form
      className="weigh"
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      <div className="weigh-day">
        <label className="day-pick">
          <span aria-hidden="true">
            <ChevronIcon size={18} weight={2.4} />
            {day === today ? 'Today' : formatLong(day)}
          </span>
          <input type="date" aria-label="Day" value={day} max={today} onChange={(event) => changeDay(event.target.value)} />
        </label>
        {saved && (
          <button type="button" className="text-button" onClick={remove}>
            Delete
          </button>
        )}
      </div>
      <div className="stepper">
        <button type="button" className="round" aria-label="0.1 kg less" disabled={kg === null} onClick={() => step(-0.1)}>
          <MinusIcon size={28} weight={3} />
        </button>
        <label className="big-number">
          <span className="fit" data-text={text || '0.0'}>
            <input
              inputMode="decimal"
              enterKeyHint="done"
              autoComplete="off"
              aria-label="Weight in kilograms"
              aria-describedby="weigh-hint"
              placeholder="0.0"
              value={text}
              onFocus={(event) => event.target.select()}
              onChange={(event) => setDraft(event.target.value)}
            />
          </span>
          <span aria-hidden="true">kg</span>
        </label>
        <button type="button" className="round" aria-label="0.1 kg more" disabled={kg === null} onClick={() => step(0.1)}>
          <PlusIcon size={28} weight={3} />
        </button>
      </div>
      <p id="weigh-hint" className={problem ? 'hint warn' : 'hint'} role="status">
        {problem ?? hint}
      </p>
      <button type="submit" className="button" disabled={isSaved}>
        {isSaved ? 'Saved' : saved ? 'Save change' : `Save weight${day === today ? '' : ` for ${when}`}`}
      </button>
    </form>
  );
}
