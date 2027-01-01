import { useMemo, useState } from 'react';
import { AREA_ORDER, areaOf, AREAS } from '@/shared/areas';
import { formatLong, isDay, type Day } from '@/shared/dates';
import { hardSets, lastLike } from '@/shared/history';
import { LEVELS } from '@/shared/levels';
import { goalsInWeekOf, goalsOn, lightId, lightReasons, WEEK } from '@/shared/light';
import { routeTo } from '@/shared/paths';
import type { Entry, Exercise, Goal, Light, Plan, PlanDay, Session } from '@/shared/records';
import { draftSet, likeOf, targetKg } from '@/shared/target';
import { formatNumber, listText } from '@/shared/text';
import { setsOfWeek } from '@/shared/volume';
import { goalText, setsText } from '@/shared/words';
import {
  currentGym,
  entryState,
  hasOwnOrder,
  hasSets,
  isInPlan,
  moveEntry,
  newSession,
  nextEntry,
  orderInPlan,
  planDayOn,
  planWeek,
  putBack,
  removeFromPlan,
  sessionOn,
  weekAround,
  WEEKDAYS,
  weekdayOf,
} from '@/shared/workout';
import { useInstalled } from '../install';
import { forgetRemoved, offerUndo, useRemoved, type Removed } from '../removed';
import { navigate } from '../router';
import { useRecords, useServices, useToday } from '../services';
import { settingOf, takeOut, useDay, useTraining, useWorkout, type Training, type Workout } from '../training';
import { ExerciseFigure } from '../ui/exercise-figure';
import { CheckIcon, ChevronIcon, FileIcon, MoonIcon, PhoneIcon, PlusIcon, ScaleIcon, TodayIcon } from '../ui/icons';
import { ScreenLink } from '../ui/link';
import { SortList } from '../ui/sort-list';
import { WeekStrip } from '../ui/week-strip';
import { WorkoutProgress } from '../ui/workout-progress';

export function TodayScreen() {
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

  return (
    <main className="screen">
      <Header day={day} today={today} plan={plan} estimated={session.estimated} />
      <WeekStrip day={day} today={today} training={training} />
      {isToday && !editing && !hasSets(session) && <LightOffer today={today} training={training} />}
      {isEmpty ? (
        <NothingPlanned day={day} today={today} training={training} />
      ) : (
        <section className="workout">
          <div className="list-head">
            <h2>{session.title}</h2>
            <button type="button" className="text-button" aria-pressed={editing} onClick={() => setEditing(!editing)}>
              {editing ? 'Done' : 'Edit'}
            </button>
          </div>
          {hasSets(session) && !session.estimated && !editing && <WorkoutProgress session={session} />}
          {!editing && !session.finished && <LightNote day={day} today={today} training={training} session={session} />}
          {isFuture && !editing && <DoToday day={day} today={today} training={training} />}
          {editing ? <EditEntries workout={workout} training={training} /> : <Entries session={session} training={training} canLog={!isFuture} />}
          <ScreenLink to={routeTo('/swap', { day })} className="row link-row add-row">
            <PlusIcon size={22} />
            <span>
              <b>Add an exercise</b>
            </span>
          </ScreenLink>
          {hasSets(session) && !editing && (
            <ScreenLink to={routeTo('/done', { day })} className={nextEntry(session) || session.finished ? 'button quiet' : 'button'}>
              {session.finished ? 'See how it went' : 'Finish workout'}
            </ScreenLink>
          )}
        </section>
      )}
      {weekAround(today).includes(day) && !editing && <WeekSets training={training} today={today} />}
      {isToday && <InstallHint />}
      <UndoRemove workout={workout} training={training} />
    </main>
  );
}

