import { useState } from 'react';
import { weeklyChange, weightAdvice } from '@/shared/bodyweight';
import { addDays, formatLong, type Day } from '@/shared/dates';
import { useRecords, useToday } from '../services';
import { Choice } from '../ui/choice';
import { Goal } from '../ui/goal';
import { ChevronIcon } from '../ui/icons';
import { ProgressTabs } from '../ui/tabs';
import { WeightChart } from '../ui/weight-chart';
import { WeightForm } from '../ui/weight-form';

const RANGES = [
  { value: 'month', label: '4 weeks', days: 28 },
  { value: 'quarter', label: '3 months', days: 91 },
  { value: 'all', label: 'All', days: Infinity },
] as const;
type Range = (typeof RANGES)[number]['value'];

/** Weigh-ins and where the weight is going. */
export function WeightScreen() {
  const today = useToday();
  const entries = useRecords('bodyweight');
  const goalKg = useRecords('settings')[0]?.goalKg ?? null;
  const [range, setRange] = useState<Range>('month');
  const [picked, setPicked] = useState<Day | null>(null);

  const days = RANGES.find((option) => option.value === range)!.days;
  const from = days === Infinity ? '0000-01-01' : addDays(today, 1 - days);
  const advice = weightAdvice(weeklyChange([...entries], today));
  const newestFirst = [...entries].sort((a, b) => b.day.localeCompare(a.day));

  return (
    <main className="screen">
      <h1>Progress</h1>
      <ProgressTabs current="/weight" />
      <WeightForm day={picked ?? today} onDay={(day) => setPicked(day === today ? null : day)} />
      {entries.length > 0 && (
        <section aria-labelledby="average">
          <Choice label="How far back" options={RANGES} value={range} onChange={setRange} />
          <div className="card">
            <h2 id="average">7-day average</h2>
            {newestFirst.some((entry) => entry.day >= from) ? (
              <WeightChart entries={entries} goalKg={goalKg} from={from} today={today} />
            ) : (
              <p className="empty">Nothing logged in this period. Choose a longer one.</p>
            )}
          </div>
          <p className={advice.tone === 'warn' ? 'note warn' : 'note'}>{advice.text}</p>
          <div className="group">
            <Goal goalKg={goalKg} />
          </div>
          <details className="entries">
            <summary>
              All weigh-ins ({entries.length})
              <ChevronIcon size={20} />
            </summary>
            <ul>
              {newestFirst.map((entry) => (
                <li key={entry.day}>
                  <button
                    type="button"
                    onClick={() => {
                      setPicked(entry.day === today ? null : entry.day);
                      window.scrollTo(0, 0);
                    }}
                  >
                    <span>{formatLong(entry.day)}</span>
                    <b>{entry.kg.toFixed(1)} kg</b>
                  </button>
                </li>
              ))}
            </ul>
          </details>
        </section>
      )}
    </main>
  );
}
