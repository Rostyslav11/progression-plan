import { useMemo, useState } from 'react';
import { AREA_ORDER, areaOf, AREAS } from '@/shared/areas';
import { formatLong, isDay, type Day } from '@/shared/dates';
import { hardSets, lastLike } from '@/shared/history';
import { LEVELS } from '@/shared/levels';
import { deloadReminder, goalsInWeekOf, goalsOn, lightId } from '@/shared/light';
import { routeTo } from '@/shared/paths';
import type { Entry, Exercise, Goal, Plan, PlanDay, Session } from '@/shared/records';
import { draftSet, likeOf, targetKg } from '@/shared/target';
import { formatNumber, listText } from '@/shared/text';
import { setsOfWeek } from '@/shared/volume';
import { goalText, setsText } from '@/shared/words';
import {
  bringAllBack,
  bringBack,
  currentGym,
  entryState,
  hasOwnOrder,
  hasSets,
  isDeload,
  isInPlan,
  isSkipped,
  moveEntry,
  newSession,
  nextEntry,
  orderInPlan,
  planDayOn,
  planWeek,
  putBack,
  removeFromPlan,
  sessionOn,
  skipAll,
  skipEntry,
  weekAround,
  WEEKDAYS,
  weekdayOf,
} from '@/shared/workout';
import { useInstalled } from '../install';
import { setDeload } from '../light-days';
import { forgetRemoved, offerUndo, useRemoved, type Removed } from '../removed';
import { navigate } from '../router';
import { useRecords, useServices, useToday } from '../services';
import { settingOf, takeOut, useDay, useTraining, useWorkout, type Training, type Workout } from '../training';
import { ExerciseFigure } from '../ui/exercise-figure';
import { BodyIcon, CheckIcon, ChevronIcon, CloseIcon, FileIcon, MoonIcon, PencilIcon, PhoneIcon, PlusIcon, ScaleIcon, SkipIcon, TodayIcon, UndoIcon } from '../ui/icons';
import { ScreenLink } from '../ui/link';
import { SortList } from '../ui/sort-list';
import { WeekStrip } from '../ui/week-strip';
import { WorkoutProgress } from '../ui/workout-progress';