function Header({ day, today, plan, estimated }: { day: Day; today: Day; plan: Plan | null; estimated: true | undefined }) {
  const weight = useRecords('bodyweight').find((item) => item.day === today);
  const [weekday, ...date] = formatLong(day).split(' ');
  const week = plan && planWeek(plan, day);
  const year = day.slice(0, 4) === today.slice(0, 4) ? '' : ` ${day.slice(0, 4)}`;
  const details = [estimated && 'date is a guess', week && plan.weeks > 1 && !estimated && `week ${week} of ${plan.weeks}`].filter(Boolean);
  return (
    <header className="top">
      <div>
        <h1>{weekday}</h1>
        <label className="date-pick">
          <span aria-hidden="true">
            {[date.join(' ') + year, ...details].join(', ')}
            <ChevronIcon size={16} weight={2.4} />
          </span>
          <input
            type="date"
            aria-label="Go to a day"
            value={day}
            onChange={(event) => isDay(event.target.value) && navigate(routeTo('/', { day: event.target.value }), { replace: true })}
          />
        </label>
      </div>
      {day === today ? (
        <ScreenLink to="/weight" className="chip">
          <ScaleIcon size={20} />
          {weight ? `${weight.kg.toFixed(1)} kg` : 'Weigh in'}
        </ScreenLink>
      ) : (
        <ScreenLink to="/" replace className="chip">
          Today
        </ScreenLink>
      )}
    </header>
  );
}

function Entries({ session, training, canLog }: { session: Session; training: Training; canLog: boolean }) {
  const next = canLog && !session.finished && !session.estimated ? nextEntry(session) : null;
  return (
    <ul className="entries-list">
      {session.entries.map((entry) => {
        const exercise = training.exercises.get(entry.exercise);
        if (!exercise) {
          return (
            <li key={entry.id} className="entry">
              <span className="load">?</span>
              <span>
                <b>{entry.exercise.replaceAll('-', ' ')}</b>
              </span>
            </li>
          );
        }
        const row = { session, entry, exercise, training };
        const content = entry === next ? <NextUp {...row} /> : <EntryRow {...row} />;
        return (
          <li key={entry.id}>
            <ScreenLink
              to={routeTo(canLog ? '/log' : '/exercise', { day: session.day, entry: entry.id })}
              className={entry === next ? 'next-up' : 'entry'}
              data-skill={exercise.skill}
              data-state={entryState(entry)}
            >
              {content}
            </ScreenLink>
          </li>
        );
      })}
    </ul>
  );
}

/** Which parts of this workout are light, and the way to change that. */
function LightNote({ day, today, training, session }: DayProps & { session: Session }) {
  const parts = AREA_ORDER.filter((area) =>
    session.entries.some((entry) => entry.light && areaOf(training.exercises.get(entry.exercise) ?? {}) === area),
  );
  if (parts.length === 0) return null;
  const all = session.entries.every((entry) => entry.light);
  const text = (
    <>
      <MoonIcon size={20} />
      <span>
        <b>{all ? 'Light day' : `Light for ${listText(parts.map((area) => AREAS[area])).toLowerCase()}`}</b>
        <small>Same weights, fewer sets</small>
      </span>
    </>
  );
  if (day < today) return <div className="row light-note">{text}</div>;
  return (
    <ScreenLink to="/light" className="row link-row light-note">
      {text}
      <ChevronIcon size={20} />
    </ScreenLink>
  );
}

/** Offers a light week when something asks for one. The answer is always the person's. */
function LightOffer({ today, training }: { today: Day; training: Training }) {
  const { store } = useServices();
  const reasons = useMemo(() => lightReasons({ ...training, today }), [training, today]);
  if (reasons.length === 0) return null;
  const areas = reasons.map(({ area }) => area);
  const later: Light = { from: today, days: WEEK, areas, answer: 'later' };
  return (
    <section className="card light-offer" aria-labelledby="light-offer">
      <h2 id="light-offer">Time for a light week?</h2>
      {reasons.map(({ area, text }) => (
        <p key={area}>
          <b>{AREAS[area]}</b> {text}
        </p>
      ))}
      <div>
        <ScreenLink to={routeTo('/light', { areas: areas.join(',') })} className="button">
          Choose days
        </ScreenLink>
        <button type="button" className="button quiet" onClick={() => void store.save('light', lightId(later), later)}>
          Not now
        </button>
      </div>
    </section>
  );
}

