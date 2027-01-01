import { AREA_ORDER, AREAS } from './areas';
import { sevenDayAverage, weeklyChange } from './bodyweight';
import { addDays, type Day } from './dates';
import type { History } from './history';
import { LEVEL_ORDER, LEVELS } from './levels';
import { fullWeek, goalsOn, lastDayOf } from './light';
import { MUSCLES } from './muscles';
import { ACTIVE_DAYS, bestPoint, overview, seriesOf, type Point, type Standing } from './progress';
import { goalsMove, isLightWeek, moveUps, weekGoals, type WeekGoal } from './progression';
import type { Band, BodyWeight, Entry, Exercise, Light, LoggedSet, Machine, Plan, PlanItem, Session } from './records';
import { levelRows } from './skills';
import { defaultGoal } from './target';
import { counted, formatNumber } from './text';
import { muscleSets, plannedMuscleSets, type MuscleSets } from './volume';
import { fullSetText, goalText, shapeText } from './words';
import { goalInWeek, planWeek, isDeload, isSkipped, usualMachine, weekAround, WEEKDAYS, weekdayOf } from './workout';

/** All the training as plain text, for Claude or anyone else who should give advice on it. */

export type ReportOptions = {
  /** How far back the workouts go. Null is everything. */
  weeks: number | null;
  bodyWeight: boolean;
  /** Pain and everything typed by hand, apart from the text meant for the report. */
  notes: boolean;
};

export type ReportData = {
  sessions: readonly Session[];
  exercises: ReadonlyMap<string, Exercise>;
  history: History;
  plan: Plan | null;
  machines: readonly Machine[];
  bands: readonly Band[];
  weights: readonly BodyWeight[];
  answers: readonly Light[];
  goalKg: number | null;
  about: string;
  today: Day;
};

/** More columns than this and a table is hard to read, for people and for Claude. */
const TABLE_WEEKS = 12;
export const LAST_LINE = 'End of report';

const n = formatNumber;
/** User text on one line, and without the sign that splits table cells. */
const flat = (text: string) => text.replace(/\s+/g, ' ').replaceAll('|', '/').trim();
const row = (cells: readonly string[]) => `| ${cells.join(' | ')} |`;
const table = (head: readonly string[], rows: readonly string[][]) => [row(head), row(head.map(() => '---')), ...rows.map(row)];
const withDay = (day: Day) => `${day} ${WEEKDAYS[weekdayOf(day)]!.slice(0, 3)}`;

export function reportText(data: ReportData, options: ReportOptions): string {
  const { sessions, today } = data;
  const trained = sessions.filter((session) => session.day <= today && session.entries.some((entry) => entry.sets.length > 0 || entry.skipped));
  const from = options.weeks === null ? (trained.map((session) => session.day).sort()[0] ?? today) : addDays(today, 1 - options.weeks * 7);
  const shown = trained.filter((session) => session.day >= from).sort((a, b) => b.day.localeCompare(a.day) || b.id.localeCompare(a.id));
  const sections = [
    head(data, from, shown),
    howToRead(data, options),
    aboutPart(data, options),
    planPart(data, from),
    standingPart(data),
    levelPart(data),
    musclePart(data, from),
    options.bodyWeight ? weightPart(data, from) : [],
    workoutPart(data, options, shown),
    [LAST_LINE],
  ];
  return `${sections
    .filter((lines) => lines.length > 0)
    .map((lines) => lines.join('\n'))
    .join('\n\n')}\n`;
}

function head({ today }: ReportData, from: Day, shown: readonly Session[]): string[] {
  const skipped = shown.filter(isSkipped).length;
  return [
    '# Training report',
    `Made on ${withDay(today)} from a training log. Workouts from ${from} to ${today}: ${shown.length - skipped}${skipped > 0 ? ` and ${skipped} skipped` : ''}, the newest first.`,
    `The last line is "${LAST_LINE}". If it is missing, the text was cut off and the oldest workouts are not in it.`,
  ];
}

