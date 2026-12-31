import { describe, expect, it } from 'vitest';
import { parseKg, sevenDayAverage, stepKg, weeklyChange, weightAdvice } from './bodyweight';
import { addDays } from './dates';

const from = (start: string, weights: (number | null)[]) =>
  weights.flatMap((kg, index) => (kg === null ? [] : [{ day: addDays(start, index), kg }]));

describe('sevenDayAverage', () => {
  it('waits for three entries, then averages only the last seven days', () => {
    const entries = from('2030-01-01', [70, 71, 72, 73, 74, 75, 76, 90]);
    const average = sevenDayAverage(entries);
    expect(average[0]).toEqual({ day: '2030-01-03', kg: 71 });
    expect(average.find((point) => point.day === '2030-01-07')?.kg).toBe(73);
    // The first day has dropped out: (71+72+73+74+75+76+90) / 7
    expect(average.at(-1)).toEqual({ day: '2030-01-08', kg: 75.86 });
  });

  it('does not need entries in order, and leaves gaps where a week is too thin', () => {
    const entries = [...from('2030-01-01', [70, 70, 70]), { day: '2030-02-01', kg: 60 }].reverse();
    expect(sevenDayAverage(entries)).toEqual([{ day: '2030-01-03', kg: 70 }]);
    expect(entries[0]?.day).toBe('2030-02-01');
  });
});

describe('weeklyChange', () => {
  it('compares this week with last week', () => {
    const entries = from('2030-01-01', [70, 70, 70, 70, 70, 70, 70, 69.5, 69.5, 69.5, 69.5, 69.5, 69.5, 69.5]);
    expect(weeklyChange(entries, '2030-01-14')).toBe(-0.5);
  });

  it('says nothing when either week has under three entries', () => {
    expect(weeklyChange(from('2030-01-01', [70, 70, null, null, null, null, null, 69, 69, 69]), '2030-01-10')).toBeNull();
    expect(weeklyChange([], '2030-01-10')).toBeNull();
  });

  it('ignores entries after the day asked about', () => {
    const entries = [...from('2030-01-01', Array(14).fill(70)), { day: '2030-01-20', kg: 40 }];
    expect(weeklyChange(entries, '2030-01-14')).toBe(0);
  });
});

describe('weightAdvice', () => {
  it('warns only when weight drops faster than is safe', () => {
    expect(weightAdvice(-0.7)).toMatchObject({ tone: 'warn', text: expect.stringContaining('Down 0.7 kg') });
    expect(weightAdvice(-0.6)).toMatchObject({ tone: 'plain', text: expect.stringContaining('Down 0.6 kg') });
    expect(weightAdvice(0).text).toContain('No change');
    expect(weightAdvice(0.3).text).toContain('Up 0.3 kg');
    expect(weightAdvice(null).text).toContain('Log three days');
  });
});

describe('parseKg', () => {
  it('reads a comma as a point and rounds to 100 grams', () => {
    expect(parseKg('71,2')).toBe(71.2);
    expect(parseKg(' 71.25 ')).toBe(71.3);
    expect(parseKg('71.')).toBe(71);
    expect(parseKg('104')).toBe(104);
  });

  it('refuses anything that is not a body weight', () => {
    for (const wrong of ['', 'abc', '7', '29.9', '251', '71.2.3', '-71', '7e1', '1000']) expect(parseKg(wrong)).toBeNull();
  });
});

describe('stepKg', () => {
  it('moves by exactly the step and stops at the limits', () => {
    expect(stepKg(70.2, 0.1)).toBe(70.3);
    expect(stepKg(70.3, -0.1)).toBe(70.2);
    expect(stepKg(30, -0.1)).toBe(30);
    expect(stepKg(250, 0.1)).toBe(250);
  });
});