/** How much of this week's work is done, and the way to see it by muscle. */
function WeekSets({ training, today }: { training: Training; today: Day }) {
  const { sessions, plan, exercises } = training;
  const { done, planned } = setsOfWeek(sessions, plan, exercises, today, goalsInWeekOf(training, today));
  if (done + planned === 0) return null;
  return (
    <ScreenLink to="/muscles" className="row link-row week-sets">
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
          className="text-button keep-order"
          onClick={() => void store.update('plan', 'app', (latest) => orderInPlan(latest ?? plan, session, today)).then(() => setIsKept(true))}
        >
          Use this order every {weekday}
        </button>
      )}
      {plan && (
        <ScreenLink to={routeTo('/plan', { weekday: String(weekdayOf(session.day)) })} className="row link-row add-row">
          <TodayIcon />
          <span>
            <b>Change every {weekday}</b>
          </span>
          <ChevronIcon size={20} />
        </ScreenLink>
      )}
      {isKept && !isOwn && <p className="note soft">Every {weekday} has this order now.</p>}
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
        {state === 'open' && !entry.unsure ? (
          <>
            <small>{lastText(props)}</small>
            {machine && <small>{machine}</small>}
          </>
        ) : (
          <small className={entry.unsure ? 'warn' : undefined}>{detail}</small>
        )}
      </span>
      <span className="entry-amount">
        {kg !== undefined && <b>{formatNumber(kg)} kg</b>}
        {amount && (kg === undefined ? <b>{amount}</b> : <small>{amount}</small>)}
      </span>
      {state === 'done' && <CheckIcon size={20} weight={2.6} />}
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

function NextUp(props: RowProps) {
  const { session, entry, exercise, training } = props;
  const setting = settingOf(training, session, entry, exercise);
  const { level } = draftSet(setting);
  const lines = entry.goal ? goalLines(entry.goal, exercise, exercise.levels && level && LEVELS[level], targetKg(setting).kg) : [];
  return (
    <>
      <span className="next-top">
        <span>
          <b>{exercise.name}</b>
          {lines.map((line) => (
            <span key={line}>{line}</span>
          ))}
        </span>
        <ExerciseFigure exercise={exercise} level={levelOf(props)} />
      </span>
      <i aria-hidden="true" className="bar" />
      <span className="next-foot">
        <small>{lastText(props)}</small>
        <span className="next-go">
          {entry.sets.length > 0 ? 'Go on' : 'Start'}
          <ChevronIcon size={18} weight={2.6} />
        </span>
      </span>
    </>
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
  if (day !== today) return <p className="empty">{day > today ? 'Nothing planned for this day' : 'Nothing logged on this day'}</p>;
  if (exercises.size === 0) {
    return (
      <>
        <ScreenLink to="/plan" className="row link-row card-row">
          <TodayIcon />
          <span>
            <b>Make your plan</b>
            <small>Choose exercises for each day</small>
          </span>
          <ChevronIcon size={20} />
        </ScreenLink>
        <ScreenLink to="/data" className="row link-row card-row">
          <FileIcon />
          <span>
            <b>Load your training</b>
            <small>Your plan and past workouts, from a file</small>
          </span>
          <ChevronIcon size={20} />
        </ScreenLink>
        <button type="button" className="button quiet" onClick={() => void start(null)}>
          Start an empty workout
        </button>
      </>
    );
  }
  return (
    <section>
      <div className="card">
        <h2>{plan ? 'Rest day' : 'No plan yet'}</h2>
        <p>{plan ? 'Nothing is planned for today.' : 'You can still log a workout.'}</p>
      </div>
      {plan && (
        <button type="button" className="button quiet" aria-expanded={choosing} onClick={() => setChoosing(!choosing)}>
          Do another day’s workout
        </button>
      )}
      {choosing &&
        plan?.days
          .filter((item) => item.items.length > 0)
          .map((item) => (
            <button key={item.weekday} type="button" className="row link-row pick-row" onClick={() => void start(item)}>
              <span>
                <b>{item.title}</b>
                <small>{WEEKDAYS[item.weekday]}</small>
              </span>
              <ChevronIcon size={20} />
            </button>
          ))}
      <button type="button" className="text-button" onClick={() => void start(null)}>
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
