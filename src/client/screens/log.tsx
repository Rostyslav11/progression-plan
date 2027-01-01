import { useRef, useState } from 'react';
import { bestOf, bodyKgOn, hardSets, isBestAtWeight, recordLike, scoreOf } from '@/shared/history';
import { routeTo } from '@/shared/paths';
import type { Entry, Exercise, LoggedSet } from '@/shared/records';
import { defaultGoal, draftSet, likeOf, stepOf, targetKg, type Setting } from '@/shared/target';
import { formatNumber } from '@/shared/text';
import { aimText, clock, goalText, setsText, setText, shapeText } from '@/shared/words';
import { addSet, bringBack, changeSet, closeEntry, entryState, nextEntry, removeEntry, removeSet, skipEntry, trustEntry } from '@/shared/workout';
import { useHoldTimer } from '../hold-timer';
import { restAfter, skipRest, startRest, useRest } from '../rest';
import { navigate, useQuery } from '../router';
import { useToday } from '../services';
import { settingOf, useDay, useTraining, useWorkout, type Training, type Workout } from '../training';
import { Choice } from '../ui/choice';
import { Counter, TwoCounters } from '../ui/counter';
import { asPast, Facts } from '../ui/facts';
import { ExerciseFigure } from '../ui/exercise-figure';
import { ChevronIcon, MinusIcon, PlusIcon, SwapIcon } from '../ui/icons';
import { ScreenLink } from '../ui/link';
import { TargetMuscles, targetText } from '../ui/muscle-map';
import { NumberBox } from '../ui/number-box';
import { hasProgression, Progression } from '../ui/progression';
import { RemoveButton } from '../ui/remove-button';
import { RepBar } from '../ui/rep-bar';
import { ScreenHead } from '../ui/screen-head';
import { scrollBehavior } from '../ui/scroll';
import { SkillPanel } from '../ui/skill-panel';

const NO_SPACE = 'This phone could not store it. Check that it has free space, then try again.';
/** A second tap within this time is the same tap, not another set. */
const DOUBLE_TAP_MS = 400;
const WARMUP_REST = 60;

const SIDES = [
  { value: 'left', label: 'Left' },
  { value: 'right', label: 'Right' },
] as const;

export function LogScreen() {
  const day = useDay();
  const id = useQuery('entry');
  const training = useTraining();
  const workout = useWorkout(day, training);
  const entry = workout.session.entries.find((item) => item.id === id);
  const exercise = entry && training.exercises.get(entry.exercise);
  const home = routeTo('/', { day });

  if (!entry || !exercise) {
    return (
      <main className="screen tall">
        <ScreenHead title="Not here any more" fallback={home} />
        <p>This exercise is not part of the workout.</p>
      </main>
    );
  }
  const props = { workout, training, entry, exercise };
  return entry.unsure ? <OldLine {...props} /> : <LogExercise key={entry.id} {...props} />;
}

type Props = { workout: Workout; training: Training; entry: Entry; exercise: Exercise };

