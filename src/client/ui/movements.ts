/**
 * How exercises move, as a stick figure between two poses. Every limb has a direction in
 * degrees, 0 to the right and 90 up, always away from the body: hip to shoulder, shoulder to
 * elbow, elbow to hand, hip to knee, knee to ankle. Two numbers are the start and the end.
 * Places are in the units of the limbs, with y down, seen from the root of the figure.
 */
export type Turn = number | readonly [from: number, to: number];
export type Place = readonly [x: number, y: number];

/** What the figure hangs from or stands on. This joint stays where it is. */
export type Root = 'hip' | 'shoulder' | 'hand' | 'foot' | 'toe';

type Gear = {
  /** What is in the hand. */
  holds?: 'dumbbell' | 'plate' | 'handle';
  /** Where the cable comes from. It goes to the hand, or to an ankle with a strap. */
  cable?: Place;
  /** Benches, bars and the floor. */
  scene?: string;
  /** The square to show, when the movement is a small one: left, top, size. */
  zoom?: readonly [left: number, top: number, size: number];
};

export type SideMove = Gear & {
  view?: 'side';
  root: Root;
  torso: Turn;
  upper: Turn;
  fore: Turn;
  thigh: Turn;
  shin: Turn;
  /** The toes point forward when this is left out. */
  foot?: Turn;
  /** Shoulder to head, when it does not follow the back. */
  head?: Turn;
  /** The wrist, for forearm work. */
  wrist?: Turn;
  /** The other leg, when it does something else: how it turns, or where its foot stays and which way its toes point. */
  other?: { thigh: Turn; shin: Turn } | { foot: Place; toes?: number };
  /** Where a weight lies on the body. */
  load?: 'shoulder' | 'hip' | 'belt' | 'ankle' | 'sled' | undefined;
};

export type FrontMove = Gear & {
  view: 'front';
  root: 'hip' | 'hand';
  torso: Turn;
  /** The right arm and leg on screen. The left ones do the same in the mirror unless they are given. */
  upper: Turn;
  fore: Turn;
  thigh: Turn;
  shin: Turn;
  other?: { upper?: Turn; fore?: Turn; thigh?: Turn; shin?: Turn };
  /** Arms that come towards us look shorter, so these say where elbow and hand are, seen from the shoulder. A `lever` leads the hand instead. */
  reach?: { elbow: readonly [Place, Place]; hand?: readonly [Place, Place] };
  /** How far the shoulders go up. */
  lift?: number;
  /** Leaning towards or away from us, the back looks this much shorter and the head comes down in front of it. */
  lean?: number;
  /** A rigid arm of a machine, which the hand follows: its pivot on the right, its length and how it turns. */
  lever?: { pivot: Place; long: number; turn: Turn };
};

export type Move = SideMove | FrontMove;

const FLOOR = 'M-46 6H46';
const BAR = 'M-26 0H26';
const SEAT = 'M-16 12H28M4 12V52';
const UPRIGHT_SEAT = 'M-18 12H28M4 12V52M-18 12L-22 -58';
const FLAT_BENCH = 'M-84 13H12M-64 13V52M-4 13V52';
const INCLINE = 'M12 13H-8L-66 -42M-10 13V52';
/** A step to stand on, with the floor around it. */
const BOX = 'M-12 36V6H34V36M-50 36H50';
const STANDING = { root: 'foot', thigh: -90, shin: -90, scene: FLOOR } as const;
const SEATED = { root: 'hip', thigh: 0, shin: -90 } as const;
/** From the knees up, for work of the arms alone. */
const UPPER = [-66, -180, 134] as const;
const FACING_UPPER = [-88, -98, 176] as const;

const PRESSING = { root: 'hip', torso: 138, thigh: [98, 40], shin: [-24, 32], foot: 130, upper: -110, fore: -30, load: 'sled' } as const;
const FACING = { view: 'front', root: 'hip', torso: 90, thigh: -80, shin: -88, scene: 'M-44 92H44' } as const;

