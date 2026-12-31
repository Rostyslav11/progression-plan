import { describe, expect, it } from 'vitest';
import { bodyKgOn, buildHistory, isBestAtWeight, lastLike, recordLike, scoreOf } from './history';
import type { Entry, Exercise, LoggedSet, Session } from './records';

const press: Exercise = { id: 'press', name: 'Press', measure: 'weight' };
const pullUp: Exercise = { id: 'pull-up', name: 'Pull-up', measure: 'weight', bodyweight: true };
const hold: Exercise = { id: 'hold', name: 'Hold', measure: 'hold', levels: true, skill: 'planche' };
const raises: Exercise = { id: 'raises', name: 'Raises', measure: 'reps', bent: true };

const entry = (exercise: string, sets: LoggedSet[], more: Partial<Entry> = {}): Entry => ({ id: `${exercise}-1`, exercise, sets, ...more });
const session = (day: string, entries: Entry[], more: Partial<Session> = {}): Session => ({ id: day, day, title: 'Test', entries, ...more });
const pastOf = (exercise: Exercise, sessions: Session[]) => buildHistory(sessions).get(exercise.id) ?? [];

describe('buildHistory', () => {
  it('lists the days of an exercise, newest first', () => {
    const past = pastOf(press, [
      session('2030-01-01', [entry('press', [{ kg: 40, reps: 5 }])]),
      session('2030-01-08', [entry('press', [{ kg: 42.5, reps: 5 }])]),
    ]);
    expect(past.map((item) => item.session.day)).toEqual(['2030-01-08', '2030-01-01']);
  });

  it('leaves out warm-ups, skipped lines and lines that are not certain', () => {
    const past = pastOf(press, [
      session('2030-01-01', [entry('press', [{ kg: 20, reps: 10, warmup: true }])]),
      session('2030-01-02', [entry('press', [{ kg: 40, reps: 5 }], { skipped: true })]),
      session('2030-01-03', [entry('press', [{ kg: 90, reps: 5 }], { unsure: 'Two weights are written' })]),
      session('2030-01-04', [entry('press', [{ kg: 20, reps: 10, warmup: true }, { kg: 40, reps: 6 }])]),
    ]);
    expect(past.map((item) => item.sets)).toEqual([[{ kg: 40, reps: 6 }]]);
  });
});

describe('scoreOf', () => {
  it('puts sets with different weights on one line', () => {
    expect(scoreOf({ kg: 60, reps: 10 }, press, 70)).toBeCloseTo(80);
    expect(scoreOf({ kg: 70, reps: 3 }, press, 70)).toBeCloseTo(77);
  });

  it('adds the body for pull-ups and dips', () => {
    expect(scoreOf({ kg: 10, reps: 6 }, pullUp, 70)).toBeCloseTo(96);
    expect(scoreOf({ reps: 6 }, pullUp, 70)).toBeCloseTo(84);
  });

  it('counts nothing for a set without a full rep', () => {
    expect(scoreOf({ kg: 100, reps: 0 }, press, 70)).toBe(0);
  });

  it('lets bent-knee reps decide only between equal straight ones', () => {
    expect(scoreOf({ reps: 4, bent: 2 }, raises, 70)).toBeGreaterThan(scoreOf({ reps: 4 }, raises, 70));
    expect(scoreOf({ reps: 4.1 }, raises, 70)).toBeGreaterThan(scoreOf({ reps: 4, bent: 9 }, raises, 70));
  });
});