function howToRead({ bands, exercises, sessions }: ReportData, { notes }: ReportOptions): string[] {
  const has = (test: (exercise: Exercise) => unknown) => [...exercises.values()].some(test);
  return [
    '## How to read it',
    '- 7.6 reps means 7 full reps and 60% of the next one.',
    ...(has((item) => item.eachSide) ? ['- 8/7 reps means 8 on one side and 7 on the other.'] : []),
    ...(has((item) => item.bent) ? ['- 3 + 2 reps means 3 with straight legs, then 2 with bent knees in the same set.'] : []),
    ...(has((item) => item.bodyweight) ? ['- On pull-ups, chin-ups and dips the weight is what hangs on top of the body.'] : []),
    ...(has((item) => item.levels) ? [`- Levels from easy to hard: ${LEVEL_ORDER.map((level) => LEVELS[level].toLowerCase()).join(', ')}.`] : []),
    ...(bands.length > 0
      ? [`- Bands from light to strong: ${bands.map((band) => flat(band.name) + (band.kg ? ` (${n(band.kg)} kg)` : '')).join(', ')}. A lighter band is harder.`]
      : []),
    '- Exercises are listed in the order they were done. Work for the same muscles earlier in a workout makes the later exercise weaker.',
    '- "Deload" means fewer sets on purpose, sometimes with less weight, to recover. It is not a drop.',
    ...(sessions.some((session) => session.estimated) ? ['- "about" before a date means the date is a guess. The order of those workouts is right, the number of weeks may not be.'] : []),
    ...(sessions.some((session) => session.entries.some((entry) => entry.unsure))
      ? ['- "Not certain" is a line of an old log that may be wrong or a copy of the time before. It counts nowhere in this report.']
      : []),
    ...(notes ? ['- Pain goes from 0 (none) to 3 (stop).'] : []),
  ];
}

function aboutPart({ about, goalKg }: ReportData, { bodyWeight }: ReportOptions): string[] {
  const lines = [...(about.trim() ? [about.trim()] : []), ...(bodyWeight && goalKg !== null ? [`Goal body weight: ${n(goalKg)} kg.`] : [])];
  return lines.length > 0 ? ['## Goals and rules', ...lines] : [];
}

// ------------------------------------------------------------------ the plan

/** " (week 1 to 3: 5 × 5 s, 5 × 6 s, 6 × 6 s)" for a goal that moves from week to week, nothing for one that stays. */
const byWeek = (weeks: readonly WeekGoal[], exercise: Exercise): string =>
  goalsMove(weeks) ? ` (week 1 to ${weeks.length}: ${weeks.map(({ goal }) => goalText(goal, exercise)).join(', ')})` : '';

/** ", at advanced tuck, a band after 2 sets and 1 level harder with it" */
function skillPart({ level, bandAfter, levelUp }: PlanItem): string {
  const parts = [
    level && `at ${LEVELS[level].toLowerCase()}`,
    bandAfter !== undefined && `a band after ${counted(bandAfter, 'set')}${levelUp ? ` and ${counted(levelUp, 'level')} harder with it` : ''}`,
  ].filter(Boolean);
  return parts.map((part) => `, ${part}`).join('');
}

