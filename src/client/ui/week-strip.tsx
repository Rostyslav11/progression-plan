import { AREA_ORDER } from '@/shared/areas';
import { formatLong, type Day } from '@/shared/dates';
import { lightOn } from '@/shared/light';
import { routeTo } from '@/shared/paths';
import type { Exercise } from '@/shared/records';
import { hasSets, isDeload, isSkipped, planDayOn, planWeek, sessionOn, weekAround } from '@/shared/workout';
import type { Training } from '../training';
import { ScreenLink } from './link';

const MARKS = ['planche', 'front-lever', 'other'] as const;
type Mark = (typeof MARKS)[number];

const markOf = (exercise: Exercise | undefined): Mark =>
  exercise?.skill === 'planche' || exercise?.skill === 'front-lever' ? exercise.skill : 'other';

/** The skills of a day, or one plain mark for a day of lifts only. */
function marksOf(ids: string[], exercises: Training['exercises']): Mark[] {
  const found = new Set(ids.map((id) => markOf(exercises.get(id))));
  const skills = MARKS.filter((mark) => mark !== 'other' && found.has(mark));
  return skills.length > 0 ? skills : found.size > 0 ? ['other'] : [];
}

/** Monday to Sunday: what was done and what the plan has. */
export function WeekStrip({ day, today, training }: { day: Day; today: Day; training: Training }) {
  const { sessions, plan, exercises } = training;
  return (
    <div role="group" aria-label="Week" className="week">
      {weekAround(day).map((item) => {
        const session = sessionOn(sessions, item);
        const planned = plan && planWeek(plan, item) ? planDayOn(plan, item)?.items : undefined;
        const marks = marksOf((session?.entries ?? planned ?? []).map((entry) => entry.exercise), exercises);
        const done = session !== null && hasSets(session);
        const skipped = session !== null && isSkipped(session);
        const deload = !skipped && (session ? isDeload(session) : marks.length > 0 && lightOn(plan, training.answers, item).length === AREA_ORDER.length);
        const state = done ? ', done' : skipped ? ', skipped' : marks.length === 0 ? ', rest' : '';
        return (
          <ScreenLink
            key={item}
            to={item === today ? '/' : routeTo('/', { day: item })}
            replace
            aria-label={`${formatLong(item)}${item === today ? ', today' : ''}${state}${deload ? ', deload' : ''}`}
            aria-current={item === day ? 'date' : undefined}
            data-today={item === today}
            data-done={done}
            data-skipped={skipped}
            data-deload={deload}
          >
            <span>{formatLong(item).charAt(0)}</span>
            <b>{Number(item.slice(8))}</b>
            <span className="marks">
              {skipped ? <i data-mark="skipped" /> : marks.length > 0 ? marks.map((mark) => <i key={mark} data-mark={mark} />) : <i data-mark="rest" />}
            </span>
          </ScreenLink>
        );
      })}
    </div>
  );
}