describe('comparing like with like', () => {
  it('keeps levels and bands apart', () => {
    const past = pastOf(hold, [
      session('2030-01-01', [entry('hold', [{ seconds: 12, level: 'tuck' }, { seconds: 5, level: 'advanced-tuck' }])]),
      session('2030-01-02', [entry('hold', [{ seconds: 9, level: 'advanced-tuck', band: 'thin' }])]),
    ]);
    expect(recordLike(past, hold, { level: 'advanced-tuck' }, [])?.set.seconds).toBe(5);
    expect(recordLike(past, hold, { level: 'advanced-tuck', band: 'thin' }, [])?.set.seconds).toBe(9);
    expect(recordLike(past, hold, { level: 'full' }, [])).toBeNull();
  });

  it('keeps machines apart, but trusts a day that names none', () => {
    const past = pastOf(press, [
      session('2030-01-01', [entry('press', [{ kg: 50, reps: 5 }])]),
      session('2030-01-02', [entry('press', [{ kg: 80, reps: 5 }], { machine: 'other' })]),
    ]);
    expect(recordLike(past, press, { machine: 'mine' }, [])?.set.kg).toBe(50);
    expect(recordLike(past, press, {}, [])?.set.kg).toBe(80);
  });

  it('keeps gyms apart where weights depend on the gym', () => {
    const past = pastOf(press, [
      session('2030-01-01', [entry('press', [{ kg: 80, reps: 5 }])], { gym: 'old' }),
      session('2030-01-02', [entry('press', [{ kg: 50, reps: 5 }])], { gym: 'new' }),
    ]);
    expect(recordLike(past, { ...press, sameGymOnly: true }, { gym: 'new' }, [])?.set.kg).toBe(50);
    expect(recordLike(past, press, { gym: 'new' }, [])?.set.kg).toBe(80);
  });

  it('never compares pin numbers with kilograms', () => {
    const past = pastOf(press, [session('2030-01-01', [entry('press', [{ stack: 9, reps: 8 }])])]);
    expect(lastLike(past, press, {})).toBeNull();
  });

  it('keeps the first of two equal records', () => {
    const past = pastOf(press, [
      session('2030-01-01', [entry('press', [{ kg: 50, reps: 5 }])]),
      session('2030-01-02', [entry('press', [{ kg: 50, reps: 5 }])]),
    ]);
    expect(recordLike(past, press, {}, [])?.day).toBe('2030-01-01');
  });

  it('uses the body weight of each day', () => {
    const weights = [
      { day: '2030-01-01', kg: 80 },
      { day: '2030-02-01', kg: 70 },
    ];
    const past = pastOf(pullUp, [
      session('2030-01-01', [entry('pull-up', [{ kg: 10, reps: 5 }])]),
      session('2030-02-01', [entry('pull-up', [{ kg: 12.5, reps: 5 }])]),
    ]);
    expect(recordLike(past, pullUp, {}, weights)?.day).toBe('2030-01-01');
  });

  it('finds the last day with sets like these', () => {
    const past = pastOf(hold, [
      session('2030-01-01', [entry('hold', [{ seconds: 6, level: 'tuck' }])]),
      session('2030-01-05', [entry('hold', [{ seconds: 4, level: 'straddle' }])]),
    ]);
    expect(lastLike(past, hold, { level: 'tuck' })?.session.day).toBe('2030-01-01');
  });
});

describe('isBestAtWeight', () => {
  const past = pastOf(press, [session('2030-01-01', [entry('press', [{ kg: 50, reps: 8 }, { kg: 60, reps: 3 }])])]);
  it('sees a first at a new weight, and one more rep at an old one', () => {
    expect(isBestAtWeight(past, press, {}, { kg: 62.5, reps: 1 })).toBe(true);
    expect(isBestAtWeight(past, press, {}, { kg: 60, reps: 4 })).toBe(true);
  });
  it('does not count what was already done', () => {
    expect(isBestAtWeight(past, press, {}, { kg: 50, reps: 8 })).toBe(false);
    expect(isBestAtWeight(past, press, {}, { kg: 55, reps: 3 })).toBe(false);
  });
});

describe('bodyKgOn', () => {
  const weights = [
    { day: '2030-01-10', kg: 71 },
    { day: '2030-01-20', kg: 70 },
  ];
  it('takes the latest one up to that day, or else the first one after it', () => {
    expect(bodyKgOn('2030-01-15', weights)).toBe(71);
    expect(bodyKgOn('2030-02-15', weights)).toBe(70);
    expect(bodyKgOn('2029-12-01', weights)).toBe(71);
    expect(bodyKgOn('2029-12-01', [...weights].reverse())).toBe(71);
  });
});