function planPart({ plan, exercises, answers, today }: ReportData, from: Day): string[] {
  if (!plan) return [];
  const week = planWeek(plan, today) ?? 1;
  const allWeeks = Array.from({ length: plan.weeks }, (_, index) => index + 1);
  const lightWeeks = allWeeks.filter((item) => isLightWeek(plan, item));
  const days = [...plan.days].sort((a, b) => a.weekday - b.weekday);
  const chosen = answers.filter((item) => item.answer === 'light' && lastDayOf(item) >= from);
  const changes = (plan.changes ?? []).filter((item) => item.day >= from);
  return [
    '## The plan',
    `${flat(plan.name)}, started ${plan.start}, now week ${week} of ${plan.weeks}${lightWeeks.length > 0 ? `. The plan suggests a deload in week ${lightWeeks.join(', ')}, and it is only one when chosen` : ''}. Below is what this week asks for in full.`,
    ...days.map((day) => {
      const items = day.items.flatMap((item) => {
        const exercise = exercises.get(item.exercise);
        if (!exercise) return [];
        const weeks = allWeeks.map((other) => ({ week: other, goal: goalInWeek(item, other), light: lightWeeks.includes(other) }));
        const goal = goalText(goalInWeek(item, fullWeek(plan, week)), exercise) + byWeek(weeks, exercise) + skillPart(item);
        return [`- ${flat(exercise.name)}: ${goal}${item.note ? `. ${flat(item.note)}` : ''}`];
      });
      return [`${WEEKDAYS[day.weekday]}, ${flat(day.title)}${items.length > 0 ? ':' : '.'}`, ...items].join('\n');
    }),
    ...(chosen.length > 0
      ? [
          `Deload days chosen: ${chosen
            .map((item) => `${item.from} to ${lastDayOf(item)} (${AREA_ORDER.filter((area) => item.areas.includes(area)).map((area) => AREAS[area].toLowerCase()).join(', ')})`)
            .join('; ')}.`,
        ]
      : []),
    ...(changes.length > 0 ? [`Changes to the plan: ${changes.map((item) => `${item.day} ${flat(item.text)}`).join('; ')}.`] : []),
  ];
}

// ------------------------------------------------------------------ where everything stands

/** What the next workout asks for, and what it takes to go up. */
function nextOf(data: ReportData, { exercise }: Standing): string {
  const { plan, history, weights, bands, today } = data;
  const past = history.get(exercise.id) ?? [];
  const full = past.filter((item) => !item.entry.light);
  const last = past[0]!;
  const weeks = plan ? weekGoals(plan, weekdayOf(last.session.day), exercise.id) : [];
  const goal = weeks.find((item) => item.week === (plan && fullWeek(plan, planWeek(plan, today) ?? 1)))?.goal ?? last.entry.goal ?? defaultGoal(exercise);
  const machine = usualMachine(history, exercise.id);
  const entry: Entry = { id: exercise.id, exercise: exercise.id, sets: [], goal, ...(machine && { machine }) };
  const setting = { exercise, entry, past: full.length > 0 ? full : past, day: addDays(today, 1), gym: last.session.gym, weights, bands };
  return moveUps(setting, goal, weeks)
    .map((up) => (up.ready ? `${up.next} (ready)` : `${up.next} when ${up.when}`))
    .join('; ');
}

function standingPart(data: ReportData): string[] {
  const { history, exercises, weights, bands, today } = data;
  const { now, older } = overview(history, exercises, weights, today);
  if (now.length + older.length === 0) return [];
  /** The best set of the last day and of all days that can be compared with it. */
  const setsOf = ({ exercise }: Standing) => {
    const [series] = seriesOf(history.get(exercise.id) ?? [], exercise, exercises, weights);
    const [last, best] = [series?.points.at(-1), series && bestPoint(series.points)];
    if (!series || !last || !best) return { last: '', best: '' };
    const shape = shapeText(series.shape, bands).toLowerCase();
    const text = ({ best: set, day }: Point) => `${fullSetText(set, exercise)}${shape && ` ${shape}`} on ${day}`;
    return { last: text(last), best: text(best) };
  };
  return [
    '## Where each exercise stands',
    'Up: a new best in one of the last two workouts. Steady: near the best. Stalled: no better for 3 weeks or more. Down: more than 5% under the best of the last 12 weeks in two workouts in a row, on days that can be compared. New: too little to compare.',
    ...table(
      ['Exercise', 'Flag', 'Why', 'Last time', 'Best', 'Goes up to'],
      now.map((standing) => {
        const { last, best } = setsOf(standing);
        return [flat(standing.exercise.name), standing.flag, flat(standing.note), last, last === best ? 'the same' : best, flat(nextOf(data, standing))];
      }),
    ),
    ...(older.length > 0
      ? [
          '',
          `Not done for ${ACTIVE_DAYS / 7} weeks or more, with the best and the last day: ${older
            .map((standing) => `${flat(standing.exercise.name)} ${setsOf(standing).best}, last ${standing.lastDay}`)
            .join('; ')}.`,
        ]
      : []),
  ];
}

