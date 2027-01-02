import { useState } from 'react';
import { formatLong } from '@/shared/dates';
import { MUSCLES } from '@/shared/muscles';
import { routeTo } from '@/shared/paths';
import {
  addToPlan,
  changeItem,
  dayOf,
  dayText,
  emptyPlan,
  moveDay,
  moveItem,
  ownLists,
  renameDay,
  weekNow,
  withAmounts,
  withNote,
  type Amounts,
} from '@/shared/plan';
import { goalsMove, weekGoals } from '@/shared/progression';
import type { Exercise, Plan, PlanItem } from '@/shared/records';
import { goalText } from '@/shared/words';
import { half, plannedMuscleSets } from '@/shared/volume';
import { goalInWeek, planWeek, removeFromPlan, WEEKDAYS, weekdayOf } from '@/shared/workout';
import { goBack, navigate, useQuery } from '../router';
import { useServices, useToday } from '../services';
import { keepExercise, lastLevel, useTraining, type Training } from '../training';
import { ExerciseFigure } from '../ui/exercise-figure';
import { ExerciseSearch } from '../ui/exercise-search';
import { ChevronIcon, PlusIcon } from '../ui/icons';
import { ScreenLink } from '../ui/link';
import { BodyMap } from '../ui/muscle-map';
import { PlanWeeks } from '../ui/progression';
import { ScreenHead } from '../ui/screen-head';
import { SortList } from '../ui/sort-list';
import { Stepper } from '../ui/stepper';

const NUMBERS = [1, 2, 3, 4, 5, 6, 7];

/** What was just changed, so that a slip can be undone. */
type Undo = {
  weekday: number;
  text: string;
  before: Plan;
  /** The weekday to show again, when the day itself was moved. */
  from?: number;
};

type Props = {
  training: Training;
  plan: Plan;
  /** Stores a change of the plan. With a text it can be undone, on the screen of that weekday. */
  change: (edit: (plan: Plan) => Plan, undo?: Omit<Undo, 'before'>) => Promise<void>;
};

/** The plan: its week, one weekday of it, or one exercise of that day. Workouts already done never change here. */
export function PlanScreen() {
  const { store } = useServices();
  const today = useToday();
  const training = useTraining();
  const { plan, exercises } = training;
  const asked = useQuery('weekday');
  const weekday = NUMBERS.find((number) => String(number) === asked);
  const exercise = exercises.get(useQuery('exercise') ?? '');
  const isAdding = useQuery('add') !== null;
  const [undo, setUndo] = useState<Undo | null>(null);
  const [problem, setProblem] = useState(false);

  async function save(edit: (plan: Plan) => Plan, next: Undo | null) {
    try {
      await store.update('plan', 'app', (latest) => edit(latest ?? emptyPlan(today)));
      setUndo(next);
      setProblem(false);
    } catch {
      setProblem(true);
    }
  }

  if (!plan) {
    return (
      <main className="screen tall">
        <ScreenHead title="Your plan" fallback="/more" />
        <p>There is no plan yet.</p>
        <button type="button" className="button" onClick={() => void save((latest) => latest, null)}>
          Start with an empty week
        </button>
        <ScreenLink to="/data" className="text-button">
          Load one from a file
        </ScreenLink>
      </main>
    );
  }

  const props: Props = { training, plan, change: (edit, about) => save(edit, about ? { ...about, before: plan } : null) };
  const item = weekday && exercise && dayOf(plan, weekday)?.items.find((planned) => planned.exercise === exercise.id);
  return (
    <main className="screen tall">
      {weekday && item && exercise ? (
        <EditItem key={`${weekday}/${exercise.id}`} {...props} {...{ weekday, exercise, item }} />
      ) : weekday && isAdding ? (
        <AddItem {...props} weekday={weekday} />
      ) : weekday ? (
        <EditDay key={weekday} {...props} weekday={weekday} />
      ) : (
        <Week {...props} />
      )}
      {problem && (
        <p className="warn" role="alert">
          This phone could not store it. Check that it has free space, then try again.
        </p>
      )}
      {undo && undo.weekday === weekday && !item && !isAdding && (
        <div role="status" className="undo">
          <p>
            <b>{undo.text}</b>
          </p>
          <button type="button" className="chip" onClick={() => void save(() => undo.before, null).then(() => undo.from && navigate(toDay(undo.from), { replace: true }))}>
            Undo
          </button>
        </div>
      )}
    </main>
  );
}

const toDay = (weekday: number, more: Record<string, string> = {}) => routeTo('/plan', { weekday: String(weekday), ...more });