function LogExercise({ workout, training, entry, exercise }: Props) {
  const { session, update } = workout;
  const today = useToday();
  const rest = useRest();
  const [draft, setDraft] = useState<LoggedSet | null>(null);
  const [editing, setEditing] = useState<number | null>(null);
  const [wantsMore, setWantsMore] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const savedAt = useRef(0);

  // While an old set is corrected, only the ones before it count as done.
  const earlier = editing === null ? entry : { ...entry, sets: entry.sets.slice(0, editing) };
  const setting = settingOf(training, session, earlier, exercise);
  const set = draft ?? draftSet(setting);
  const goal = entry.goal ?? defaultGoal(exercise);
  const done = hardSets(entry.sets).length;
  const skipped = entryState(entry) === 'skipped' && editing === null;
  const finished = entryState(entry) === 'done' && !wantsMore && editing === null;
  const next = nextEntry(session, entry.id);
  const nextName = next && training.exercises.get(next.exercise)?.name;

  const change = (part: Partial<LoggedSet>) => setDraft({ ...set, ...part });
  const timer = useHoldTimer((seconds) => change({ seconds }));

  function reset() {
    setDraft(null);
    setEditing(null);
    setWantsMore(false);
    setProblem(null);
    timer.stop();
  }

  const isDoubleTap = () => Date.now() - savedAt.current < DOUBLE_TAP_MS;

  async function run(work: Promise<void>) {
    try {
      await work;
      reset();
    } catch {
      setProblem(NO_SPACE);
    }
  }

  function save() {
    if (isDoubleTap()) return;
    if (exercise.measure === 'weight' && set.kg === undefined && !exercise.bodyweight) {
      setProblem('Set the weight first.');
      return;
    }
    savedAt.current = Date.now();
    const clean = cleaned(set);
    if (editing !== null) {
      void run(update((current) => changeSet(current, entry.id, editing, clean)));
      return;
    }
    if (session.day === today) startRest(clean.warmup ? WARMUP_REST : restAfter(exercise));
    void run(update((current) => addSet(current, entry.id, clean)));
  }

  async function skip() {
    try {
      await update((current) => skipEntry(current, entry.id));
      navigate(routeTo('/', { day: session.day }), { replace: true });
    } catch {
      setProblem(NO_SPACE);
    }
  }

  function goOn() {
    if (isDoubleTap()) return;
    navigate(next ? routeTo('/log', { day: session.day, entry: next.id }) : routeTo('/done', { day: session.day }), { replace: true });
  }

  return (
    <main className="screen log">
      <ScreenHead
        title={exercise.name}
        detail={[`${session.entries.indexOf(entry) + 1} of ${session.entries.length}`, targetText(exercise)].filter(Boolean).join(' · ')}
        fallback={routeTo('/', { day: session.day })}
        // A skill with levels has its own big figure further down.
        figure={!exercise.levels && <ExerciseFigure exercise={exercise} rounds={3} />}
      >
        <ScreenLink to={routeTo('/swap', { day: session.day, entry: entry.id })} className="icon-button" aria-label="Swap or skip">
          <SwapIcon />
        </ScreenLink>
      </ScreenHead>
      <Facts setting={setting} set={set} goalLine={goalText(goal, exercise)} top={goal.to} />

      <div className="set-card">
        {skipped ? (
          <b>Skipped</b>
        ) : finished ? (
          <b>{verdictOf(settingOf(training, session, entry, exercise))}</b>
        ) : rest > 0 && editing === null && timer.state === 'idle' ? (
          <>
            <span role="timer">
              Rest <b className="clock">{clock(rest)}</b>
            </span>
            <span>
              <button type="button" className="text-button" onClick={() => startRest(rest + 30)}>
                +30 s
              </button>
              <button type="button" className="text-button" onClick={skipRest}>
                Skip
              </button>
            </span>
          </>
        ) : (
          <>
            <span>
              <b>{editing === null ? setTitle(set, done, goal.sets) : `Correct set ${editing + 1}`}</b>
              {goal.sets > 0 && !set.warmup && `, ${aimText(goal)}`}
            </span>
            {exercise.measure !== 'weight' && editing === null && hasProgression({ training, session, entry, exercise }) && (
              <button type="button" className="text-button" onClick={() => document.getElementById('progression')?.scrollIntoView({ behavior: scrollBehavior() })}>
                Progression
              </button>
            )}
            {exercise.measure === 'weight' && (
              <button
                type="button"
                className="text-button"
                aria-pressed={Boolean(set.warmup)}
                onClick={() => (set.warmup ? setDraft(cleaned({ ...set, warmup: undefined })) : change({ warmup: true }))}
              >
                {set.warmup ? 'Count it' : 'Warm-up'}
              </button>
            )}
          </>
        )}
      </div>

      {!finished && !skipped && (
        <div className="log-body">
          <SetForm setting={setting} set={set} change={change} setDraft={setDraft} goal={goal.to} timer={timer} />
          {exercise.measure === 'weight' && <LoadRows {...{ training, entry, exercise, set, change }} day={session.day} />}
        </div>
      )}

      <SavedSets
        {...{ entry, exercise, editing }}
        bands={training.bands}
        onEdit={(index) => {
          timer.stop();
          setProblem(null);
          setEditing(index === editing ? null : index);
          setDraft(index === editing ? null : (entry.sets[index] ?? null));
        }}
      />
      {editing !== null ? (
        <button type="button" className="text-button" onClick={() => void run(update((current) => removeSet(current, entry.id, editing)))}>
          Delete this set
        </button>
      ) : (
        entryState(entry) === 'started' && (
          <button type="button" className="text-button" onClick={() => void run(update((current) => closeEntry(current, entry.id)))}>
            Enough of this one
          </button>
        )
      )}
      {entry.note && <p className="note soft">{entry.note}</p>}
      {editing === null && (
        <>
          <Progression {...{ training, session, entry, exercise }} />
          <TargetMuscles exercise={exercise} />
          <RemoveButton {...{ workout, entry }} name={exercise.name} />
        </>
      )}

      <footer className="log-foot">
        {problem && (
          <p className="warn" role="alert">
            {problem}
          </p>
        )}
        {skipped ? (
          <button type="button" className="button" onClick={() => void run(update((current) => bringBack(current, entry.id)))}>
            Bring it back
          </button>
        ) : finished ? (
          <>
            <button type="button" className="button" onClick={goOn}>
              {next ? `Next: ${nextName}` : 'Finish workout'}
            </button>
            <button type="button" className="text-button" onClick={() => setWantsMore(true)}>
              Log another set
            </button>
          </>
        ) : (
          <div className="log-buttons">
            {entryState(entry) === 'open' && editing === null && timer.state === 'idle' && (
              <button type="button" className="button quiet" aria-label={session.day === today ? 'Skip today' : 'Skip this exercise'} onClick={() => void skip()}>
                {exercise.measure === 'hold' || session.day !== today ? 'Skip' : 'Skip today'}
              </button>
            )}
            {exercise.measure === 'hold' && (
              <button type="button" className="button quiet" onClick={timer.state === 'idle' ? timer.start : timer.stop}>
                {timer.state === 'idle' ? 'Time it' : timer.state === 'ready' ? `Ready in ${timer.lead}` : 'Stop'}
              </button>
            )}
            <button type="button" className="button" onClick={save} disabled={timer.state === 'ready'}>
              {editing !== null ? 'Save change' : set.warmup ? 'Save warm-up' : `Save set ${done + 1}`}
            </button>
          </div>
        )}
      </footer>
    </main>
  );
}