function levelPart({ history, exercises, bands }: ReportData): string[] {
  const skills = (['planche', 'front-lever'] as const).flatMap((skill) => {
    const rows = levelRows(skill, history, exercises, bands).filter((item) => item.bests.length > 0);
    if (rows.length === 0) return [];
    return [
      `${skill === 'planche' ? 'Planche' : 'Front lever'}:`,
      ...rows.map(({ level, bests }) => `- ${LEVELS[level]}: ${bests.map((best) => `${flat(best.exercise.name)} ${best.text}${best.band ? ` with the ${flat(best.band)} band` : ''} (${best.day})`).join('; ')}`),
    ];
  });
  return skills.length > 0 ? ['## Best at each skill level, hardest first', ...skills] : [];
}

// ------------------------------------------------------------------ sets and body weight

const share = ({ lifts, skills }: MuscleSets) => (lifts + skills === 0 ? '0' : skills === 0 ? n(lifts) : `${n(lifts)}+${n(skills)}`);

function musclePart(data: ReportData, from: Day): string[] {
  const { sessions, exercises, plan, today } = data;
  const monday = weekAround(today)[0]!;
  const weeks = Array.from({ length: TABLE_WEEKS }, (_, index) => addDays(monday, -7 * index)).filter((start) => addDays(start, 6) >= from);
  const done = weeks.map((start) => muscleSets(sessions, exercises, start, addDays(start, 6)));
  const week = plan && planWeek(plan, today);
  const planned = plan && week ? plannedMuscleSets(plan, exercises, week, (item, weekday) => goalsOn(data, weekAround(today)[weekday - 1]!)(item).goal) : null;
  const rows = Object.values(MUSCLES).flatMap((name, index) => {
    const cells = [...(planned ? [planned[index]!] : []), ...done.map((column) => column[index]!)];
    return cells.some((cell) => cell.lifts + cell.skills > 0) ? [[name, ...cells.map(share)]] : [];
  });
  if (rows.length === 0) return [];
  return [
    '## Hard sets per muscle and week',
    'A set counts 1 for a main muscle and 0.5 for one that helps. 6+4 means 6 from lifts and 4 from planche, front lever and handstand work. The first week is still running.',
    ...table(['Muscle', ...(planned ? ['Planned this week'] : []), ...weeks.map((start) => `From ${start}`)], rows),
  ];
}

function weightPart({ weights, today }: ReportData, from: Day): string[] {
  const inPeriod = sevenDayAverage([...weights]).filter((point) => point.day >= from);
  const last = [...weights].sort((a, b) => b.day.localeCompare(a.day))[0];
  if (!last || last.day < from) return [];
  // The last average of each week is enough to see where it is going.
  const perWeek = new Map(inPeriod.map((point) => [weekAround(point.day)[0]!, point]));
  const change = weeklyChange([...weights], today);
  return [
    '## Body weight',
    `Last weigh-in: ${n(last.kg)} kg on ${last.day}.${change === null ? '' : ` This week against last week: ${change > 0 ? '+' : ''}${n(change)} kg.`}`,
    ...(perWeek.size > 0 ? [`7-day averages, one a week: ${[...perWeek.values()].reverse().map((point) => `${point.day} ${point.kg.toFixed(1)}`).join(', ')}.`] : ['Too few weigh-ins for an average.']),
  ];
}

// ------------------------------------------------------------------ every set