function Week({ training, plan }: Props) {
  const today = useToday();
  const week = weekNow(plan, today);
  return (
    <>
      <ScreenHead title="Your plan" detail={`${plan.name}, week ${week} of ${plan.weeks}`} fallback="/more" />
      <ul className="group plan-days">
        {NUMBERS.map((weekday) => {
          const day = dayOf(plan, weekday);
          const isRest = !day || day.items.length === 0;
          return (
            <li key={weekday} aria-current={weekday === weekdayOf(today) ? 'date' : undefined}>
              <ScreenLink to={toDay(weekday)} className="row link-row">
                <i aria-hidden="true">{WEEKDAYS[weekday]!.slice(0, 2)}</i>
                <span>
                  <b>{WEEKDAYS[weekday]}</b>
                  <small>{isRest ? 'Rest' : day.title}</small>
                  {!isRest && <small>{dayText(day, week)}</small>}
                </span>
                <ChevronIcon size={20} />
              </ScreenLink>
            </li>
          );
        })}
      </ul>
      <p className="note soft">Changes count for the workouts to come. What you have done stays as it was.</p>
      <PlannedMuscles {...{ training, plan, week }} />
    </>
  );
}

/** What this week of the plan adds up to for each muscle. */
function PlannedMuscles({ training, plan, week }: { training: Training; plan: Plan; week: number }) {
  const rows = plannedMuscleSets(plan, training.exercises, week).map(({ muscle, lifts, skills }) => ({ muscle, sets: lifts + skills }));
  const most = Math.max(...rows.map((row) => row.sets));
  if (most === 0) return null;
  return (
    <section aria-labelledby="planned">
      <h2 id="planned">Sets per muscle in week {week}</h2>
      <BodyMap
        share={(muscle) => {
          const sets = rows.find((row) => row.muscle === muscle)!.sets;
          return sets === 0 ? 0 : 0.2 + (0.8 * sets) / most;
        }}
      />
      <ul className="muscle-grid">
        {[...rows]
          .sort((a, b) => b.sets - a.sets)
          .map(({ muscle, sets }) => (
            <li key={muscle}>
              {MUSCLES[muscle]} <b>{half(sets)}</b>
            </li>
          ))}
      </ul>
    </section>
  );
}

function EditDay({ training, plan, change, weekday }: Props & { weekday: number }) {
  const { store } = useServices();
  const today = useToday();
  const { exercises, sessions } = training;
  const name = WEEKDAYS[weekday]!;
  const day = dayOf(plan, weekday);
  const week = weekNow(plan, today);
  const [title, setTitle] = useState(day?.title ?? '');
  const own = ownLists(sessions, weekday, today);
  const hasItems = day !== null && day.items.length > 0;

  const items = (day?.items ?? []).map((item) => {
    const exercise = exercises.get(item.exercise);
    const label = exercise?.name ?? item.exercise.replaceAll('-', ' ');
    return {
      id: item.exercise,
      name: label,
      content: (
        <>
          <ScreenLink to={toDay(weekday, { exercise: item.exercise })} className="plan-item">
            {exercise && <ExerciseFigure exercise={exercise} level={lastLevel(training, exercise)} rounds={3} />}
            <span>
              <b>{label}</b>
              <small>{(exercise && goalText(goalInWeek(item, week), exercise)) || 'Not this week'}</small>
            </span>
          </ScreenLink>
          {exercise && (
            <button
              type="button"
              className="chip"
              aria-label={`Remove ${label}`}
              onClick={() => void change((latest) => removeFromPlan(latest, weekday, exercise, today), { weekday, text: `${label} is off every ${name}` })}
            >
              Remove
            </button>
          )}
        </>
      ),
    };
  });

  return (
    <>
      <ScreenHead title={`Every ${name}`} detail={dayText(day, week)} fallback="/plan" />
      {own.map((session) => (
        <div key={session.id} className="card">
          <p>
            {formatLong(session.day)} has its own list, because you changed that day by itself. The plan does not reach it.
          </p>
          <button type="button" className="button quiet" onClick={() => void store.remove('session', session.id)}>
            Use the plan that day too
          </button>
        </div>
      ))}
      {hasItems ? (
        <>
          <label className="field">
            <span>Name of the workout</span>
            <input
              value={title}
              maxLength={80}
              onChange={(event) => {
                setTitle(event.target.value);
                const text = event.target.value.trim();
                if (text) void change((latest) => renameDay(latest, weekday, text));
              }}
            />
          </label>
          <section aria-label="Exercises">
            <SortList items={items} onMove={(id, to) => change((latest) => moveItem(latest, weekday, id, to, today))} />
            <p className="note soft">Tap an exercise to change its sets and reps.</p>
          </section>
        </>
      ) : (
        <p>A rest day. Add an exercise to train on it.</p>
      )}
      <ScreenLink to={toDay(weekday, { add: '1' })} className="button quiet">
        <PlusIcon size={22} />
        Add an exercise
      </ScreenLink>
      {hasItems && (
        <section aria-labelledby="other-day">
          <h2 id="other-day">Train it on another day</h2>
          <div role="group" aria-label="Weekday" className="weekdays">
            {NUMBERS.map((number) => (
              <button
                key={number}
                type="button"
                aria-label={WEEKDAYS[number]}
                aria-pressed={number === weekday}
                data-taken={Boolean(dayOf(plan, number)?.items.length)}
                onClick={() => {
                  if (number === weekday) return;
                  const other = dayOf(plan, number)?.items.length ? `, and ${WEEKDAYS[number]} to ${name}` : '';
                  const text = `${name} moved to ${WEEKDAYS[number]}${other}`;
                  void change((latest) => moveDay(latest, weekday, number, today), { weekday: number, from: weekday, text }).then(() =>
                    navigate(toDay(number), { replace: true }),
                  );
                }}
              >
                {WEEKDAYS[number]!.slice(0, 2)}
              </button>
            ))}
          </div>
          <p className="note soft">If that day has a workout, the two change places.</p>
        </section>
      )}
    </>
  );
}