/** Empty fields are left out: a set holds only what was logged. */
function cleaned(set: LoggedSet): LoggedSet {
  const known = Object.entries(set).filter(([key, value]) => value !== undefined && !(key === 'bent' && value === 0));
  return Object.fromEntries(known) as LoggedSet;
}

function setTitle(set: LoggedSet, done: number, planned: number): string {
  if (set.warmup) return 'Warm-up';
  return planned > done ? `Set ${done + 1} of ${planned}` : `Set ${done + 1}`;
}

/** What the sets mean for next time. */
function verdictOf(setting: Setting): string {
  const { exercise, entry } = setting;
  const sets = hardSets(entry.sets);
  if (sets.length === 0) return 'Done';
  const text = sets.map((set) => setText(set, exercise, true)).join(', ');
  if (exercise.measure !== 'weight') return `Done: ${text}`;
  const { kg, up } = targetKg({ ...setting, past: [asPast(setting)] });
  return kg === undefined ? text : `${text}. ${up ? 'Next time' : 'Stay at'} ${formatNumber(kg)} kg`;
}

type FormProps = {
  setting: Setting;
  set: LoggedSet;
  change: (part: Partial<LoggedSet>) => void;
  setDraft: (set: LoggedSet) => void;
  goal: number;
  timer: ReturnType<typeof useHoldTimer>;
};

function SetForm({ setting, set, change, setDraft, goal, timer }: FormProps) {
  const { exercise, bands } = setting;

  if (exercise.bent) {
    return (
      <>
        <TwoCounters straight={set.reps ?? 0} bent={set.bent ?? 0} onChange={change} />
        <p className="hint">Out of strength? Bend your knees and keep going.</p>
      </>
    );
  }
  if (!exercise.levels && exercise.measure !== 'hold') {
    const { title, detail } = barNote(setting, set, goal);
    return <RepBar reps={set.reps ?? 0} onReps={(reps) => change({ reps })} goal={goal} title={title} detail={detail} />;
  }

  const isHold = exercise.measure === 'hold';
  const value = (isHold ? set.seconds : set.reps) ?? 0;
  const hint =
    timer.state === 'ready' ? 'Get into position' : timer.state === 'running' ? (goal > 0 && value >= goal ? 'Target reached' : 'Hold') : goal > 0 ? `Target ${formatNumber(goal)}` : 'Your best try';
  return (
    <>
      {exercise.levels && (
        <SkillPanel
          skill={exercise.skill ?? 'planche'}
          level={set.level ?? 'tuck'}
          band={set.band}
          bands={bands}
          onLevel={(level) => change({ level })}
          onBand={(band) => setDraft(cleaned({ ...set, band }))}
        />
      )}
      {exercise.eachSide && <Choice label="Side" options={SIDES} value={set.side ?? 'left'} onChange={(side) => change({ side })} />}
      <Counter
        label={isHold ? 'Seconds' : 'Reps'}
        unit={isHold ? 's' : 'reps'}
        value={value}
        onChange={(amount) => {
          timer.stop();
          change(isHold ? { seconds: amount } : { reps: amount });
        }}
        hint={hint}
      />
    </>
  );
}