export const MOVES = {
  // Pushing
  'bench-press': { ...SEATED, torso: 180, thigh: -10, shin: -95, upper: [90, -20], fore: 90, holds: 'plate', scene: FLAT_BENCH },
  'push-up': { root: 'hand', fore: [-90, -28], upper: [-90, -170], torso: [20.5, 6], thigh: [200.5, 186], shin: [200.5, 186], foot: -90, scene: 'M-146 6H36' },
  'incline-press': { ...SEATED, torso: 138, upper: [84, -38], fore: 90, holds: 'dumbbell', scene: INCLINE },
  'chest-press': { ...SEATED, torso: 95, upper: [-145, -8], fore: [0, 0], holds: 'handle', scene: UPRIGHT_SEAT },
  'shoulder-press': { ...SEATED, torso: 95, upper: [-48, 82], fore: 90, holds: 'dumbbell', scene: UPRIGHT_SEAT },
  'chest-fly': {
    ...FACING,
    thigh: -70,
    shin: -92,
    upper: 0,
    fore: 0,
    reach: { elbow: [[30, 4], [14, 8]], hand: [[58, -4], [-9, 2]] },
    holds: 'handle',
    scene: 'M-20 12H20M-30 -58V6M30 -58V6',
    zoom: FACING_UPPER,
  },
  // Lying on a bench, seen from above.
  'dumbbell-fly': {
    ...FACING,
    thigh: -62,
    upper: 0,
    fore: 0,
    reach: { elbow: [[30, 4], [14, 8]], hand: [[58, -4], [-9, 2]] },
    holds: 'dumbbell',
    scene: 'M-22 -88H22V16H-22Z',
    zoom: FACING_UPPER,
  },
  'cable-fly': {
    ...FACING,
    upper: 0,
    fore: 0,
    reach: { elbow: [[30, -6], [15, 24]], hand: [[57, -20], [-9, 38]] },
    holds: 'handle',
    cable: [86, -98],
    zoom: FACING_UPPER,
  },
  // Leaning in to a machine with two round pivots: its rigid arms swing from out wide, at the forehead, down and together.
  'multi-fly': {
    ...FACING,
    lean: 0.7,
    upper: 0,
    fore: 0,
    reach: { elbow: [[30, -7], [11, 19]] },
    lever: { pivot: [17, -60], long: 57, turn: [-2, -101] },
    holds: 'handle',
    scene: 'M-46 92H46M-32 92V-110M32 92V-110M-25 -60a8 8 0 1 0 16 0a8 8 0 1 0 -16 0M9 -60a8 8 0 1 0 16 0a8 8 0 1 0 -16 0',
  },
  dip: { root: 'hand', torso: [82, 60], upper: [-90, -174], fore: [-90, -80], thigh: [-98, -108], shin: [-165, -178], load: 'belt', scene: 'M-20 4H20M0 4V60' },
  'handstand-push-up': { root: 'hand', torso: [-90, -80], upper: [-90, -168], fore: [-90, -76], thigh: [90, 94], shin: [90, 92], foot: 90, scene: FLOOR },
  pushdown: { ...STANDING, torso: 84, upper: -100, fore: [38, -80], holds: 'handle', cable: [50, -196], zoom: UPPER },
  'incline-pushdown': { ...SEATED, torso: 138, upper: -58, fore: [80, -36], holds: 'handle', cable: [-66, -128], scene: INCLINE },
  'overhead-extension': { ...STANDING, torso: 90, upper: 98, fore: [232, 96], holds: 'handle', cable: [-62, -84], zoom: [-78, -212, 160] },
  'lying-extension': { ...SEATED, torso: 180, thigh: -10, shin: -95, upper: 100, fore: [205, 96], holds: 'dumbbell', scene: FLAT_BENCH },
  kickback: { root: 'foot', shin: -102, thigh: -68, torso: 32, upper: 196, fore: [-86, -170], holds: 'dumbbell', scene: FLOOR },
  // Pulling
  'pull-up': { root: 'hand', torso: [90, 104], upper: [90, -58], fore: [90, 84], thigh: -82, shin: -146, load: 'belt', scene: BAR },
  pulldown: { ...SEATED, torso: 96, upper: [78, -62], fore: [84, 80], holds: 'handle', cable: [10, -160], scene: SEAT },
  'straight-arm-pulldown': { ...STANDING, torso: 76, upper: [52, -78], fore: [46, -84], holds: 'handle', cable: [84, -196], zoom: [-50, -196, 156] },
  row: { ...SEATED, torso: [78, 96], thigh: 10, shin: -18, upper: [-6, -154], fore: [-4, 4], holds: 'handle', cable: [128, -36], scene: 'M-20 12H24' },
  'bent-row': { root: 'foot', shin: -106, thigh: -60, torso: 28, upper: [-90, -204], fore: [-90, -82], holds: 'plate', scene: FLOOR },
  'chest-supported-row': { root: 'hip', torso: 42, thigh: -128, shin: -128, upper: [-90, -208], fore: [-90, -84], holds: 'dumbbell', scene: 'M-6 16L52 -36M22 -10V50' },
  'rear-fly': { ...FACING, upper: 0, fore: 0, reach: { elbow: [[8, 6], [31, 2]], hand: [[-7, 4], [60, -2]] }, holds: 'handle', zoom: FACING_UPPER },
  // Sideways to the cable like an archer: one arm points along it, the other draws the handle across the chest.
  'archer-pull': {
    ...FACING,
    torso: [94, 82],
    thigh: -36,
    shin: -82,
    upper: 0,
    fore: 0,
    reach: { elbow: [[-20, -4], [31, 7]], hand: [[-47, -19], [6, -1]] },
    other: { upper: 157, fore: 157, thigh: -126, shin: -126 },
    holds: 'handle',
    cable: [-98, -98],
    scene: 'M-108 78H60M-104 78V-116M-104 -98H-98',
    zoom: [-114, -126, 210],
  },
  'face-pull': { ...STANDING, torso: 94, upper: [4, -172], fore: [8, 34], holds: 'handle', cable: [96, -176], zoom: [-56, -186, 140] },
  'side-raise': { ...FACING, upper: [-80, 2], fore: [-84, 10], holds: 'dumbbell', zoom: FACING_UPPER },
  'cable-side-raise': { ...FACING, upper: [-84, 2], fore: [-96, 8], other: { upper: -98, fore: -94 }, holds: 'handle', cable: [-60, 86], zoom: FACING_UPPER },
  shrug: { ...FACING, upper: -84, fore: -88, lift: 9, holds: 'dumbbell', zoom: FACING_UPPER },
  'kelso-shrug': { root: 'hip', torso: 42, thigh: -128, shin: -128, upper: [-90, -122], fore: [-90, -74], holds: 'dumbbell', scene: 'M-6 16L52 -36M22 -10V50' },
  curl: { ...STANDING, torso: 90, upper: -94, fore: [-84, 64], holds: 'dumbbell', zoom: UPPER },
  'cable-curl': { ...STANDING, torso: 90, upper: -94, fore: [-70, 66], holds: 'handle', cable: [62, 0], zoom: UPPER },
  'incline-curl': { ...SEATED, torso: 128, upper: -96, fore: [-90, 58], holds: 'dumbbell', scene: INCLINE },
  'seated-curl': { ...SEATED, torso: 92, upper: -94, fore: [-88, 62], holds: 'dumbbell', scene: SEAT },
  'preacher-curl': { ...SEATED, torso: 78, upper: -40, fore: [-32, 104], holds: 'dumbbell', scene: 'M-16 12H28M4 -42L40 -12L30 52' },
  'wrist-curl': { ...SEATED, torso: 74, upper: -62, fore: -4, wrist: [-52, 44], holds: 'handle', scene: SEAT, zoom: [-14, -84, 108] },
  // Legs and core
  squat: { root: 'foot', shin: [-90, -116], thigh: [-90, -14], torso: [88, 60], upper: [-116, -142], fore: [92, 66], load: 'shoulder', scene: FLOOR },
  'goblet-squat': { root: 'foot', shin: [-90, -116], thigh: [-90, -14], torso: [88, 66], upper: [-78, -84], fore: [62, 58], holds: 'dumbbell', scene: FLOOR },
  lunge: { root: 'foot', shin: [-96, -90], thigh: [-55, 0], torso: 88, upper: -90, fore: -88, other: { foot: [-60, -4], toes: -50 }, holds: 'dumbbell', scene: 'M-84 6H40' },
  'step-up': { root: 'foot', shin: [-114, -90], thigh: [-20, -90], torso: [66, 88], upper: -90, fore: -88, other: { thigh: [-98, -84], shin: [-102, -96] }, holds: 'dumbbell', scene: BOX },
  'step-down': { root: 'foot', shin: [-90, -114], thigh: [-90, -20], torso: [88, 66], upper: -90, fore: -88, other: { thigh: [-84, -98], shin: [-96, -102] }, holds: 'dumbbell', scene: BOX },
  'split-squat': { root: 'foot', shin: [-92, -108], thigh: [-88, -28], torso: [88, 80], upper: -90, fore: -88, other: { foot: [-64, -36] }, holds: 'dumbbell', scene: 'M-62 6H40M-82 -30H-46M-64 -30V6' },
  'romanian-deadlift': { root: 'foot', shin: [-90, -88], thigh: [-90, -70], torso: [88, 10], upper: -90, fore: -90, holds: 'plate', scene: FLOOR },
  deadlift: { root: 'foot', shin: [-90, -104], thigh: [-90, -38], torso: [88, 38], upper: -90, fore: -90, holds: 'plate', scene: FLOOR },
  'one-leg-deadlift': { root: 'foot', shin: [-90, -96], thigh: [-90, -76], torso: [88, 10], upper: -90, fore: -90, other: { thigh: [-96, -184], shin: [-104, -186] }, holds: 'dumbbell', scene: FLOOR },
  // One foot in front, the other with its sole against the wall behind. The hips go back to the wall.
  'wall-deadlift': {
    root: 'foot',
    shin: [-92, -106],
    thigh: [-84, -46],
    torso: [86, 8],
    upper: -90,
    fore: -90,
    other: { foot: [-52, -20], toes: -88 },
    holds: 'dumbbell',
    scene: 'M-57 -150V6H44',
  },
  'cable-kickback': { root: 'hip', torso: 68, upper: -40, fore: 5, thigh: [-76, -142], shin: [-88, -146], other: { thigh: -90, shin: -90 }, load: 'ankle', cable: [78, 84], scene: 'M-50 92H82M78 92V-44' },
  'leg-press': { ...PRESSING, scene: INCLINE },
  'one-leg-press': { ...PRESSING, other: { thigh: -8, shin: -92 }, scene: INCLINE },
  'leg-extension': { ...SEATED, torso: 104, thigh: 2, shin: [-96, -2], upper: -108, fore: -20, load: 'ankle', scene: UPRIGHT_SEAT },
  'seated-leg-curl': { ...SEATED, torso: 104, thigh: 4, shin: [-4, -104], upper: -108, fore: -20, load: 'ankle', scene: UPRIGHT_SEAT },
  'lying-leg-curl': { root: 'hip', torso: 0, thigh: 180, shin: [180, 78], upper: -58, fore: 10, load: 'ankle', scene: 'M-46 13H64M-30 13V52M46 13V52' },
  'calf-raise': { root: 'toe', foot: [-14, -58], shin: -90, thigh: -90, torso: 90, upper: -92, fore: -86, scene: 'M-10 6H50M-60 20H-10V6', zoom: [-60, -96, 120] },
  'calf-press': { ...PRESSING, thigh: 40, shin: 32, foot: [136, 92], scene: INCLINE },
  'glute-bridge': { root: 'shoulder', torso: [180, 205], thigh: [55, 21], shin: [-70, -84], foot: 0, upper: -6, fore: 0, head: 180, load: 'hip', scene: 'M-34 12H112' },
  'hip-thrust': { root: 'shoulder', torso: [142, 180], thigh: [40, 0], shin: [-62, -90], upper: -36, fore: 10, head: 168, load: 'hip', scene: 'M-34 13H12M-10 13V52' },
  adduction: { ...FACING, thigh: [-14, -66], shin: [-84, -92], upper: -72, fore: -112, scene: 'M-24 12H24' },
  abduction: { ...FACING, thigh: [-66, -14], shin: [-92, -84], upper: -72, fore: -112, scene: 'M-24 12H24' },
  crunch: { ...SEATED, torso: [96, 44], upper: [36, -16], fore: [128, 78], scene: SEAT },
  'floor-crunch': { root: 'hip', torso: [180, 142], thigh: 55, shin: -65, foot: 0, upper: [118, 76], fore: [236, 192], scene: 'M-88 12H62' },
  'cable-crunch': { root: 'hip', torso: [82, 14], thigh: -90, shin: 180, foot: 184, upper: [20, -50], fore: [120, 60], holds: 'handle', cable: [84, -130], scene: 'M-62 49H92' },
  'bench-leg-raise': { root: 'shoulder', torso: 150, thigh: [-22, 96], shin: [-22, -14], upper: 122, fore: 172, scene: 'M-48 -36L-58 -19L52 44M-48 -13V72M42 38V72' },
  'leg-raise': { root: 'hand', torso: [90, 98], upper: 90, fore: 90, thigh: [-88, 4], shin: [-92, 0], foot: [-70, 20], scene: BAR },
  'dragon-flag': { root: 'shoulder', torso: [184, 228], thigh: [4, 48], shin: [4, 48], foot: [30, 74], head: 180, upper: 150, fore: 214, scene: 'M-60 13H64M-44 13V46M48 13V46' },
  // Planche, front lever and handstand
  'planche-rotation': { root: 'hand', fore: [-90, -120], upper: [-90, -120], torso: [-90, -12], thigh: [-112, -26], shin: [96, 182], foot: [96, 182], scene: FLOOR },
  'plank-raise': { root: 'hand', fore: [-90, -76], upper: [-90, -166], torso: [-90, -3], thigh: [90, 178], shin: [90, 178], foot: [90, 178], scene: FLOOR },
  'planche-push-up': { root: 'hand', fore: [-123, -76], upper: [-123, -166], torso: [-2, 0], thigh: [-20, -18], shin: [186, 188], foot: [186, 188], scene: FLOOR },
  'lever-raise': { root: 'hand', fore: [90, 122], upper: [90, 122], torso: [90, 0], thigh: [-90, -180], shin: [-90, -180], foot: [-90, -180], scene: BAR },
  'lever-pull-up': { root: 'hand', fore: [120, 96], upper: [120, 204], torso: 0, thigh: 96, shin: 176, foot: 176, scene: BAR },
  'one-arm-handstand': { view: 'front', root: 'hand', torso: [-90, -98], fore: [-90, -92], upper: [-88, -86], thigh: [58, 40], shin: [54, 36], other: { upper: [-92, -184], fore: [-90, -150], thigh: [122, 128], shin: [126, 132] }, scene: FLOOR },
} as const satisfies Record<string, Move>;

export type MoveName = keyof typeof MOVES;
