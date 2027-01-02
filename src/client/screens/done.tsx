import { formatLong } from '@/shared/dates';
import { routeTo } from '@/shared/paths';
import type { Pain } from '@/shared/records';
import { nextSteps, summarize, type Result, type Verdict } from '@/shared/summary';
import { setText, shapeText } from '@/shared/words';
import { isDeload, nextEntry } from '@/shared/workout';
import { navigate } from '../router';
import { useDay, useTraining, useWorkout } from '../training';
import { DownIcon, EqualIcon, PlusIcon, UpIcon } from '../ui/icons';
import { upsOf } from '../ui/progression';
import { ScreenHead } from '../ui/screen-head';

const JOINTS = [
  { key: 'elbows', label: 'Elbows' },
  { key: 'wrists', label: 'Wrists' },
  { key: 'shoulders', label: 'Shoulders' },
] as const;

const PAIN = ['None', 'Mild', 'Bad', 'Stop'] as const;

const NO_PAIN: Pain = { elbows: 0, wrists: 0, shoulders: 0 };
const ICONS: Record<Verdict, typeof UpIcon> = { record: UpIcon, up: UpIcon, same: EqualIcon, down: DownIcon, first: PlusIcon };

/** The same order as under Progress. */
const GROUPS: { title: string; verdicts: Verdict[] }[] = [
  { title: 'Up', verdicts: ['record', 'up'] },
  { title: 'Steady', verdicts: ['same'] },
  { title: 'Down', verdicts: ['down'] },
  { title: 'New', verdicts: ['first'] },
];

export function DoneScreen() {
  const day = useDay();
  const training = useTraining();
  const { session, update } = useWorkout(day, training);
  const results = summarize(session, training.exercises, training.history, training.weights);
  const groups = GROUPS.map(({ title, verdicts }) => ({ title, list: results.filter((item) => verdicts.includes(item.verdict)) }));
  const moves = results.flatMap(({ entry, exercise }) =>
    upsOf({ training, session, entry, exercise })
      .ups.filter((up) => up.ready && !entry.light)
      .map((up) => `${exercise.name}, next step: ${up.next}`),
  );
  const steps = [...moves, ...nextSteps(results)];
  const pain = session.pain ?? NO_PAIN;
  const home = routeTo('/', { day });

  const rows = (list: Result[]) => (
    <ul className="results">
      {list.map(({ entry, exercise, set, verdict, note }) => {
        const Icon = ICONS[verdict];
        return (
          <li key={entry.id}>
            <span aria-hidden="true" data-verdict={verdict}>
              <Icon size={18} weight={2.6} />
            </span>
            <span>
              <b>{[exercise.name, shapeText(set, training.bands).toLowerCase()].filter(Boolean).join(', ')}</b>
              <small>{note}</small>
            </span>
            <b>{setText(set, exercise)}</b>
          </li>
        );
      })}
    </ul>
  );

  return (
    <main className="screen tall">
      <ScreenHead
        title={session.finished ? 'How it went' : 'Workout summary'}
        detail={`${formatLong(day)}${isDeload(session) ? ', deload' : ''}`}
        fallback={home}
      />
      {results.length === 0 && <p>No sets logged yet.</p>}
      {results.length > 0 && (
        <section aria-label="Results">
          {groups[0]!.list.length === 0 && <p className="soft">Nothing above last time. That happens on most days.</p>}
          {groups.map(
            ({ title, list }) =>
              list.length > 0 && (
                <div key={title} className="result-group">
                  <h2>{title}</h2>
                  {rows(list)}
                </div>
              ),
          )}
        </section>
      )}
      {steps.length > 0 && (
        <section className="card">
          <h2>Next time</h2>
          {steps.map((step) => (
            <p key={step}>{step}</p>
          ))}
        </section>
      )}
      {!session.estimated && (
        <section>
          <h2>Any pain today?</h2>
          {JOINTS.map(({ key, label }) => (
            <div key={key} role="group" aria-label={label} className="pain">
              <span>{label}</span>
              <div className="choice">
                {PAIN.map((word, value) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={pain[key] === value}
                    onClick={() => void update((current) => ({ ...current, pain: { ...(current.pain ?? NO_PAIN), [key]: value } }))}
                  >
                    {word}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </section>
      )}
      <button
        type="button"
        className="button push-down"
        onClick={() => void update((current) => ({ ...current, finished: true })).then(() => navigate(home, { replace: true }))}
      >
        {session.finished ? 'Close' : nextEntry(session) ? 'Finish without the rest' : 'Done'}
      </button>
    </main>
  );
}
