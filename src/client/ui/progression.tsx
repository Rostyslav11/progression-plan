import { addDays, type Day } from '@/shared/dates';
import { goalsMove, moveUps, weekGoals, type MoveUp, type WeekGoal } from '@/shared/progression';
import type { Entry, Exercise, Session } from '@/shared/records';
import { defaultGoal } from '@/shared/target';
import { goalText } from '@/shared/words';
import { planWeek, weekdayOf } from '@/shared/workout';
import { useServices, useToday } from '../services';
import { settingOf, type Training } from '../training';
import { UpIcon } from './icons';

type Props = { training: Training; session: Session; entry: Entry; exercise: Exercise };

/** What moves an exercise up from here. */
export function upsOf({ training, session, entry, exercise }: Props) {
  const weeks = training.plan ? weekGoals(training.plan, weekdayOf(session.day), exercise.id) : [];
  return { weeks, ups: moveUps(settingOf(training, session, entry, exercise), entry.goal ?? defaultGoal(exercise), weeks) };
}

/** The same for an exercise outside of a workout, the way it was done last. */
export function upsNow(training: Training, exercise: Exercise, today: Day) {
  const last = training.history.get(exercise.id)?.[0];
  if (!last) return [];
  const { plan } = training;
  const weeks = plan ? weekGoals(plan, weekdayOf(last.session.day), exercise.id) : [];
  const goal = weeks.find((item) => item.week === (plan && planWeek(plan, today)))?.goal ?? last.entry.goal ?? defaultGoal(exercise);
  const setting = settingOf(training, { id: today, day: addDays(today, 1), title: '', entries: [] }, { id: exercise.id, exercise: exercise.id, sets: [], goal }, exercise);
  return moveUps(setting, goal, weeks);
}

/** Whether there is anything to say about where it is heading. */
export function hasProgression(props: Props): boolean {
  const { weeks, ups } = upsOf(props);
  return goalsMove(weeks) || ups.length > 0 || Boolean(props.exercise.path?.length);
}

/** Where this exercise is heading: the plan's weeks, what moves it up, and its own steps. */
export function Progression(props: Props) {
  const { training, session, exercise } = props;
  const { plan } = training;
  const today = useToday();
  const { weeks, ups } = upsOf(props);
  const path = exercise.path ?? [];
  const showWeeks = goalsMove(weeks);
  if (!hasProgression(props)) return null;

  return (
    <section className="progression" data-skill={exercise.skill} aria-labelledby="progression">
      <h2 id="progression">Progression</h2>
      <MoveUps ups={ups} />
      {showWeeks && (
        <PlanWeeks {...{ weeks, exercise }} shown={plan && planWeek(plan, session.day)} now={plan && planWeek(plan, today)} />
      )}
      {path.length > 0 && <Path exercise={exercise} path={path} />}
    </section>
  );
}

type WeeksProps = { weeks: readonly WeekGoal[]; exercise: Exercise; shown: number | null; now: number | null };

/** What the plan asks for in each of its weeks. */
export function PlanWeeks({ weeks, exercise, shown, now }: WeeksProps) {
  return (
    <ol className="plan-weeks" aria-label="Week by week" style={{ gridTemplateRows: `repeat(${Math.ceil(weeks.length / 2)}, auto)` }}>
      {weeks.map(({ week, goal, light }) => (
        <li key={week} aria-current={week === shown ? 'step' : undefined}>
          <span>
            Week {week}
            {week === now && ', now'}
            {light && ', deload if you want'}
          </span>
          <b>{goalText(goal, exercise)}</b>
        </li>
      ))}
    </ol>
  );
}

export function MoveUps({ ups }: { ups: readonly MoveUp[] }) {
  return ups.map((up) => (
    <p key={up.when} className="move-up" data-ready={up.ready}>
      <UpIcon size={18} weight={2.4} />
      <span>
        <small>{up.ready ? 'You did it. Time for' : `When ${up.when}`}</small>
        <b>{up.next}</b>
      </span>
    </p>
  ));
}

/** The steps from easy to hard. Tapping one says "this is where I am". */
function Path({ exercise, path }: { exercise: Exercise; path: string[] }) {
  const { store } = useServices();
  const at = exercise.pathAt ?? 0;
  return (
    <div role="group" aria-label="Steps" className="path">
      {path.map((step, index) => (
        <button
          key={step}
          type="button"
          aria-pressed={index === at}
          onClick={() => void store.update('exercise', exercise.id, (latest) => ({ ...(latest ?? exercise), pathAt: index }))}
        >
          <i aria-hidden="true">{index + 1}</i>
          <span>
            {step}
            {index === at && <small>You are here</small>}
          </span>
        </button>
      ))}
    </div>
  );
}
