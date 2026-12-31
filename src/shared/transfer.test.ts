import { describe, expect, it } from 'vitest';
import { compare, isSame, readFile, toFile, type Item } from './transfer';

const weight = (day: string, kg: number): Item => ({ kind: 'bodyweight', id: day, data: { day, kg } });

describe('a file with everything', () => {
  it('comes back as it went out', () => {
    const items = [weight('2030-01-01', 70), { kind: 'settings', id: 'app', data: { goalKg: null } } as const];
    expect(readFile(toFile(items, '2030-01-02'))).toEqual({ items, refused: [] });
  });

  it('is refused when it is something else', () => {
    for (const text of ['', 'not json', 'null', '[]', '{"app":"other","version":1,"records":[]}', '{"app":"progression","version":2,"records":[]}']) {
      expect(readFile(text)).toBeNull();
    }
  });

  it('names every record that breaks the rules and keeps the rest', () => {
    const records = [weight('2030-01-01', 70), weight('2030-01-02', 7000), { kind: 'mood', id: 'a', data: {} }, { kind: 'settings', id: 'no spaces', data: {} }, 5];
    const file = readFile(JSON.stringify({ app: 'progression', version: 1, records }));
    expect(file?.items).toHaveLength(1);
    expect(file?.refused.map((item) => item.id)).toEqual(['2030-01-02', 'a', 'no spaces', 'undefined']);
  });
});

describe('what loading would change', () => {
  it('counts new, changed and equal records', () => {
    const known: Record<string, unknown> = { a: { day: 'a', kg: 1 }, b: { kg: 2, day: 'b' } };
    const items = [weight('a', 9), weight('b', 2), weight('c', 3)];
    const result = compare(items, (_, id) => known[id] ?? null);
    expect(result.added.map((item) => item.id)).toEqual(['c']);
    expect(result.changed.map((item) => item.id)).toEqual(['a']);
    expect(result.same).toBe(1);
  });

  it('looks at values, not at the order of fields', () => {
    expect(isSame({ a: 1, b: [1, { c: 2 }] }, { b: [1, { c: 2 }], a: 1 })).toBe(true);
    expect(isSame({ a: 1, b: undefined }, { a: 1 })).toBe(true);
    expect(isSame({ a: 1 }, { a: 2 })).toBe(false);
    expect(isSame({ a: 1 }, { b: 1 })).toBe(false);
    expect(isSame([1], { 0: 1 })).toBe(false);
    expect(isSame([1, 2], [1])).toBe(false);
    expect(isSame(null, {})).toBe(false);
  });
});