export function TodayScreen() {
  const { store } = useServices();
  const today = useToday();
  const day = useDay();
  const training = useTraining();
  const workout = useWorkout(day, training);
  const [editing, setEditing] = useState(false);
  const { session } = workout;
  const { plan } = training;
  const isToday = day === today;
  const isFuture = day > today;
  const isEmpty = session.entries.length === 0;
  const skipped = isSkipped(session);
  const canSkip = !editing && !session.finished && !session.estimated;
  const [problem, setProblem] = useState(false);
  const canSkipDay = canSkip && !skipped && !hasSets(session);
  // Also afterwards, for a workout that turned out to be one. Old days with guessed dates stay as they are.
  const canDeload = !editing && !skipped && !session.estimated;
  const isEasy = isDeload(session);
  const run = (work: Promise<unknown>) =>
    void work.then(
      () => setProblem(false),
      () => setProblem(true),
    );
  const change = (edit: (session: Session) => Session) => run(workout.update(edit));

  const inWeek = weekAround(today).includes(day);
  const next = !isFuture && !session.finished && !session.estimated ? nextEntry(session) : null;
  const isUnderWay = hasSets(session) && !session.estimated && !session.finished;
  // A day that is skipped as a whole comes back as a whole.
  const onSkip = canSkip && !skipped ? (entry: Entry) => change((latest) => (entry.skipped ? bringBack : skipEntry)(latest, entry.id)) : null;
  const list = { session, training, canLog: !isFuture, next, onSkip };

  return (
    <main className="screen today">
      <Header day={day} today={today} plan={plan} estimated={session.estimated} title={isEmpty ? emptyTitle(day, today, training) : session.title} />
      <WeekStrip day={day} today={today} training={training} />
      {isToday && !editing && !skipped && !hasSets(session) && !isEasy && <DeloadReminder today={today} training={training} />}
      {!isEmpty && skipped && !editing && (
        <div role="status" className="card skipped-note">
          <SkipIcon size={22} />
          <b>Day skipped</b>
          <button type="button" className="chip strong" onClick={() => change(bringAllBack)}>
            <UndoIcon size={18} />
            Bring it back
          </button>
        </div>
      )}
      {problem && (
        <p className="warn" role="alert">
          This phone could not store it. Try again.
        </p>
      )}
      {!isEmpty && !editing && !skipped && <LightNote training={training} session={session} />}
      {isUnderWay && !editing && <WorkoutProgress session={session} next={next && routeTo('/log', { day, entry: next.id })} />}
      {next && !editing && <NextUp {...list} entry={next} />}
      {isFuture && !isEmpty && !editing && !skipped && <DoToday day={day} today={today} training={training} />}
      {!editing && (
        <div className="day-actions">
          <FirstAction day={day} today={today} />
          {!isEmpty && canDeload && (
            <button type="button" aria-pressed={isEasy} onClick={() => run(setDeload(store, training, session, !isEasy))}>
              <i>{isEasy ? <CheckIcon size={24} weight={2.6} /> : <MoonIcon size={24} />}</i>
              Deload day
            </button>
          )}
          {!isEmpty && canSkipDay && (
            <button type="button" onClick={() => change(skipAll)}>
              <i>
                <SkipIcon size={24} />
              </i>
              Skip day
            </button>
          )}
          {!isEmpty && (
            <button type="button" onClick={() => setEditing(true)}>
              <i>
                <PencilIcon size={24} />
              </i>
              Edit
            </button>
          )}
        </div>
      )}
      {isEmpty ? (
        <NothingPlanned day={day} today={today} training={training} />
      ) : (
        <section className="workout">
          {editing ? (
            <>
              <div className="list-head">
                <h2>Put in order</h2>
                <button type="button" className="chip strong" onClick={() => setEditing(false)}>
                  <CheckIcon size={18} weight={2.6} />
                  Done
                </button>
              </div>
              <EditEntries workout={workout} training={training} />
            </>
          ) : (
            <>
              {next && session.entries.length > 1 && <h2>{hasSets(session) ? 'The workout' : 'After that'}</h2>}
              <Entries {...list} />
              <AddExercise day={day} />
            </>
          )}
          {hasSets(session) && !editing && (
            <ScreenLink to={routeTo('/done', { day })} className={next || session.finished ? 'button quiet' : 'button'}>
              {session.finished ? 'See how it went' : 'Finish workout'}
            </ScreenLink>
          )}
        </section>
      )}
      {!editing && (
        <div className="group">
          {inWeek && <WeekSets training={training} today={today} />}
          {isToday && <InstallHint />}
        </div>
      )}
      <UndoRemove workout={workout} training={training} />
    </main>
  );
}

/** What stands over a day without a workout. */
function emptyTitle(day: Day, today: Day, { plan, exercises }: Training): string {
  if (day > today) return 'Nothing planned for this day';
  if (day < today) return 'Nothing logged on this day';
  return plan && exercises.size > 0 ? 'Rest day' : 'No plan yet';
}

type HeaderProps = { day: Day; today: Day; plan: Plan | null; estimated: true | undefined; title: string };

/** The workout by its name, under the day it is for. The day opens the phone's own calendar. */
function Header({ day, today, plan, estimated, title }: HeaderProps) {
  const week = plan && planWeek(plan, day);
  const year = day.slice(0, 4) === today.slice(0, 4) ? '' : ` ${day.slice(0, 4)}`;
  const details = [estimated && 'date is a guess', week && plan.weeks > 1 && !estimated && `week ${week} of ${plan.weeks}`].filter(Boolean);
  return (
    <header className="day-head">
      <label className="date-pick">
        <span aria-hidden="true">
          {[formatLong(day) + year, ...details].join(', ')}
          <ChevronIcon size={16} weight={2.4} />
        </span>
        <input
          type="date"
          aria-label="Go to a day"
          value={day}
          onChange={(event) => isDay(event.target.value) && navigate(routeTo('/', { day: event.target.value }), { replace: true })}
        />
      </label>
      <h1>{title}</h1>
    </header>
  );
}