/** Everything that the sets of one group share: "30 kg", "Advanced tuck, green band", "warm-up 20 kg". */
function groupHead(set: LoggedSet, exercise: Exercise, bands: readonly Band[]): string {
  const load =
    exercise.measure !== 'weight' ? '' : set.stack !== undefined ? `pin ${n(set.stack)} ×` : set.kg === undefined ? '' : exercise.bodyweight && set.kg === 0 ? 'no extra weight ×' : `${n(set.kg)} kg ×`;
  return [set.warmup && 'warm-up', shapeText(set, bands).toLowerCase(), load].filter(Boolean).join(' ');
}

function amountText(set: LoggedSet, exercise: Exercise, notes: boolean): string {
  const reps = set.reps === undefined ? '?' : n(set.reps) + (set.other === undefined ? '' : `/${n(set.other)}`);
  const text = exercise.measure === 'hold' ? (set.seconds === undefined ? '?' : `${n(set.seconds)} s`) : reps + (set.bent ? ` + ${n(set.bent)}` : '');
  if (!notes || !set.note) return text;
  return text === '?' ? flat(set.note) : `${text} (${flat(set.note)})`;
}

/** "30 kg × 7.6, 6", "advanced tuck 6 s, 5 s; super advanced tuck, green band 6 s" */
export function allSetsText(sets: readonly LoggedSet[], exercise: Exercise, bands: readonly Band[], notes = true): string {
  const groups: { head: string; amounts: string[] }[] = [];
  for (const set of sets) {
    const head = groupHead(set, exercise, bands);
    const last = groups.at(-1);
    if (last && last.head === head) last.amounts.push(amountText(set, exercise, notes));
    else groups.push({ head, amounts: [amountText(set, exercise, notes)] });
  }
  return groups.map((group) => [group.head, group.amounts.join(', ')].filter(Boolean).join(' ')).join('; ');
}

function entryLine(entry: Entry, { exercises, bands, machines }: ReportData, notes: boolean): string {
  const exercise = exercises.get(entry.exercise);
  const name = flat(exercise?.name ?? entry.exercise);
  if (!exercise) return `- ${name}: not known any more`;
  if (entry.unsure) return `- ${name}: not certain, ${entry.raw ? `written as "${flat(entry.raw)}"` : flat(entry.unsure)}`;
  if (entry.skipped) return `- ${name}: skipped`;
  if (entry.sets.length === 0) return `- ${name}: not done`;
  const machine = entry.machine && machines.find((item) => item.id === entry.machine)?.name;
  const goal = entry.goal && goalText(entry.goal, exercise);
  const extra = [goal && `goal ${goal}`, entry.light && 'deload', machine && flat(machine)].filter(Boolean);
  return `- ${name}: ${allSetsText(entry.sets, exercise, bands, notes)}${extra.length > 0 ? ` [${extra.join(', ')}]` : ''}${notes && entry.note ? `. ${flat(entry.note)}` : ''}`;
}

function workoutPart(data: ReportData, { notes }: ReportOptions, shown: readonly Session[]): string[] {
  if (shown.length === 0) return ['## Workouts', 'None in this period.'];
  const lines = shown.map((session) => {
    const { pain } = session;
    const sore = notes && pain ? (['elbows', 'wrists', 'shoulders'] as const).filter((joint) => pain[joint] > 0).map((joint) => `${joint} ${pain[joint]}`) : [];
    const facts = [
      `${session.estimated ? 'about ' : ''}${withDay(session.day)}`,
      flat(session.title),
      isSkipped(session) ? 'skipped' : isDeload(session) && 'deload',
      session.gym && `gym: ${session.gym}`,
      sore.length > 0 && `pain: ${sore.join(', ')}`,
    ].filter(Boolean);
    return [
      `### ${facts.join(', ')}`,
      ...(isSkipped(session) ? [] : session.entries.map((entry) => entryLine(entry, data, notes))),
      ...(notes && session.note ? [`Note: ${flat(session.note)}`] : []),
    ].join('\n');
  });
  return ['## Workouts, newest first', lines.join('\n\n')];
}
