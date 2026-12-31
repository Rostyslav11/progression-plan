export const MUSCLES = {
  chest: 'Chest',
  serratus: 'Serratus',
  lats: 'Lats',
  'upper-back': 'Upper back',
  'upper-traps': 'Upper traps',
  'lower-back': 'Lower back',
  'front-delts': 'Front delts',
  'side-delts': 'Side delts',
  'rear-delts': 'Rear delts',
  biceps: 'Biceps',
  triceps: 'Triceps',
  forearms: 'Forearms',
  core: 'Abs, core',
  glutes: 'Glutes',
  quads: 'Quads',
  hamstrings: 'Hamstrings',
  adductors: 'Adductors',
  calves: 'Calves',
} as const;

export type Muscle = keyof typeof MUSCLES;
