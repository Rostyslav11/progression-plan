import { describe, expect, it } from 'vitest';
import { BANDS, EXERCISES, lastWeek, MACHINE, oldDay, planFrom } from '@/test/sample';
import { addDays } from './dates';
import { buildHistory } from './history';
import type { Exercise, Session } from './records';
import { allSetsText, LAST_LINE, reportText, type ReportData, type ReportOptions } from './report';

const TODAY = '2026-06-10'; // a Wednesday
const ALL: ReportOptions = { weeks: null, bodyWeight: true, notes: true };

function dataWith(more: Partial<ReportData> = {}): ReportData {
  const sessions = more.sessions ?? [lastWeek(TODAY), oldDay];
  return {
    sessions,
    exercises: new Map(EXERCISES.map((item) => [item.id, item])),
    history: buildHistory(sessions),
    plan: planFrom(TODAY),
    machines: [MACHINE],
    bands: BANDS.list,
    weights: [],
    answers: [],
    goalKg: null,
    about: '',
    today: TODAY,
    ...more,
  };
}

const lineWith = (text: string, start: string) => text.split('\n').find((line) => line.startsWith(start));
const part = (text: string, title: string) => text.split('\n## ').find((item) => item.startsWith(title)) ?? '';

const exercise = (id: string) => EXERCISES.find((item) => item.id === id)!;

