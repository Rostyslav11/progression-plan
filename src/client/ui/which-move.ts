import type { Level } from '@/shared/levels';
import type { Muscle } from '@/shared/muscles';
import type { Exercise } from '@/shared/records';
import { MOVES, type Move, type MoveName, type SideMove, type Turn } from './movements';

type Rule = readonly [name: RegExp, move: MoveName];

/** The first rule that fits the name wins, so the narrow ones stand first. */
const SKILLS: Record<NonNullable<Exercise['skill']>, readonly Rule[]> = {
  planche: [
    [/push-?ups?/, 'planche-push-up'],
    [/rotation|press/, 'planche-rotation'],
    [/raise/, 'plank-raise'],
  ],
  'front-lever': [
    [/pull-?ups?|row/, 'lever-pull-up'],
    [/raise/, 'lever-raise'],
  ],
  handstand: [
    [/push-?ups?/, 'handstand-push-up'],
    [/one[- ]arm/, 'one-arm-handstand'],
  ],
};

/** Work whose name says enough, whatever muscle it is for. */
const LIFTS: readonly Rule[] = [
  [/dragon|flag/, 'dragon-flag'],
  [/(leg|knee) raise.*bench|(bench|lying).*(leg|knee) raise/, 'bench-leg-raise'],
  [/(leg|knee) raise|toes to bar/, 'leg-raise'],
  [/cable crunch/, 'cable-crunch'],
  [/crunches$|\babs? curls$|sit-?up/, 'floor-crunch'],
  [/\babs?\b|crunch/, 'crunch'],
  [/forearm|wrist/, 'wrist-curl'],
  [/kelso/, 'kelso-shrug'],
  [/shrug/, 'shrug'],
  [/calf press/, 'calf-press'],
  [/\bcal(f|ves)\b/, 'calf-raise'],
  [/hip thrust/, 'hip-thrust'],
  [/glute bridge/, 'glute-bridge'],
  [/abduct/, 'abduction'],
  [/adduct/, 'adduction'],
  [/split squat/, 'split-squat'],
  [/lunge/, 'lunge'],
  [/step[- ]?up/, 'step-up'],
  [/step[- ]?down/, 'step-down'],
  [/goblet/, 'goblet-squat'],
  [/squat/, 'squat'],
  [/(rdl|romanian|deadlift).*wall|wall.*(rdl|romanian|deadlift)/, 'wall-deadlift'],
  [/(one|single)[- ]leg.*(rdl|romanian|deadlift)|(rdl|romanian|deadlift).*(one|single)[- ]leg/, 'one-leg-deadlift'],
  [/romanian|\brdl\b|stiff|good morning/, 'romanian-deadlift'],
  [/deadlift/, 'deadlift'],
  [/(one|single)[- ]leg press/, 'one-leg-press'],
  [/leg press/, 'leg-press'],
  [/leg extension/, 'leg-extension'],
  [/seated.*(leg|hamstring) curl/, 'seated-leg-curl'],
  [/(leg|hamstring) curl/, 'lying-leg-curl'],
  [/face pull/, 'face-pull'],
  [/archer (pull(?![- ]?up)|row)|archer.*(cable|rear)|(cable|rear).*archer/, 'archer-pull'],
  [/rear delt|reverse fl/, 'rear-fly'],
  [/chin-?up|pull-?up/, 'pull-up'],
  [/\bdips?\b/, 'dip'],
  [/straight[- ]arm|pull-?over/, 'straight-arm-pulldown'],
  [/shoulder press|overhead press|military|arnold/, 'shoulder-press'],
  [/chest press|press machine/, 'chest-press'],
  [/incline.*press/, 'incline-press'],
  [/push-?ups?$/, 'push-up'],
  [/bench press|dumbbell press|floor press/, 'bench-press'],
  [/multi[- ]?(fly|flies|flight)/, 'multi-fly'],
  [/(cable|standing).*(fly|flies|flye)/, 'cable-fly'],
  [/dumbbell (fly|flies|flyes?)\b/, 'dumbbell-fly'],
  [/\b(fly|flies|flyes?)\b/, 'chest-fly'],
  [/cable.*(side|lateral) raise/, 'cable-side-raise'],
  [/(side|lateral) raise/, 'side-raise'],
];

