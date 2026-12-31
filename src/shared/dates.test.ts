import { describe, expect, it } from 'vitest';
import { addDays, daysBetween, formatLong, formatShort, formatShortWithYear, formatWithYear, isDay, localDay } from './dates';

describe('days', () => {
  it('uses the calendar day where the phone is, not the one in London', () => {
    // Tests run in Auckland, 13 hours ahead: it is already 1 January there.
    expect(localDay(new Date('2026-12-31T12:00:00Z'))).toBe('2027-01-01');
  });

  it('crosses months, leap days and summer time without losing a day', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2026-03-30', -7)).toBe('2026-03-23');
    expect(daysBetween('2026-03-23', '2026-03-30')).toBe(7);
    expect(daysBetween('2026-03-30', '2026-03-23')).toBe(-7);
  });

  it('accepts only days that exist', () => {
    expect(isDay('2026-02-28')).toBe(true);
    for (const wrong of ['2026-02-30', '2026-13-01', '26-01-01', '2026-1-1', '', 'today']) expect(isDay(wrong)).toBe(false);
  });

  it('writes days the way a person says them', () => {
    expect(formatLong('2027-01-01')).toBe('Friday 1 January');
    expect(formatShort('2027-01-01')).toBe('1 Jan');
  });

  it('adds the year once a day is far away', () => {
    expect(formatWithYear('2026-12-25', '2027-01-01')).toBe('Friday 25 December');
    expect(formatWithYear('2025-12-25', '2027-01-01')).toBe('Thursday 25 December 2025');
    expect(formatShortWithYear('2026-12-25', '2027-01-01')).toBe('25 Dec');
    expect(formatShortWithYear('2025-12-25', '2027-01-01')).toBe('25 Dec 2025');
  });
});
