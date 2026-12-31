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

/** The level `by` steps harder, or the hardest one. */
export const harder = (level: Level, by: number): Level =>
  LEVEL_ORDER[Math.min(LEVEL_ORDER.length - 1, LEVEL_ORDER.indexOf(level) + by)] ?? level;
