/**
 * Training days are calendar days on the phone, kept as 'YYYY-MM-DD'. All arithmetic
 * runs in UTC on that text, so summer time never adds or drops a day.
 */
export type Day = string;

const DAY_MS = 86_400_000;
const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const toMs = (day: Day) => Date.parse(`${day}T00:00:00Z`);
const fromMs = (ms: number): Day => new Date(ms).toISOString().slice(0, 10);

export function isDay(value: string): boolean {
  if (!DAY_PATTERN.test(value)) return false;
  const ms = toMs(value);
  return !Number.isNaN(ms) && fromMs(ms) === value;
}

/** The calendar day where the phone is. */
export function localDay(date: Date = new Date()): Day {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export const addDays = (day: Day, days: number): Day => fromMs(toMs(day) + days * DAY_MS);

export const daysBetween = (from: Day, to: Day): number => Math.round((toMs(to) - toMs(from)) / DAY_MS);

const longFormat = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const shortFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/** "Friday 1 January" */
export const formatLong = (day: Day): string => longFormat.format(toMs(day)).replace(',', '');

/** Last December needs no year in January, but the one before does. */
const NEAR_DAYS = 300;
const yearWhenFar = (day: Day, today: Day) => (Math.abs(daysBetween(day, today)) < NEAR_DAYS ? '' : ` ${day.slice(0, 4)}`);

/** "Friday 1 January", and "Friday 1 January 2027" when that is long ago. */
export const formatWithYear = (day: Day, today: Day): string => formatLong(day) + yearWhenFar(day, today);

/** "1 Jan" */
export const formatShort = (day: Day): string => shortFormat.format(toMs(day));

/** "1 Jan", and "1 Jan 2027" when that is long ago. */
export const formatShortWithYear = (day: Day, today: Day): string => formatShort(day) + yearWhenFar(day, today);