/** Weighing in today, or the way back to today from another day. */
function FirstAction({ day, today }: { day: Day; today: Day }) {
  const weight = useRecords('bodyweight').find((item) => item.day === today);
  if (day !== today) {
    return (
      <ScreenLink to="/" replace>
        <i>
          <TodayIcon size={24} />
        </i>
        Today
      </ScreenLink>
    );
  }
  return (
    <ScreenLink to="/weight">
      <i>
        <ScaleIcon size={24} />
      </i>
      {weight ? `${weight.kg.toFixed(1)} kg` : 'Weigh in'}
    </ScreenLink>
  );
}

function AddExercise({ day }: { day: Day }) {
  return (
    <ScreenLink to={routeTo('/swap', { day })} className="button quiet dashed">
      <PlusIcon size={22} />
      Add an exercise
    </ScreenLink>
  );
}

type EntriesProps = {
  session: Session;
  training: Training;
  canLog: boolean;
  /** The one to do now, which has a card of its own. */
  next: Entry | null;
  /** Skips an exercise, or brings it back. Null when this list only looks back. */
  onSkip: ((entry: Entry) => void) | null;
};

const canBeSkipped = (entry: Entry) => !entry.unsure && entry.sets.length === 0 && !entry.closed;

function Entries({ session, training, canLog, next, onSkip }: EntriesProps) {
  return (
    <ul className="entries-list">
      {session.entries.map((entry) => {
        const exercise = training.exercises.get(entry.exercise);
        if (entry === next && exercise) return null;
        if (!exercise) {
          return (
            <li key={entry.id}>
              <span className="entry">
                <b>{entry.exercise.replaceAll('-', ' ')}</b>
              </span>
            </li>
          );
        }
        return (
          <li key={entry.id}>
            <ScreenLink to={routeTo(canLog ? '/log' : '/exercise', { day: session.day, entry: entry.id })} className="entry" data-state={entryState(entry)}>
              <EntryRow {...{ session, entry, exercise, training }} />
            </ScreenLink>
            {onSkip && canBeSkipped(entry) && (
              <button type="button" className="round small" aria-label={`${entry.skipped ? 'Bring back' : 'Skip'} ${exercise.name}`} onClick={() => onSkip(entry)}>
                {entry.skipped ? <UndoIcon size={20} /> : <SkipIcon size={20} />}
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** What is different on a deload day, or which parts of this workout are light. */
function LightNote({ training, session }: { training: Training; session: Session }) {
  const parts = AREA_ORDER.filter((area) =>
    session.entries.some((entry) => entry.light && areaOf(training.exercises.get(entry.exercise) ?? {}) === area),
  );
  if (parts.length === 0) return null;
  return (
    <p className="light-note" role="status">
      {!isDeload(session) && <b>Deload for {listText(parts.map((area) => AREAS[area])).toLowerCase()}. </b>}
      {session.finished ? 'Logged as a deload, so it does not count as a drop' : 'Fewer sets. Go lighter if you like'}
    </p>
  );
}

/** Says when it has been a while. It never changes the workout, and it can be closed. */
function DeloadReminder({ today, training }: { today: Day; training: Training }) {
  const { store } = useServices();
  const reminder = useMemo(() => deloadReminder({ ...training, today }), [training, today]);
  if (!reminder) return null;
  const { kind, weeks, close } = reminder;
  return (
    <section className="card reminder" data-kind={kind} aria-labelledby="reminder">
      <MoonIcon size={22} />
      <div>
        <h2 id="reminder">{kind === 'plan' ? 'Your plan suggests a deload this week' : `${weeks} weeks without a deload`}</h2>
        <p>
          {kind === 'strong' ? 'Time for an easier week, so that you recover.' : kind === 'gentle' ? 'An easier week soon would do you good.' : 'Mark the days on which you want to go easy.'}
        </p>
      </div>
      <button type="button" className="icon-button" aria-label="Close the reminder" onClick={() => void store.save('light', lightId(close), close)}>
        <CloseIcon />
      </button>
    </section>
  );
}

/** How much of this week's work is done, and the way to see it by muscle. */
function WeekSets({ training, today }: { training: Training; today: Day }) {
  const { sessions, plan, exercises } = training;
  const { done, planned } = setsOfWeek(sessions, plan, exercises, today, goalsInWeekOf(training, today));
  if (done + planned === 0) return null;
  return (
    <ScreenLink to="/muscles" className="row link-row">
      <BodyIcon />
      <span>
        <b>Sets per muscle this week</b>
        <small>{planned > 0 ? `${formatNumber(done)} of ${formatNumber(planned)} sets done` : `${formatNumber(done)} sets done`}</small>
      </span>
      <ChevronIcon size={20} />
    </ScreenLink>
  );
}

type EditProps = { workout: Workout; training: Training };

/** The same list, to put in another order or take exercises out. */
function EditEntries({ workout, training }: EditProps) {
  const { store } = useServices();
  const today = useToday();
  const { session, update } = workout;
  const { plan } = training;
  const weekday = WEEKDAYS[weekdayOf(session.day)];
  const [isKept, setIsKept] = useState(false);
  const isOwn = hasOwnOrder(plan, session);

  const items = session.entries.map((entry) => {
    const exercise = training.exercises.get(entry.exercise);
    const name = exercise?.name ?? entry.exercise.replaceAll('-', ' ');
    const logged = hardSets(entry.sets).length > 0 && exercise ? setsText(hardSets(entry.sets), exercise) : '';
    return {
      id: entry.id,
      name,
      content: (
        <>
          <span>
            <b>{name}</b>
            <small>{logged || (entry.goal && exercise && goalText(entry.goal, exercise)) || 'No sets yet'}</small>
          </span>
          <button type="button" className="chip" aria-label={`Remove ${name}`} onClick={() => void takeOut(workout, entry, name).then(offerUndo)}>
            Remove
          </button>
        </>
      ),
    };
  });

  return (
    <>
      <SortList items={items} onMove={(id, to) => update((current) => moveEntry(current, id, to))} />
      {plan && isOwn && (
        <button
          type="button"
          className="text-button"
          onClick={() => void store.update('plan', 'app', (latest) => orderInPlan(latest ?? plan, session, today)).then(() => setIsKept(true))}
        >
          <CheckIcon size={18} weight={2.6} />
          Use this order every {weekday}
        </button>
      )}
      {isKept && !isOwn && <p className="note soft">Every {weekday} has this order now.</p>}
      <div className="group">
        {plan && (
          <ScreenLink to={routeTo('/plan', { weekday: String(weekdayOf(session.day)) })} className="row link-row">
            <TodayIcon />
            <span>
              <b>Change every {weekday}</b>
            </span>
            <ChevronIcon size={20} />
          </ScreenLink>
        )}
        <ScreenLink to={routeTo('/swap', { day: session.day })} className="row link-row">
          <PlusIcon />
          <span>
            <b>Add an exercise</b>
          </span>
          <ChevronIcon size={20} />
        </ScreenLink>
      </div>
    </>
  );
}

/** After an exercise was removed: take that back, or drop it from the plan as well. */
function UndoRemove({ workout, training }: EditProps) {
  const { store } = useServices();
  const today = useToday();
  const removed = useRemoved();
  const [problem, setProblem] = useState(false);
  if (!removed || removed.day !== workout.session.day) return null;
  const { day, entry, index, name, planBefore } = removed;
  const { plan } = training;
  const exercise = training.exercises.get(entry.exercise);
  const weekday = weekdayOf(day);
  const sets = entry.sets.length;

  async function run(work: Promise<void>, next: Removed | null) {
    try {
      await work;
      if (next) offerUndo(next);
      else forgetRemoved();
    } catch {
      setProblem(true);
    }
  }

  async function undo() {
    if (planBefore) await store.update('plan', 'app', () => planBefore);
    await workout.update((session) => putBack(session, entry, index));
  }

  return (
    <div role="status" className="undo">
      <p>
        <b>{name} removed</b>
        {problem
          ? 'This phone could not store it. Try again.'
          : planBefore
            ? `Not on any ${WEEKDAYS[weekday]} from now on`
            : sets > 0 && `With ${sets === 1 ? '1 set' : `${sets} sets`}`}
      </p>
      <button type="button" className="chip" onClick={() => void run(undo(), null)}>
        <UndoIcon size={18} />
        Undo
      </button>
      {plan && exercise && !planBefore && isInPlan(plan, weekday, exercise.id) && (
        <button
          type="button"
          className="text-button"
          onClick={() => void run(store.update('plan', 'app', (latest) => removeFromPlan(latest ?? plan, weekday, exercise, today)), { ...removed, planBefore: plan })}
        >
          Remove it from every {WEEKDAYS[weekday]}
        </button>
      )}
    </div>
  );
}

/** The rows show their movement a few times and then rest, so that the list stays calm. */
const ROW_ROUNDS = 3;

type RowProps = { session: Session; entry: Entry; exercise: Exercise; training: Training };

function lastText({ session, entry, exercise, training }: RowProps): string {
  const setting = settingOf(training, session, entry, exercise);
  const draft = draftSet(setting);
  const like = lastLike(setting.past, exercise, likeOf(setting, draft));
  if (like) return `Last time ${setsText(like.sets, exercise, draft.kg)}`;
  const other = setting.past[0];
  return other ? `Last time ${setsText(other.sets, exercise)}, not the same way` : 'First time';
}

function EntryRow(props: RowProps) {
  const { session, entry, exercise, training } = props;
  const state = entryState(entry);
  const machine = training.machines.find((item) => item.id === entry.machine)?.name;
  const sets = hardSets(entry.sets);
  const logged = sets.length > 0 ? setsText(sets, exercise) : '';
  const amount = logged || (state === 'skipped' || !entry.goal ? '' : goalText(entry.goal, exercise));
  // Sets with different weights already say so themselves.
  const kg = exercise.measure !== 'weight' || logged.includes('kg') ? undefined : (sets[0]?.kg ?? targetKg(settingOf(training, session, entry, exercise)).kg);
  const detail = entry.unsure ? 'Not certain, tap to check' : state === 'skipped' ? 'Skipped' : (machine ?? (state === 'done' && session.estimated ? (entry.note ?? '') : ''));
  return (
    <>
      <ExerciseFigure exercise={exercise} level={levelOf(props)} rounds={ROW_ROUNDS} />
      <span>
        <b>{exercise.name}</b>
        {(kg !== undefined || amount) && <span className="entry-amount">{[kg !== undefined && `${formatNumber(kg)} kg`, amount].filter(Boolean).join(', ')}</span>}
        {state === 'open' && !entry.unsure ? (
          <>
            <small>{lastText(props)}</small>
            {machine && <small>{machine}</small>}
          </>
        ) : (
          detail && <small className={entry.unsure ? 'warn' : undefined}>{detail}</small>
        )}
      </span>
      {state === 'done' && <CheckIcon size={22} weight={2.6} />}
    </>
  );
}

/** The level of a skill now: as logged today, or as the first set will be. */
const levelOf = ({ exercise, session, entry, training }: RowProps) =>
  exercise.levels ? (entry.sets[0]?.level ?? draftSet(settingOf(training, session, entry, exercise)).level) : undefined;

/** The planned holds in words, split where the band comes on. */
function goalLines(goal: Goal, exercise: Exercise, level: string | undefined, kg: number | undefined): string[] {
  const text = goalText(goal, exercise);
  if (exercise.measure === 'weight') return [kg === undefined ? text : `${formatNumber(kg)} kg, ${text}`];
  const name = level ? ` ${level.toLowerCase()}` : '';
  const free = goal.bandAfter ?? goal.sets;
  if (goal.sets <= free) return [text + name];
  return [goalText({ ...goal, sets: free }, exercise) + name, `then ${goalText({ ...goal, sets: goal.sets - free }, exercise)} with a band`];
}

/** The exercise to do now. The whole card starts it, apart from the button that skips it. */
function NextUp({ session, training, entry, onSkip }: EntriesProps & { entry: Entry }) {
  const exercise = training.exercises.get(entry.exercise);
  if (!exercise) return null;
  const row = { session, entry, exercise, training };
  const setting = settingOf(training, session, entry, exercise);
  const { level } = draftSet(setting);
  const lines = entry.goal ? goalLines(entry.goal, exercise, exercise.levels && level && LEVELS[level], targetKg(setting).kg) : [];
  const skip = onSkip && canBeSkipped(entry) ? onSkip : null;
  return (
    <section className="next" aria-label="Next" data-skip={skip !== null}>
      <ScreenLink to={routeTo('/log', { day: session.day, entry: entry.id })} className="next-up">
        <svg viewBox="0 0 120 120" aria-hidden="true" className="next-rings">
          <circle cx="110" cy="10" r="34" />
          <circle cx="110" cy="10" r="52" />
          <circle cx="110" cy="10" r="70" />
        </svg>
        <ExerciseFigure exercise={exercise} level={levelOf(row)} />
        <b>{exercise.name}</b>
        {lines.map((line) => (
          <span key={line}>{line}</span>
        ))}
        <small>{lastText(row)}</small>
        <span className="next-go">{entry.sets.length > 0 ? 'Go on' : 'Start'}</span>
      </ScreenLink>
      {skip && (
        <button type="button" className="next-skip" aria-label={`Skip ${exercise.name}`} onClick={() => skip(entry)}>
          Skip this one
        </button>
      )}
    </section>
  );
}

type DayProps = { day: Day; today: Day; training: Training };

/** Starts one day of the plan today, whatever weekday it belongs to. */
function useStart(today: Day, { plan, history, sessions, exercises, answers }: Training) {
  const { store } = useServices();
  return async (planDay: PlanDay | null) => {
    const week = (plan && planWeek(plan, today)) ?? 1;
    const session = newSession({ day: today, planDay, week, history, gym: currentGym(sessions), goalOf: goalsOn({ plan, answers, exercises, history }, today) });
    await store.update('session', today, () => session);
    navigate(planDay ? '/' : routeTo('/swap', { day: today }));
  };
}

const isFree = (sessions: Training['sessions'], day: Day) => {
  const session = sessionOn(sessions, day);
  return !session || !hasSets(session);
};

function DoToday({ day, today, training }: DayProps) {
  const start = useStart(today, training);
  const planDay = training.plan && planDayOn(training.plan, day);
  if (!planDay || !isFree(training.sessions, today)) return null;
  return (
    <button type="button" className="button quiet" onClick={() => void start(planDay)}>
      Do this one today
    </button>
  );
}

function NothingPlanned({ day, today, training }: DayProps) {
  const [choosing, setChoosing] = useState(false);
  const start = useStart(today, training);
  const { plan, exercises } = training;
  if (day !== today) return null;
  if (exercises.size === 0) {
    return (
      <>
        <div className="group">
          <ScreenLink to="/plan" className="row link-row">
            <TodayIcon />
            <span>
              <b>Make your plan</b>
              <small>Choose exercises for each day</small>
            </span>
            <ChevronIcon size={20} />
          </ScreenLink>
          <ScreenLink to="/data" className="row link-row">
            <FileIcon />
            <span>
              <b>Load your training</b>
              <small>Your plan and past workouts, from a file</small>
            </span>
            <ChevronIcon size={20} />
          </ScreenLink>
        </div>
        <button type="button" className="button quiet" onClick={() => void start(null)}>
          Start an empty workout
        </button>
      </>
    );
  }
  return (
    <section className="workout">
      <p className="soft">{plan ? 'Nothing is planned for today.' : 'You can still log a workout.'}</p>
      {plan && (
        <button type="button" className="button quiet" aria-expanded={choosing} onClick={() => setChoosing(!choosing)}>
          Do another day’s workout
        </button>
      )}
      {choosing && plan && (
        <div className="group">
          {plan.days
            .filter((item) => item.items.length > 0)
            .map((item) => (
              <button key={item.weekday} type="button" className="row link-row" onClick={() => void start(item)}>
                <span>
                  <b>{item.title}</b>
                  <small>{WEEKDAYS[item.weekday]}</small>
                </span>
                <ChevronIcon size={20} />
              </button>
            ))}
        </div>
      )}
      <button type="button" className="button quiet" onClick={() => void start(null)}>
        <PlusIcon size={22} />
        Start an empty workout
      </button>
    </section>
  );
}

function InstallHint() {
  const installed = useInstalled();
  if (installed) return null;
  return (
    <ScreenLink to="/install" className="row link-row">
      <PhoneIcon />
      <span>
        <b>Put it on your Home Screen</b>
        <small>Opens full screen, with its own icon</small>
      </span>
      <ChevronIcon size={20} />
    </ScreenLink>
  );
}