function AddItem({ training, plan, change, weekday }: Props & { weekday: number }) {
  const { store } = useServices();
  const today = useToday();
  const [picked, setPicked] = useState<Exercise | null>(null);
  const isThere = picked !== null && dayOf(plan, weekday)?.items.some((item) => item.exercise === picked.id);

  async function add(exercise: Exercise) {
    await keepExercise(store, training, exercise);
    await change((latest) => addToPlan(latest, weekday, exercise, today));
    navigate(toDay(weekday, { exercise: exercise.id }), { replace: true });
  }

  return (
    <>
      <ScreenHead title={`Add to every ${WEEKDAYS[weekday]}`} fallback={toDay(weekday)} />
      <ExerciseSearch training={training} picked={picked} onPick={setPicked} />
      {picked && (
        <footer className="log-foot push-down">
          <button
            type="button"
            className="button"
            disabled={isThere}
            onClick={() => void add(picked)}
          >
            {isThere ? 'Already on this day' : 'Add it'}
          </button>
        </footer>
      )}
    </>
  );
}

const MOST = { sets: 20, reps: 100, seconds: 600, minutes: 120 };

function EditItem({ plan, change, weekday, exercise, item }: Props & { weekday: number; exercise: Exercise; item: PlanItem }) {
  const today = useToday();
  const week = weekNow(plan, today);
  // Every change starts from here, so going down and up again gives the same weeks back.
  const [base] = useState(item);
  const [note, setNote] = useState(item.note ?? '');
  const [goal, setGoal] = useState<Amounts>(() => goalInWeek(item, week));
  const weeks = weekGoals(plan, weekday, exercise.id);
  const name = WEEKDAYS[weekday]!;
  const isHold = exercise.measure === 'hold';
  const amount = isHold ? 'Seconds' : 'Reps';
  const most = isHold ? MOST.seconds : MOST.reps;
  const isRange = exercise.measure === 'weight' || goal.from !== goal.to;

  function set(part: Partial<Amounts>) {
    const amounts = { ...goal, ...part };
    setGoal(amounts);
    const next = withNote(withAmounts(base, week, amounts), note);
    void change((latest) => changeItem(latest, weekday, next, exercise.name, today));
  }

  async function remove() {
    await change((latest) => removeFromPlan(latest, weekday, exercise, today), { weekday, text: `${exercise.name} is off every ${name}` });
    goBack(toDay(weekday));
  }

  return (
    <>
      <ScreenHead title={exercise.name} detail={`Every ${name}`} fallback={toDay(weekday)} />
      <div className="stack">
        {goal.minutes !== undefined && goal.sets === 0 ? (
          <Stepper label="Minutes" value={goal.minutes} most={MOST.minutes} onChange={(minutes) => set({ minutes })} />
        ) : (
          <>
            <Stepper label="Sets" value={goal.sets} most={MOST.sets} onChange={(sets) => set({ sets })} />
            {isRange ? (
              <>
                <Stepper label={`${amount}, from`} value={goal.from} most={most} onChange={(from) => set({ from, to: Math.max(from, goal.to) })} />
                <Stepper label={`${amount}, up to`} value={goal.to} most={most} onChange={(to) => set({ to, from: Math.min(goal.from, to) })} />
              </>
            ) : (
              <Stepper label={amount} value={goal.to} most={most} onChange={(value) => set({ from: value, to: value })} />
            )}
            {exercise.levels && (
              <Stepper
                label="Sets without a band"
                least={0}
                value={Math.min(goal.bandAfter ?? goal.sets, goal.sets)}
                most={goal.sets}
                onChange={(bandAfter) => set({ bandAfter })}
              />
            )}
          </>
        )}
      </div>
      <label className="field">
        <span>Note</span>
        <textarea
          value={note}
          rows={2}
          maxLength={1000}
          placeholder="How to do it"
          onChange={(event) => {
            setNote(event.target.value);
            const next = withNote(item, event.target.value);
            void change((latest) => changeItem(latest, weekday, next, exercise.name, today));
          }}
        />
      </label>
      {goalsMove(weeks) && (
        <section aria-labelledby="weeks">
          <h2 id="weeks">All weeks</h2>
          <p className="note soft">You are changing week {week}. The other weeks move along by the same amount.</p>
          <PlanWeeks {...{ weeks, exercise }} shown={week} now={planWeek(plan, today)} />
        </section>
      )}
      <button type="button" className="text-button remove" onClick={() => void remove()}>
        Remove from every {name}
      </button>
    </>
  );
}
