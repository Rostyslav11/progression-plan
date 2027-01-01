import { MUSCLES, type Muscle } from './muscles';
import type { Exercise } from './records';
import { listText, toSlug } from './text';

type Extra = Omit<Partial<Exercise>, 'id' | 'name' | 'measure' | 'muscles'>;

const make = (measure: Exercise['measure'], extra: Extra = {}) => (name: string, muscles: Partial<Record<Muscle, number>>, more: Extra = {}): Exercise => ({
  id: toSlug(name),
  name,
  measure,
  muscles,
  ...extra,
  ...more,
});

const bar = make('weight', { step: 2.5 });
const dumbbell = make('weight', { step: 2 });
/** The numbers on a stack mean nothing in another gym. */
const machine = make('weight', { step: 5, sameGymOnly: true });
const body = make('reps');
const hold = make('hold');
const eachSide = { eachSide: true } as const;
const withBody = { bodyweight: true } as const;

/**
 * Exercises most gyms have, to pick from before there is a list of one's own. Each becomes
 * a record of the person once they use it. 1 is a main muscle, 0.5 one that helps.
 */
export const COMMON_EXERCISES: readonly Exercise[] = [
  // Legs
  bar('Squat', { quads: 1, glutes: 1, adductors: 0.5 }),
  dumbbell('Goblet squat', { quads: 1, glutes: 0.5 }),
  machine('Leg press', { quads: 1, glutes: 0.5 }),
  bar('Romanian deadlift', { hamstrings: 1, glutes: 1, 'lower-back': 0.5 }),
  bar('Deadlift', { glutes: 1, hamstrings: 1, 'lower-back': 1, 'upper-back': 0.5 }),
  bar('Hip thrust', { glutes: 1, hamstrings: 0.5 }),
  body('Glute bridge', { glutes: 1, hamstrings: 0.5 }),
  dumbbell('Bulgarian split squat', { quads: 1, glutes: 1 }, eachSide),
  dumbbell('Walking lunges', { quads: 1, glutes: 1 }, eachSide),
  dumbbell('Step-ups', { quads: 1, glutes: 1 }, eachSide),
  machine('Leg extension', { quads: 1 }),
  machine('Seated leg curl', { hamstrings: 1 }),
  machine('Lying leg curl', { hamstrings: 1 }),
  machine('Hip abduction', { glutes: 1 }),
  machine('Hip adduction', { adductors: 1 }),
  machine('Calf raises', { calves: 1 }),
  // Back
  machine('Lat pulldown', { lats: 1, biceps: 0.5 }),
  bar('Pull-ups', { lats: 1, 'upper-back': 0.5, biceps: 0.5 }, withBody),
  machine('Seated cable row', { 'upper-back': 1, lats: 0.5, biceps: 0.5 }),
  bar('Bent-over barbell row', { 'upper-back': 1, lats: 0.5, biceps: 0.5 }),
  dumbbell('Dumbbell row', { 'upper-back': 1, lats: 0.5, biceps: 0.5 }, eachSide),
  machine('Face pull', { 'rear-delts': 1, 'upper-back': 0.5 }),
  // Chest and shoulders
  bar('Bench press', { chest: 1, 'front-delts': 0.5, triceps: 0.5 }),
  dumbbell('Dumbbell bench press', { chest: 1, 'front-delts': 0.5, triceps: 0.5 }),
  dumbbell('Incline dumbbell press', { chest: 1, 'front-delts': 0.5, triceps: 0.5 }),
  machine('Chest press', { chest: 1, 'front-delts': 0.5, triceps: 0.5 }),
  machine('Cable fly', { chest: 1 }),
  body('Push-ups', { chest: 1, 'front-delts': 0.5, triceps: 0.5 }),
  dumbbell('Dumbbell shoulder press', { 'front-delts': 1, 'side-delts': 0.5, triceps: 0.5 }),
  dumbbell('Side raises', { 'side-delts': 1 }),
  dumbbell('Rear delt fly', { 'rear-delts': 1 }),
  // Arms
  dumbbell('Dumbbell curl', { biceps: 1, forearms: 0.5 }),
  dumbbell('Hammer curl', { biceps: 1, forearms: 0.5 }),
  machine('Cable curl', { biceps: 1 }),
  machine('Triceps pushdown', { triceps: 1 }),
  machine('Overhead triceps extension', { triceps: 1 }),
  bar('Dips', { chest: 1, triceps: 1, 'front-delts': 0.5 }, withBody),
  // Middle
  body('Crunches', { core: 1 }),
  machine('Cable crunch', { core: 1 }),
  body('Hanging leg raises', { core: 1 }),
  hold('Plank', { core: 1 }),
  hold('Side plank', { core: 1 }, eachSide),
];

/** What it is for, in words: "Quads and glutes". Muscles that only help are left out. */
export const musclesText = ({ muscles }: Pick<Exercise, 'muscles'>): string =>
  listText((Object.entries(muscles ?? {}) as [Muscle, number][]).filter(([, share]) => share === 1).map(([muscle]) => MUSCLES[muscle]));

/** The common ones somebody does not have yet, under this or any other spelling of the name. */
export function commonBesides(own: Iterable<Exercise>): Exercise[] {
  const known = new Set([...own].flatMap(({ id, name }) => [id, toSlug(name)]));
  return COMMON_EXERCISES.filter(({ id }) => !known.has(id));
}
