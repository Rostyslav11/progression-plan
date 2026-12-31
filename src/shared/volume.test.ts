import { describe, expect, it } from 'vitest';
import type { Exercise, Plan, Session } from './records';
import { muscleSets, plannedMuscleSets, setsOfWeek, weeklySets } from './volume';

const exercises = new Map<string, Exercise>(
  (
    [
      { id: 'press', name: 'Press', measure: 'weight', muscles: { chest: 1, triceps: 0.5 } },
      { id: 'fly', name: 'Fly', measure: 'weight', muscles: { chest: 1 } },
      { id: 'hold', name: 'Hold', measure: 'hold', skill: 'planche', muscles: { chest: 0.5 } },
      { id: 'handstand', name: 'Handstand', measure: 'hold', eachSide: true, skill: 'handstand', muscles: { 'side-delts': 1 } },
    ] satisfies Exercise[]
  ).map((item) => [item.id, item]),
);
const set = { kg: 40, reps: 8 };
const sessions: Session[] = [
  {
    id: '2030-01-07',
    day: '2030-01-07',
    title: 'Push',
    entries: [
      { id: 'press', exercise: 'press', sets: [{ ...set, warmup: true }, set, set, set] },
      { id: 'fly', exercise: 'fly', sets: [set] },
      { id: 'hold', exercise: 'hold', sets: [{ seconds: 5 }, { seconds: 5 }] },
      { id: 'handstand', exercise: 'handstand', sets: [{ seconds: 5, side: 'left' }, { seconds: 5, side: 'right' }] },
      { id: 'fly-2', exercise: 'fly', sets: [set], unsure: 'Copied?' },
      { id: 'fly-3', exercise: 'fly', sets: [set], skipped: true },
      { id: 'gone', exercise: 'gone', sets: [set] },
    ],
  },
  { id: '2030-01-14', day: '2030-01-14', title: 'Next week', entries: [{ id: 'press', exercise: 'press', sets: [set] }] },
];
const rowOf = (muscle: string, ...range: [string, string, number?]) => muscleSets(sessions, exercises, ...range).find((row) => row.muscle === muscle);

describe('muscleSets', () => {
  it('counts hard sets, half for a muscle that helps, with skills apart', () => {
    expect(rowOf('chest', '2030-01-07', '2030-01-13')).toEqual({
      muscle: 'chest',
      lifts: 4,
      skills: 1,
      parts: [
        { name: 'Press', sets: 3 },
        { name: 'Fly', sets: 1 },
        { name: 'Hold', sets: 1 },
      ],
    });
    expect(rowOf('triceps', '2030-01-07', '2030-01-13')).toMatchObject({ lifts: 1.5, skills: 0 });
    expect(rowOf('quads', '2030-01-07', '2030-01-13')).toMatchObject({ lifts: 0, skills: 0, parts: [] });
  });

  it('counts a left and a right hold as one set', () => {
    expect(rowOf('side-delts', '2030-01-07', '2030-01-13')).toMatchObject({ skills: 1 });
  });

  it('gives the average of some weeks', () => {
    expect(rowOf('triceps', '2030-01-07', '2030-01-20', 2)).toMatchObject({ lifts: 1 });
  });
});

const plan: Plan = {
  name: 'Made-up plan',
  start: '2030-01-07',
  weeks: 2,
  days: [
    { weekday: 1, title: 'Push', items: [{ exercise: 'press', sets: [2, 4], from: [5], to: [8] }, { exercise: 'gone', sets: [3], from: [5], to: [8] }] },
    { weekday: 4, title: 'Skills', items: [{ exercise: 'hold', sets: [3], from: [5], to: [5] }] },
  ],
};

describe('the plan next to what was done', () => {
  const planned = (week: number) => plannedMuscleSets(plan, exercises, week).find((row) => row.muscle === 'chest');

  it('gives the sets the plan asks of a muscle in that week', () => {
    expect(planned(1)).toMatchObject({ lifts: 2, skills: 1.5, parts: [{ name: 'Press', sets: 2 }, { name: 'Hold', sets: 1.5 }] });
    expect(planned(2)).toMatchObject({ lifts: 4 });
  });

  it('takes what a day asks for when that is not simply its week', () => {
    const goalOn = (_: unknown, weekday: number) => ({ sets: weekday === 1 ? 1 : 0, from: 5, to: 8 });
    expect(plannedMuscleSets(plan, exercises, 1, goalOn).find((row) => row.muscle === 'chest')).toMatchObject({ lifts: 1, skills: 0 });
    expect(setsOfWeek(sessions, plan, exercises, '2030-01-10', goalOn).planned).toBe(1);
  });

  it('counts every set of the week once', () => {
    expect(setsOfWeek(sessions, plan, exercises, '2030-01-10')).toEqual({ done: 7, planned: 5 });
    expect(setsOfWeek(sessions, null, exercises, '2030-01-10')).toEqual({ done: 7, planned: 0 });
  });
});

it('lists the weeks one after the other', () => {
  expect(weeklySets(sessions, exercises, '2030-01-16', 3).map(({ monday, sets }) => [monday, sets.chest, sets.triceps])).toEqual([
    ['2029-12-31', 0, 0],
    ['2030-01-07', 5, 1.5],
    ['2030-01-14', 1, 0.5],
  ]);
});
