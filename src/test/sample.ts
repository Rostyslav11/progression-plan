import { addDays, type Day } from '@/shared/dates';
import type { Exercise, LoggedSet, Machine, Plan, RecordData, Session } from '@/shared/records';
import type { Item } from '@/shared/transfer';
import { weekAround } from '@/shared/workout';

/** Made-up training. No number in here belongs to a person. */

export const EXERCISES: Exercise[] = [
  { id: 'planche-hold', name: 'Planche hold', measure: 'hold', levels: true, skill: 'planche', muscles: { 'front-delts': 1 } },
  { id: 'lever-raises', name: 'Front lever raises', measure: 'reps', bent: true, skill: 'front-lever', muscles: { lats: 1 } },
  { id: 'bench-press', name: 'Bench press', measure: 'weight', step: 2.5, muscles: { chest: 1, 'front-delts': 0.5 } },
  { id: 'dumbbell-press', name: 'Dumbbell press', measure: 'weight', step: 2, muscles: { chest: 1, 'front-delts': 0.5 } },
  { id: 'leg-press', name: 'Leg press', measure: 'weight', step: 5, sameGymOnly: true, muscles: { quads: 1 } },
  { id: 'pull-ups', name: 'Pull-ups', measure: 'weight', bodyweight: true, step: 2.5, muscles: { lats: 1 } },
];

/** The same workout on every weekday, so that a test works on any day. */
export const planFrom = (day: Day): Plan => ({
  name: 'Made-up plan',
  start: weekAround(day)[0]!,
  weeks: 4,
  days: [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({
    weekday,
    title: 'Whole body',
    items: [
      { exercise: 'planche-hold', sets: [3], from: [6], to: [6], level: 'tuck', bandAfter: 2, levelUp: 1 },
      { exercise: 'lever-raises', sets: [1], from: [4], to: [4] },
      { exercise: 'bench-press', sets: [2], from: [5], to: [8], kg: 40 },
      { exercise: 'leg-press', sets: [1], from: [8], to: [10] },
    ],
  })),
});

const entry = (exercise: string, sets: LoggedSet[], more: Partial<Session['entries'][number]> = {}) => ({ id: exercise, exercise, sets, ...more });

/** Last week: the bench press cleared its bar, so 42.5 kg is next. */
export const lastWeek = (today: Day): Session => {
  const day = addDays(today, -7);
  return {
    id: day,
    day,
    title: 'Whole body',
    gym: 'one',
    finished: true,
    entries: [
      entry('planche-hold', [{ seconds: 5, level: 'tuck' }, { seconds: 4, level: 'tuck' }, { seconds: 6, level: 'advanced-tuck', band: 'green' }]),
      entry('lever-raises', [{ reps: 3, bent: 1 }]),
      entry('bench-press', [{ kg: 40, reps: 8 }, { kg: 40, reps: 8 }]),
      entry('leg-press', [{ kg: 90, reps: 9 }], { machine: 'leg-press' }),
    ],
  };
};

/** An old day with a line that could not be read for certain. */
export const oldDay: Session = {
  id: 'log-001',
  day: '2025-03-03',
  title: 'Push',
  estimated: true,
  finished: true,
  entries: [
    entry('bench-press', [{ kg: 35, reps: 7 }]),
    entry('dumbbell-press', [{ kg: 44, reps: 5 }], { raw: 'db press 44 or 14 x5', unsure: 'The weight could be 44 or 14 kg.' }),
  ],
};

export const MACHINE: Machine = { id: 'leg-press', name: 'Leg Press', line: 'Selection', setup: 'Seat 4', mine: true };

export const BANDS: RecordData<'bands'> = {
  list: [
    { id: 'gray', name: 'Gray', color: '#c9c9c9' },
    { id: 'green', name: 'Green', color: '#7bc67b' },
  ],
};

/** Everything above, as the app's own file holds it. */
export const sampleItems = (today: Day): Item[] => [
  ...EXERCISES.map((data): Item => ({ kind: 'exercise', id: data.id, data })),
  { kind: 'machine', id: MACHINE.id, data: MACHINE },
  { kind: 'bands', id: 'app', data: BANDS },
  { kind: 'plan', id: 'app', data: planFrom(today) },
  ...[lastWeek(today), oldDay].map((data): Item => ({ kind: 'session', id: data.id, data })),
];
