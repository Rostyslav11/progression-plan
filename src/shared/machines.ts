import type { Machine } from './records';
import { toSlug } from './text';

/** Technogym strength machines, as named on the company's public pages in December 2026. Not complete. */
const TECHNOGYM = {
  'Selection 900': 'Abdominal Crunch|Adductor|Arm Curl|Arm Extension|Chest Press|Delts Machine|Glute Press|Hip Thrust|Lat Machine|Leg Curl|Leg Extension|Leg Press|Low Row|Lower Back|Multi Flight|Pectoral|Prone Leg Curl|Pulley|Reverse Fly|Rotary Torso|Shoulder Press|Standing Calf|Total Abdominal|Upper Back|Vertical Traction',
  'Selection 700': 'Abdominal Crunch|Chest Press|Dual Abductor / Adductor|Dual Leg Curl / Extension|Dual Pectoral / Reverse Fly|Lat Machine|Leg Curl|Leg Extension|Leg Press|Low Row|Multi Hip|Shoulder Press|Vertical Traction',
  Artis: 'Abductor|Adductor|Arm Curl|Arm Extension|Chest Press|Lat Machine|Leg Curl|Leg Extension|Leg Press|Low Row|Lower Back|Multi Hip|Pectoral|Rear Delt Row|Rotary Torso|Shoulder Press|Squat|Total Abdominal|Vertical Traction',
  Biostrength: 'Abductor|Adductor|Arm Curl|Arm Extension|Chest Press|Leg Curl|Leg Extension|Leg Press|Low Row|Lower Back|Pectoral|Reverse Fly|Shoulder Press|Total Abdominal|Vertical Traction',
  'Pure Strength': 'Belt Squat|Biceps|Calf|Chest Press|Deadlift|Hack Squat|Hip Thrust|Incline Chest Press|Leg Extension|Leg Press|Linear Leg Press|Low Row|Lower Back Bench|Olympic Decline Bench|Pulldown|Pullover|Rear Kick|Row|Seated Calf|Seated Dip|Shoulder Press|Standing Abductor|Standing Leg Curl|Wide Chest Press',
  Cables: 'Adjustable Pulley|Cable Crossover|Cable Station 4|Cable Station 5|Cable Station 8|Cable Station 12|Cable Station 16|Cable Tower|Dual Adjustable Pulley|High Low Pulley',
  'Smith machine': 'Multipower',
};

export const MACHINE_LIST: readonly Machine[] = Object.entries(TECHNOGYM).flatMap(([line, names]) =>
  names.split('|').map((name) => ({ id: toSlug(`${line} ${name}`), name, line, mine: false })),
);

/** The person's own machines first, then every listed one they have not touched yet. */
export function allMachines(own: readonly Machine[]): Machine[] {
  const known = new Set(own.map((machine) => machine.id));
  return [...own, ...MACHINE_LIST.filter((machine) => !known.has(machine.id))];
}