/** What the number on screen would mean, before it is saved. */
function barNote(setting: Setting, set: LoggedSet, goal: number): { title: string; detail: string } {
  const { exercise, past, weights, day } = setting;
  const like = likeOf(setting, set);
  const all = [asPast(setting), ...past];
  const record = recordLike(all, exercise, like, weights);
  const best = record ? setText(record.set, exercise) : null;
  const isOver = (set.reps ?? 0) >= goal;
  if (record && scoreOf(set, exercise, bodyKgOn(day, weights)) > record.score) return { title: 'New record', detail: `Was ${best}` };
  if (isOver && best && exercise.measure === 'weight' && isBestAtWeight(all, exercise, like, set)) {
    return { title: 'Over the bar', detail: `Most reps yet at ${formatNumber(set.kg ?? 0)} kg` };
  }
  if (isOver) return { title: 'Over the bar', detail: `Target was ${formatNumber(goal)}` };
  return { title: `${formatNumber(goal)} clears the bar`, detail: best ? `Record ${best}` : 'No record yet' };
}

type LoadProps = Pick<Props, 'training' | 'entry' | 'exercise'> & { set: LoggedSet; change: FormProps['change']; day: string };

function LoadRows({ training, entry, exercise, set, change, day }: LoadProps) {
  const machine = training.machines.find((item) => item.id === entry.machine);
  const step = stepOf(exercise);
  const kg = set.kg ?? 0;
  const label = exercise.bodyweight ? 'Weight added' : exercise.eachSide ? 'Weight, each side' : 'Weight';
  return (
    <div className="load-rows">
      {(exercise.sameGymOnly || entry.machine) && (
        <ScreenLink to={routeTo('/machines', { day, entry: entry.id })} className="row link-row">
          <span>
            <b>{machine?.name ?? 'Pick a machine'}</b>
            <small>{machine ? [machine.line, machine.setup].filter(Boolean).join(', ') : 'Each one has its own record'}</small>
          </span>
          {machine && 'Change'}
          <ChevronIcon size={18} />
        </ScreenLink>
      )}
      <div className="row">
        <span>{label}</span>
        <button type="button" className="step-button" aria-label={`${formatNumber(step)} kg less`} onClick={() => change({ kg: Math.max(0, kg - step) })}>
          <MinusIcon size={22} weight={2.6} />
        </button>
        <span className="load-number">
          <NumberBox label="Weight in kilograms" value={set.kg} onChange={(next) => change({ kg: next })} /> kg
        </span>
        <button type="button" className="step-button" aria-label={`${formatNumber(step)} kg more`} onClick={() => change({ kg: kg + step })}>
          <PlusIcon size={22} weight={2.6} />
        </button>
      </div>
    </div>
  );
}

type SavedProps = Pick<Props, 'entry' | 'exercise'> & { bands: Training['bands']; editing: number | null; onEdit: (index: number) => void };

function SavedSets({ entry, exercise, bands, editing, onEdit }: SavedProps) {
  if (entry.sets.length === 0) return null;
  return (
    <ol className="saved-sets" aria-label="Saved sets">
      {entry.sets.map((set, index) => {
        const detail = set.warmup ? '' : [shapeText(set, bands), set.note].filter(Boolean).join(', ');
        return (
          <li key={index}>
            <button type="button" aria-pressed={index === editing} onClick={() => onEdit(index)}>
              <b>{set.warmup ? 'Warm-up' : `Set ${hardSets(entry.sets.slice(0, index + 1)).length}`}</b>
              <small>{detail || 'Tap to correct'}</small>
              <b>{setText(set, exercise)}</b>
              <ChevronIcon size={16} />
            </button>
          </li>
        );
      })}
    </ol>
  );
}

/** A line of the old log that could not be read for certain. */
function OldLine({ workout, training, entry, exercise }: Props) {
  const { session, update } = workout;
  const home = routeTo('/', { day: session.day });
  const best = bestOf(entry.sets, exercise, bodyKgOn(session.day, training.weights));
  const settle = (edit: typeof trustEntry) => void update((current) => edit(current, entry.id)).then(() => navigate(home, { replace: true }));
  return (
    <main className="screen tall">
      <ScreenHead title={exercise.name} fallback={home} />
      <section>
        <h2>You wrote</h2>
        <p className="card raw">{entry.raw ?? setsText(entry.sets, exercise)}</p>
        <p className="note">{entry.unsure}</p>
      </section>
      {best && (
        <section>
          <h2>Read as</h2>
          <p>{entry.sets.map((set) => setText(set, exercise)).join(', ')}</p>
        </section>
      )}
      <div className="push-down stack">
        <button type="button" className="button" onClick={() => settle(trustEntry)}>
          That is right, count it
        </button>
        <button type="button" className="button quiet" onClick={() => void update((current) => trustEntry(current, entry.id))}>
          Correct it
        </button>
        <button type="button" className="text-button" onClick={() => settle(removeEntry)}>
          Drop this line
        </button>
      </div>
    </main>
  );
}