/** The same words mean something else for another muscle. Legs, glutes and core do so many things that no match is better than a guess. */
const BY_MUSCLE: Partial<Record<Muscle, readonly Rule[]>> = {
  chest: [[/$/, 'chest-press']],
  'front-delts': [[/$/, 'shoulder-press']],
  'side-delts': [
    [/cable/, 'cable-side-raise'],
    [/$/, 'side-raise'],
  ],
  'rear-delts': [[/$/, 'rear-fly']],
  'upper-traps': [[/$/, 'shrug']],
  biceps: [
    [/preacher|machine/, 'preacher-curl'],
    [/incline/, 'incline-curl'],
    [/seated/, 'seated-curl'],
    [/cable/, 'cable-curl'],
    [/$/, 'curl'],
  ],
  triceps: [
    [/kick/, 'kickback'],
    [/(lying|incline).*push-?down/, 'incline-pushdown'],
    [/push-?down/, 'pushdown'],
    [/lying|skull/, 'lying-extension'],
    [/overhead|back|low/, 'overhead-extension'],
    [/$/, 'pushdown'],
  ],
  forearms: [[/$/, 'wrist-curl']],
  lats: [
    [/narrow|close|row|seated cable pull/, 'row'],
    [/$/, 'pulldown'],
  ],
  'upper-back': [
    [/chest[- ]supported|lying|45/, 'chest-supported-row'],
    [/cable|machine|seated/, 'row'],
    [/\bbar\b|barbell|dumbbell|bent/, 'bent-row'],
    [/$/, 'row'],
  ],
  glutes: [[/kick/, 'cable-kickback']],
  hamstrings: [[/curl/, 'lying-leg-curl']],
  calves: [[/$/, 'calf-raise']],
  adductors: [[/$/, 'adduction']],
};

/** For an exercise that names no muscles, which are the ones made on the phone. */
const BY_WORD: readonly (readonly [RegExp, Muscle])[] = [
  [/tricep|push-?down|skull|kick-?back/, 'triceps'],
  [/bicep|curl/, 'biceps'],
  [/pull-?down|\blat\b|high pull/, 'lats'],
  [/\brow\b|\bpull/, 'upper-back'],
  [/shoulder/, 'front-delts'],
  [/chest|pec/, 'chest'],
];

const firstOf = (rules: readonly Rule[], name: string) => rules.find(([words]) => words.test(name))?.[1];

/** Which movement an exercise is, or null when nothing in it moves or nobody can tell. */
export function moveNameOf(exercise: Pick<Exercise, 'name' | 'skill' | 'muscles'>): MoveName | null {
  const name = exercise.name.toLowerCase();
  if (exercise.skill) return firstOf(SKILLS[exercise.skill], name) ?? null;
  const known = firstOf(LIFTS, name);
  if (known) return known;
  // Held still, so the crunch of its muscle would show the wrong thing.
  if (/\bplank\b/.test(name)) return null;
  const shares = Object.entries(exercise.muscles ?? {}) as [Muscle, number][];
  const main = shares.sort((a, b) => b[1] - a[1])[0]?.[0] ?? BY_WORD.find(([words]) => words.test(name))?.[1];
  return (main && firstOf(BY_MUSCLE[main] ?? [], name)) ?? null;
}

/** Thigh and shin at each level, seen from the back, for the planche. The front lever is its mirror image. */
const LEGS: Record<Level, readonly [thigh: number, shin: number, farThigh?: number]> = {
  tuck: [-18, -172],
  'advanced-tuck': [-82, -178],
  'super-tuck': [-130, -180],
  straddle: [-174, -174, -188],
  'half-lay': [-180, -268],
  full: [-180, -180],
};

const turned = (turn: Turn, by: number): Turn => (typeof turn === 'number' ? turn + by : [turn[0] + by, turn[1] + by]);

function atLevel(move: SideMove, level: Level, way: 1 | -1): SideMove {
  const [thigh, shin, far] = LEGS[level];
  const leg = (degrees: number) => turned(move.torso, degrees * way);
  return {
    ...move,
    thigh: leg(thigh),
    shin: leg(shin),
    foot: leg(shin),
    ...(far !== undefined && { other: { thigh: leg(far), shin: leg(far) } }),
  };
}

/** How to draw an exercise, with the legs as they are at this level. */
export function moveOf(exercise: Pick<Exercise, 'name' | 'skill' | 'muscles' | 'levels' | 'measure'>, level?: Level): Move | null {
  const name = moveNameOf(exercise);
  if (!name) return null;
  const move: Move = MOVES[name];
  if (exercise.levels && level && move.view !== 'front') return atLevel(move, level, exercise.skill === 'front-lever' ? -1 : 1);
  if (move.holds === 'plate' && /dumbbell/i.test(exercise.name)) return { ...move, holds: 'dumbbell' };
  // Without a weight to log there is none on the belt or the hips either.
  const isFree = move.view !== 'front' && (move.load === 'belt' || move.load === 'hip') && exercise.measure !== 'weight';
  return isFree ? { ...move, load: undefined } : move;
}