describe('the report', () => {
  it('starts with what it covers and ends with a line that shows it is whole', () => {
    const text = reportText(dataWith(), ALL);
    expect(text).toMatch(/^# Training report\nMade on 2026-06-10 Wed .* from 2025-03-03 to 2026-06-10: 2, the newest first/);
    expect(text.trimEnd().endsWith(`\n${LAST_LINE}`)).toBe(true);
  });

  it('writes down every set with its level, band, weight and machine', () => {
    const workouts = part(reportText(dataWith(), ALL), 'Workouts');
    expect(workouts).toContain('### 2026-06-03 Wed, Whole body, gym: one');
    expect(workouts).toContain('- Planche hold: tuck 5 s, 4 s; advanced tuck, green band 6 s');
    expect(workouts).toContain('- Front lever raises: 3 + 1');
    expect(workouts).toContain('- Bench press: 40 kg × 8, 8');
    expect(workouts).toContain('- Leg press: 90 kg × 9 [Leg Press]');
  });

  it('marks a guessed date, and a line that is not certain', () => {
    const text = reportText(dataWith(), ALL);
    expect(text).toContain('### about 2025-03-03 Mon, Push');
    expect(text).toContain('- Dumbbell press: not certain, written as "db press 44 or 14 x5"');
    expect(text).toContain('"about" before a date means the date is a guess');
    // Nothing to explain when there is nothing of the kind.
    expect(reportText(dataWith({ sessions: [lastWeek(TODAY)] }), ALL)).not.toMatch(/a guess|Not certain/);
  });

  it('goes back as far as asked', () => {
    const text = reportText(dataWith(), { ...ALL, weeks: 4 });
    expect(text).toContain('Workouts from 2026-05-14 to 2026-06-10: 1,');
    expect(text).not.toContain('about 2025-03-03');
    // Records come from everything, or an old best would seem never to have been.
    expect(text).toContain('Bench press');
    expect(reportText(dataWith({ sessions: [oldDay] }), { ...ALL, weeks: 4 })).toContain('None in this period.');
  });

  it('says which workouts were a deload', () => {
    const easy = { ...lastWeek(TODAY), entries: lastWeek(TODAY).entries.map((entry) => ({ ...entry, light: true as const })) };
    expect(reportText(dataWith({ sessions: [easy] }), ALL)).toMatch(/### .*Whole body, deload/);
  });

  it('tells a skipped day from a workout', () => {
    const skipped: Session = { id: 's', day: TODAY, title: 'Legs', entries: [{ id: 'b', exercise: 'leg-press', sets: [], skipped: true }] };
    const text = reportText(dataWith({ sessions: [lastWeek(TODAY), skipped] }), ALL);
    expect(text).toContain(': 1 and 1 skipped, the newest first');
    expect(text).toContain('Legs, skipped\n\n###');
    expect(text).not.toContain('- Leg press: skipped');
  });

  it('says what was planned, skipped, light, sore and noted', () => {
    const session: Session = {
      ...lastWeek(TODAY),
      pain: { elbows: 1, wrists: 0, shoulders: 2 },
      note: 'Slept\nbadly',
      entries: [
        { id: 'a', exercise: 'bench-press', goal: { sets: 2, from: 5, to: 8 }, light: true, note: 'Slow | steady', sets: [{ kg: 20, reps: 10, warmup: true }, { kg: 40, reps: 7.6, note: 'grip' }] },
        { id: 'b', exercise: 'leg-press', sets: [], skipped: true },
        { id: 'c', exercise: 'pull-ups', sets: [] },
        { id: 'd', exercise: 'planche-hold', sets: [{ note: '4 tries' }] },
        { id: 'e', exercise: 'gone', sets: [{ reps: 1 }] },
      ],
    };
    const full = reportText(dataWith({ sessions: [session] }), ALL);
    expect(full).toContain('pain: elbows 1, shoulders 2');
    expect(full).toContain('- Bench press: warm-up 20 kg × 10; 40 kg × 7.6 (grip) [goal 2 × 5–8, deload]. Slow / steady');
    expect(full).toContain('- Leg press: skipped');
    expect(full).toContain('- Pull-ups: not done');
    expect(full).toContain('- Planche hold: 4 tries');
    expect(full).toContain('- gone: not known any more');
    expect(full).toContain('Note: Slept badly');

    const plain = reportText(dataWith({ sessions: [session] }), { ...ALL, notes: false });
    expect(plain).toContain('- Bench press: warm-up 20 kg × 10; 40 kg × 7.6 [goal 2 × 5–8, deload]\n');
    expect(plain).not.toMatch(/pain|Pain|Slept|Slow|grip|tries/);
  });

  it('leaves out days to come and days without anything done', () => {
    const empty: Session = { id: 'x', day: addDays(TODAY, -1), title: 'Nothing', entries: [{ id: 'a', exercise: 'bench-press', sets: [] }] };
    const later: Session = { ...lastWeek(TODAY), id: 'y', day: addDays(TODAY, 3), title: 'Later' };
    const text = reportText(dataWith({ sessions: [empty, later, lastWeek(TODAY)] }), ALL);
    expect(text).not.toMatch(/Nothing,|Later/);
  });
});

describe('the parts before the workouts', () => {
  it('gives the goals and rules in the own words of the person', () => {
    const text = reportText(dataWith({ about: 'Two hard sets.\nNever more.', goalKg: 70 }), ALL);
    expect(part(text, 'Goals and rules')).toBe('Goals and rules\nTwo hard sets.\nNever more.\nGoal body weight: 70 kg.\n');
    expect(reportText(dataWith({ goalKg: 70 }), { ...ALL, bodyWeight: false })).not.toMatch(/Goals and rules|70/);
  });

  it('gives the plan, week by week where the goal moves', () => {
    const plan = planFrom(TODAY);
    const [monday, ...others] = plan.days;
    const items = [{ ...monday!.items[0]!, from: [5, 6, 7, 4], to: [5, 6, 7, 4], sets: [3, 3, 3, 1], note: 'Flat back' }, { exercise: 'bench-press', sets: [2, 2, 2, 1], from: [5], to: [8] }];
    const changed = {
      ...plan,
      days: [{ ...monday!, title: 'Push', items }, { ...others[0]!, title: 'Rest', items: [] }],
      changes: [{ day: '2020-01-01', text: 'Long ago' }, { day: TODAY, text: 'Bench press in place of Dips' }],
    };
    const text = part(reportText(dataWith({ plan: changed, answers: [{ from: TODAY, days: 7, areas: ['legs'], answer: 'light' }] }), { ...ALL, weeks: 4 }), 'The plan');
    expect(text).toContain('now week 1 of 4. The plan suggests a deload in week 4, and it is only one when chosen.');
    expect(text).toContain('Monday, Push:\n- Planche hold: 3 × 5 s (week 1 to 4: 3 × 5 s, 3 × 6 s, 3 × 7 s, 1 × 4 s), at tuck, a band after 2 sets and 1 level harder with it. Flat back');
    // The light week is named once, not again for each exercise.
    expect(text).toContain('- Bench press: 2 × 5–8\n');
    expect(text).toContain('Tuesday, Rest.');
    expect(text).toContain('Deload days chosen: 2026-06-10 to 2026-06-16 (legs).');
    expect(text).toContain('Changes to the plan: 2026-06-10 Bench press in place of Dips.');
    expect(text).not.toContain('Long ago');
    expect(reportText(dataWith({ plan: null }), ALL)).not.toContain('## The plan');
  });

  it('says where each exercise stands and what comes next', () => {
    const before: Session = { ...lastWeek(TODAY), id: 'before', day: '2026-05-27', entries: [{ id: 'a', exercise: 'bench-press', sets: [{ kg: 40, reps: 6 }] }] };
    const text = part(reportText(dataWith({ sessions: [lastWeek(TODAY), before] }), ALL), 'Where each exercise stands');
    expect(lineWith(text, '| Bench press')).toBe('| Bench press | up | Was 40 kg × 6 | 40 kg × 8 on 2026-06-03 | the same | 45 kg when both sets reach 8 reps at 42.5 kg |');
    expect(lineWith(text, '| Planche hold')).toContain('| new | First time | 5 s tuck on 2026-06-03 | the same | Advanced tuck without a band when both sets reach 6 s without a band;');
  });

  it('names what has not been done for a while on one line', () => {
    const text = part(reportText(dataWith({ sessions: [oldDay] }), ALL), 'Where each exercise stands');
    expect(text).toContain('Not done for 4 weeks or more, with the best and the last day: Bench press 35 kg × 7 on 2025-03-03, last 2025-03-03.');
  });

  it('gives the best at each level, the sets per muscle and the plan beside them', () => {
    const text = reportText(dataWith(), { ...ALL, weeks: 4 });
    expect(part(text, 'Best at each skill level')).toContain('Planche:\n- Advanced tuck: Planche hold 6 s with the Green band (2026-06-03)\n- Tuck: Planche hold 5 s (2026-06-03)\nFront lever:\n- Full: Front lever raises 3 reps');
    const muscles = part(text, 'Hard sets per muscle and week');
    expect(lineWith(muscles, '| Muscle')).toBe('| Muscle | Planned this week | From 2026-06-08 | From 2026-06-01 | From 2026-05-25 | From 2026-05-18 | From 2026-05-11 |');
    // 14 sets of bench press at a half and 21 holds in the plan, 1 and 3 of them done last week.
    expect(lineWith(muscles, '| Front delts')).toBe('| Front delts | 7+21 | 0 | 1+3 | 0 | 0 | 0 |');
    expect(muscles).not.toContain('Calves');
  });

  it('gives body weight as averages, and only when asked', () => {
    const weights = [13, 12, 11, 6, 5, 4, 1].map((ago, index) => ({ day: addDays(TODAY, -ago), kg: 70 - index / 10 }));
    const text = part(reportText(dataWith({ weights }), ALL), 'Body weight');
    expect(text).toContain('Last weigh-in: 69.4 kg on 2026-06-09. This week against last week: -0.3 kg.');
    expect(text).toContain('7-day averages, one a week: 2026-06-09 69.5');
    expect(reportText(dataWith({ weights }), { ...ALL, bodyWeight: false })).not.toMatch(/69\.4|Body weight/);
    expect(part(reportText(dataWith({ weights: weights.slice(-1) }), ALL), 'Body weight')).toContain('Too few weigh-ins');
  });

  it('works for someone who has nothing yet', () => {
    const text = reportText(dataWith({ sessions: [], plan: null, exercises: new Map(), bands: [], machines: [] }), ALL);
    expect(text).toContain('None in this period.');
    expect(text).not.toMatch(/undefined|NaN|null/);
  });
});

describe('sets in words', () => {
  const pullUps = exercise('pull-ups');
  it('names what sets share once', () => {
    expect(allSetsText([{ kg: 0, reps: 5 }, { kg: 10, reps: 8 }, { kg: 10, reps: 6.5 }], pullUps, [])).toBe('no extra weight × 5; 10 kg × 8, 6.5');
    expect(allSetsText([{ stack: 7, reps: 9 }, { reps: 4 }], exercise('leg-press'), [])).toBe('pin 7 × 9; 4');
  });
  it('keeps both sides, and what was never measured', () => {
    const oneArm: Exercise = { id: 'x', name: 'One arm', measure: 'reps', eachSide: true };
    expect(allSetsText([{ reps: 8, other: 7 }, {}], oneArm, [])).toBe('8/7, ?');
    expect(allSetsText([{}], exercise('planche-hold'), [])).toBe('?');
  });
});
