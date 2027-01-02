import { useMemo, useState } from 'react';
import { addDays, formatShort } from '@/shared/dates';
import { goalsInWeekOf } from '@/shared/light';
import { MUSCLES, type Muscle } from '@/shared/muscles';
import { half, muscleSets, plannedMuscleSets, weeklySets, type MuscleSets, type WeekSets } from '@/shared/volume';
import { planWeek, weekAround } from '@/shared/workout';
import { useToday } from '../services';
import { useTraining } from '../training';
import { Choice } from '../ui/choice';
import { BodyMap } from '../ui/muscle-map';
import { ProgressTabs } from '../ui/tabs';

const PERIODS = [
  { value: 'now', label: 'This week' },
  { value: 'before', label: 'Last week' },
  { value: 'average', label: '4 weeks' },
] as const;
type Period = (typeof PERIODS)[number]['value'];

const WEEKS_SHOWN = 6;

const sum = (row: MuscleSets) => row.lifts + row.skills;

/** Hard sets for each muscle, against the plan and over the weeks. */
export function MusclesScreen() {
  const today = useToday();
  const { sessions, exercises, plan, answers, history } = useTraining();
  const [period, setPeriod] = useState<Period>('now');
  const [open, setOpen] = useState<Muscle | null>(null);
  const monday = weekAround(today)[0]!;
  const rows = useMemo(() => {
    if (period === 'now') return muscleSets(sessions, exercises, monday, today);
    if (period === 'before') return muscleSets(sessions, exercises, addDays(monday, -7), addDays(monday, -1));
    return muscleSets(sessions, exercises, addDays(monday, -28), addDays(monday, -1), 4);
  }, [sessions, exercises, period, monday, today]);
  const planned = useMemo(() => {
    if (!plan || period === 'average') return null;
    const day = period === 'now' ? today : addDays(today, -7);
    const week = planWeek(plan, day);
    return week === null ? null : plannedMuscleSets(plan, exercises, week, goalsInWeekOf({ plan, answers, exercises, history }, day));
  }, [plan, answers, exercises, history, period, today]);
  const weeks = useMemo(() => weeklySets(sessions, exercises, today, WEEKS_SHOWN), [sessions, exercises, today]);

  const goalOf = (muscle: Muscle) => (planned ? sum(planned.find((row) => row.muscle === muscle)!) : 0);
  const most = Math.max(...rows.map((row) => Math.max(sum(row), goalOf(row.muscle))));
  const mostDone = Math.max(...rows.map(sum));
  const width = (sets: number) => `${(sets / most) * 100}%`;

  return (
    <main className="screen">
      <h1>Progress</h1>
      <ProgressTabs current="/muscles" />
      <Choice label="Which week" options={PERIODS} value={period} onChange={setPeriod} />
      <section aria-labelledby="sets">
        <h2 id="sets">{period === 'average' ? 'Hard sets a week, on average' : planned ? 'Hard sets, done and planned' : 'Hard sets'}</h2>
        {most === 0 ? (
          <p className="empty">Nothing logged in this week</p>
        ) : (
          <>
            <BodyMap
              share={(muscle) => {
                const sets = sum(rows.find((row) => row.muscle === muscle)!);
                return sets === 0 ? 0 : 0.2 + (0.8 * sets) / mostDone;
              }}
            />
            <p className="legend">
              <span>
                <i aria-hidden="true" />
                Lifts
              </span>
              <span>
                <i aria-hidden="true" data-part="skills" />
                Skills
              </span>
              {planned && (
                <span>
                  <i aria-hidden="true" data-part="planned" />
                  Still planned
                </span>
              )}
            </p>
            <ul className="card muscles" data-planned={Boolean(planned)}>
              {rows.map((row) => {
                const { muscle, lifts, skills } = row;
                const goal = goalOf(muscle);
                const parts = row.parts.length > 0 ? row.parts : (planned?.find((item) => item.muscle === muscle)?.parts ?? []);
                const hasWeeks = weeks.some((week) => week.sets[muscle] > 0);
                return (
                  <li key={muscle}>
                    <button
                      type="button"
                      aria-expanded={open === muscle}
                      disabled={parts.length === 0 && !hasWeeks}
                      onClick={() => setOpen(open === muscle ? null : muscle)}
                    >
                      <span>{MUSCLES[muscle]}</span>
                      <span aria-hidden="true" className="muscle-bar">
                        {lifts > 0 && <i style={{ width: width(lifts) }} />}
                        {skills > 0 && <i data-part="skills" style={{ width: width(skills) }} />}
                        {goal > lifts + skills && <i data-part="planned" style={{ width: width(goal - lifts - skills) }} />}
                      </span>
                      <span className="amount">
                        <b>{half(lifts + skills)}</b>
                        {goal > 0 && ` of ${half(goal)}`}
                      </span>
                    </button>
                    {open === muscle && (
                      <div className="muscle-more">
                        <WeekBars muscle={muscle} weeks={weeks} />
                        {parts.length > 0 && (
                          <p className="note soft">
                            {row.parts.length === 0 && 'Planned: '}
                            {parts.map((part) => `${part.name} ${half(part.sets)}`).join(', ')}
                          </p>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </>
        )}
        <p className="note soft">Where a muscle only helps, a set counts half. Tap a muscle to see its last weeks and what trained it.</p>
      </section>
    </main>
  );
}

/** The sets of one muscle, week after week. */
function WeekBars({ muscle, weeks }: { muscle: Muscle; weeks: WeekSets[] }) {
  const most = Math.max(...weeks.map((week) => week.sets[muscle]), 1);
  return (
    <ol className="week-bars" aria-label={`${MUSCLES[muscle]}, week by week`}>
      {weeks.map(({ monday, sets }, index) => (
        <li key={monday}>
          <b>{half(sets[muscle])}</b>
          <i aria-hidden="true" style={{ height: `${Math.round((sets[muscle] / most) * 56)}px` }} />
          <small>{index === weeks.length - 1 ? 'Now' : formatShort(monday)}</small>
        </li>
      ))}
    </ol>
  );
}
