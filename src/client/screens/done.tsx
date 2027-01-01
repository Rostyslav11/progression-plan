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

const NO_PAIN: Pain = { elbows: 0, wrists: 0, shoulders: 0 };
const ICONS: Record<Verdict, typeof UpIcon> = { record: UpIcon, up: UpIcon, same: EqualIcon, down: DownIcon, first: PlusIcon };
const isUp = ({ verdict }: Result) => verdict === 'record' || verdict === 'up';

export function DoneScreen() {
  const day = useDay();
  const training = useTraining();
  const { session, update } = useWorkout(day, training);
  const results = summarize(session, training.exercises, training.history, training.weights);
  const above = results.filter(isUp);
  const below = results.filter((item) => !isUp(item));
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
            <span aria-hidden="true">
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
      <ScreenHead title={session.finished ? 'How it went' : 'Workout summary'} fallback={home} />
      <p className="soft">{formatLong(day)}{isDeload(session) && ', deload'}</p>
      {results.length === 0 && <p>No sets logged yet.</p>}
      {results.length > 0 && (
        <section aria-label="Results" className="over-under">
          {above.length > 0 ? rows(above) : <p className="soft">Nothing above last time. That happens on most days.</p>}
          <div aria-hidden="true" className="bar" />
          {rows(below)}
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
              {[0, 1, 2, 3].map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={pain[key] === value}
                  onClick={() => void update((current) => ({ ...current, pain: { ...(current.pain ?? NO_PAIN), [key]: value } }))}
                >
                  {value}
                </button>
              ))}
            </div>
          ))}
          <p className="note soft">0 is none, 3 is stop.</p>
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
