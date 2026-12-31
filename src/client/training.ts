import { useCallback, useMemo } from 'react';
import { isDay, type Day } from '@/shared/dates';
import { buildHistory, type History } from '@/shared/history';
import { before } from '@/shared/summary';
import type { Setting } from '@/shared/target';
import type { Band, BodyWeight, Entry, Exercise, Machine, Plan, Session } from '@/shared/records';
import { currentGym, newSession, planDayOn, planWeek, sessionOn } from '@/shared/workout';
import { useQuery } from './router';
import { useRecords, useServices, useToday } from './services';

export type Training = {
  sessions: readonly Session[];
  exercises: ReadonlyMap<string, Exercise>;
  history: History;
  plan: Plan | null;
  machines: readonly Machine[];
  bands: readonly Band[];
  weights: readonly BodyWeight[];
};

const NO_BANDS: readonly Band[] = [];

/** Everything the training screens read, already sorted out. */
export function useTraining(): Training {
  const sessions = useRecords('session');
  const list = useRecords('exercise');
  const plan = useRecords('plan')[0] ?? null;
  const machines = useRecords('machine');
  const bands = useRecords('bands')[0]?.list ?? NO_BANDS;
  const weights = useRecords('bodyweight');
  const history = useMemo(() => buildHistory(sessions), [sessions]);
  const exercises = useMemo(() => new Map(list.map((item) => [item.id, item])), [list]);
  return { sessions, exercises, history, plan, machines, bands, weights };
}

/** The day in the address, or today. */
export function useDay(): Day {
  const today = useToday();
  const asked = useQuery('day');
  return asked && isDay(asked) ? asked : today;
}

export type Workout = {
  session: Session;
  /** False while it is only what the plan says. The first change saves it. */
  saved: boolean;
  update: (edit: (session: Session) => Session) => Promise<void>;
};

/** The workout of a day: what was logged, or else what the plan has for it. */
export function useWorkout(day: Day, { sessions, plan, history }: Training): Workout {
  const { store } = useServices();
  const saved = sessionOn(sessions, day);
  const planned = useMemo(() => {
    const week = plan && planWeek(plan, day);
    return newSession({ day, planDay: plan && week ? planDayOn(plan, day) : null, week: week ?? 1, history, gym: currentGym(sessions) });
  }, [day, plan, history, sessions]);
  const session = saved ?? planned;
  const update = useCallback(
    (edit: (session: Session) => Session) => store.update('session', session.id, (current) => edit(current ?? session)),
    [store, session],
  );
  return { session, saved: saved !== null, update };
}

/** What the target rules need to know about one exercise of a workout. */
export const settingOf = ({ history, weights, bands }: Training, session: Session, entry: Entry, exercise: Exercise): Setting => ({
  exercise,
  entry,
  past: before(history, exercise.id, session.day),
  day: session.day,
  gym: session.gym,
  weights,
  bands,
});
