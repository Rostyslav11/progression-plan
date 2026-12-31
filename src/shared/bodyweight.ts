import { addDays, daysBetween, type Day } from './dates';
import type { BodyWeight } from './records';

export type AveragePoint = { day: Day; kg: number };

/** Losing faster than this costs muscle and strength. */
export const FASTEST_SAFE_LOSS = 0.6;
export const AIM_LOSS = 0.5;

const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
const round = (value: number, places: number) => Math.round(value * 10 ** places) / 10 ** places;

const inWindow = (entries: BodyWeight[], end: Day, days: number) =>
  entries.filter((entry) => {
    const age = daysBetween(entry.day, end);
    return age >= 0 && age < days;
  });

/**
 * The average of the last 7 days, for each day with an entry. Weight swings by a kilo or
 * more from water alone, so the line needs three entries in its week before it is drawn.
 */
export function sevenDayAverage(entries: BodyWeight[]): AveragePoint[] {
  const sorted = [...entries].sort((a, b) => a.day.localeCompare(b.day));
  return sorted.flatMap(({ day }) => {
    const week = inWindow(sorted, day, 7);
    return week.length < 3 ? [] : [{ day, kg: round(mean(week.map((entry) => entry.kg)), 2) }];
  });
}

/** This week's average minus last week's, or null when either week has under 3 entries. */
export function weeklyChange(entries: BodyWeight[], today: Day): number | null {
  const thisWeek = inWindow(entries, today, 7);
  const lastWeek = inWindow(entries, addDays(today, -7), 7);
  if (thisWeek.length < 3 || lastWeek.length < 3) return null;
  return round(mean(thisWeek.map((e) => e.kg)) - mean(lastWeek.map((e) => e.kg)), 1);
}

export type WeightAdvice = { tone: 'plain' | 'warn'; text: string };

export function weightAdvice(change: number | null): WeightAdvice {
  if (change === null) {
    return { tone: 'plain', text: 'Log three days in each of two weeks to see how fast your weight is moving.' };
  }
  if (change < -FASTEST_SAFE_LOSS) {
    return {
      tone: 'warn',
      text: `Down ${-change} kg in a week. That is faster than ${FASTEST_SAFE_LOSS}, so you may lose strength. Eat a little more.`,
    };
  }
  if (change < 0) return { tone: 'plain', text: `Down ${-change} kg in a week. Aim to lose at most ${AIM_LOSS}.` };
  if (change === 0) return { tone: 'plain', text: 'No change from last week.' };
  return { tone: 'plain', text: `Up ${change} kg in a week.` };
}

export const MIN_KG = 30;
export const MAX_KG = 250;

/** Reads what a person types: "84,2" and "84.2" are the same weight. Null if it is not one. */
export function parseKg(text: string): number | null {
  const cleaned = text.trim().replace(',', '.');
  if (!/^\d{2,3}(\.\d{0,2})?$/.test(cleaned)) return null;
  const kg = round(Number(cleaned), 1);
  return kg >= MIN_KG && kg <= MAX_KG ? kg : null;
}

export const stepKg = (kg: number, step: number): number => Math.min(MAX_KG, Math.max(MIN_KG, round(kg + step, 1)));
