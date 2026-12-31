import type { Muscle } from './muscles';

/** Parts of the training that tire at different speeds, so each can have a light week of its own. */
export const AREAS = { legs: 'Legs', upper: 'Upper body', skills: 'Skills' } as const;

export type Area = keyof typeof AREAS;

export const AREA_ORDER = Object.keys(AREAS) as Area[];

const LEGS = new Set<string>(['glutes', 'quads', 'hamstrings', 'adductors', 'calves'] satisfies Muscle[]);

/** A skill is a skill, whatever it works. Any other exercise goes by the muscles it works most. */
export function areaOf({ skill, muscles }: { skill?: string | undefined; muscles?: Partial<Record<Muscle, number>> | undefined }): Area {
  if (skill) return 'skills';
  const shares = Object.entries(muscles ?? {});
  const legs = shares.reduce((sum, [muscle, share]) => sum + (LEGS.has(muscle) ? share : 0), 0);
  const all = shares.reduce((sum, [, share]) => sum + share, 0);
  return legs > all / 2 ? 'legs' : 'upper';
}
