/** Planche and front lever, from easy to hard. */
export const LEVELS = {
  tuck: 'Tuck',
  'advanced-tuck': 'Advanced tuck',
  'super-tuck': 'Super advanced tuck',
  straddle: 'Straddle',
  'half-lay': 'Half lay',
  full: 'Full',
} as const;

export type Level = keyof typeof LEVELS;

export const LEVEL_ORDER = Object.keys(LEVELS) as Level[];

/** One level easier, without a stop at straddle, or the easiest one. */
export const easier = (level: Level): Level =>
  LEVEL_ORDER.slice(0, LEVEL_ORDER.indexOf(level)).findLast((item) => item !== 'straddle') ?? level;

/** The level `by` steps harder, or the hardest one. */
export const harder = (level: Level, by: number): Level =>
  LEVEL_ORDER[Math.min(LEVEL_ORDER.length - 1, LEVEL_ORDER.indexOf(level) + by)] ?? level;
