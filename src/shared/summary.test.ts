import { describe, expect, it } from 'vitest';
import { buildHistory } from './history';
import type { Entry, Exercise, LoggedSet, Session } from './records';
import { nextSteps, summarize } from './summary';

const press: Exercise = { id: 'press', name: 'Press', measure: 'weight' };
const hold: Exercise = { id: 'hold', name: 'Hold', measure: 'hold', levels: true };
const exercises = new Map([press, hold].map((item) => [item.id, item]));

const session = (day: string, exercise: Exercise, sets: LoggedSet[], more: Partial<Entry> = {}): Session => ({
  id: day,
  day,
  title: 'Test',
  entries: [{ id: 'e', exercise: exercise.id, goal: { sets: 2, from: 5, to: 8 }, sets, ...more }],
});

const judge = (today: Session, ...earlier: Session[]) =>
  summarize(today, exercises, buildHistory([today, ...earlier]), [])
    .map(({ verdict, note }) => `${verdict}: ${note}`)
    .join();

describe('after the workout', () => {
  const january = session('2030-01-01', press, [{ kg: 50, reps: 8 }]);

  it('sees a new record and names the old one', () => {
    expect(judge(session('2030-01-08', press, [{ kg: 50, reps: 9 }]), january)).toBe('record: New record, was 50 kg × 8');
  });

  it('does not count today as its own past', () => {
    expect(judge(january)).toBe('first: First time');
  });

  it('sees progress at a heavier weight that is not a record yet', () => {
    expect(judge(session('2030-01-08', press, [{ kg: 52.5, reps: 5 }]), january)).toBe('up: Most reps yet at 52.5 kg');
  });

  it('compares with the last time when it is no record', () => {
    const weak = session('2030-01-05', press, [{ kg: 50, reps: 5 }]);
    expect(judge(session('2030-01-08', press, [{ kg: 50, reps: 6 }]), weak, january)).toBe('up: Last time 50 kg × 5');
    expect(judge(session('2030-01-08', press, [{ kg: 50, reps: 4 }]), weak, january)).toBe('down: Last time 50 kg × 5');
    expect(judge(session('2030-01-08', press, [{ kg: 50, reps: 8 }]), january)).toBe('same: Same as last time, record 50 kg × 8');
  });

  it('keeps levels apart', () => {
    const tuck = session('2030-01-01', hold, [{ level: 'tuck', seconds: 20 }]);
    expect(judge(session('2030-01-08', hold, [{ level: 'full', seconds: 2 }]), tuck)).toBe('first: First time');
  });

  it('leaves out what was skipped, unclear or only warmed up', () => {
    expect(judge(session('2030-01-08', press, [{ kg: 50, reps: 9 }], { skipped: true }))).toBe('');
    expect(judge(session('2030-01-08', press, [{ kg: 50, reps: 9 }], { unsure: 'Copied?' }))).toBe('');
    expect(judge(session('2030-01-08', press, [{ kg: 20, reps: 9, warmup: true }]))).toBe('');
  });
});

describe('a light day', () => {
  const january = session('2030-01-01', press, [{ kg: 50, reps: 8 }]);

  it('is never called worse, but a record still counts', () => {
    expect(judge(session('2030-01-08', press, [{ kg: 50, reps: 5 }], { light: true }), january)).toBe('same: Light day, last time 50 kg × 8');
    expect(judge(session('2030-01-08', press, [{ kg: 50, reps: 9 }], { light: true }), january)).toBe('record: New record, was 50 kg × 8');
  });

  it('adds no weight', () => {
    const today = session('2030-01-08', press, [{ kg: 50, reps: 8 }, { kg: 50, reps: 8 }], { light: true });
    expect(nextSteps(summarize(today, exercises, buildHistory([today]), []))).toEqual([]);
  });
});

describe('next time', () => {
  const steps = (sets: LoggedSet[], more: Partial<Entry> = {}) => {
    const today = session('2030-01-08', press, sets, more);
    return nextSteps(summarize(today, exercises, buildHistory([today]), []));
  };
  it('adds weight only when every planned set reached the top', () => {
    expect(steps([{ kg: 50, reps: 8 }, { kg: 50, reps: 8 }])).toEqual(['Press goes up to 52.5 kg']);
    expect(steps([{ kg: 50, reps: 8 }, { kg: 50, reps: 7.5 }])).toEqual([]);
    expect(steps([{ kg: 50, reps: 8 }])).toEqual([]);
  });
});
