import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Change } from '@/shared/records';
import { addPerson, testDb } from '@/test/db';
import { OWNER } from '@/shared/people';
import { PAGE, sync } from './sync';

const NOW = 1_900_000_000_000;
let db: Awaited<ReturnType<typeof testDb>>;

beforeAll(async () => {
  db = await testDb();
  await addPerson(db, 'sam');
}, 30_000);
afterAll(() => db.close());
beforeEach(async () => {
  await db.query('truncate records');
  await db.query('alter sequence records_seq restart');
});

const weight = (day: string, kg: number, updatedAt = NOW): Change => ({
  kind: 'bodyweight',
  id: day,
  data: { day, kg },
  updatedAt,
  deleted: false,
});
const push = (changes: Change[], cursor = 0, person = OWNER) => sync(db, person, { cursor, changes }, NOW);

describe('sync', () => {
  it('stores what one device sends and gives it to another', async () => {
    const first = weight('2030-01-01', 70);
    expect(await push([first])).toEqual({ cursor: 1, changes: [first], more: false, rejected: [] });
    expect((await push([])).changes).toEqual([first]);
    expect(await push([], 1)).toEqual({ cursor: 1, changes: [], more: false, rejected: [] });
  });

  it('changes nothing when the same request comes twice', async () => {
    const before = await push([weight('2030-01-01', 70)]);
    expect(await push([weight('2030-01-01', 70)])).toEqual(before);
  });

  it('keeps the later edit, whichever arrives first', async () => {
    await push([weight('2030-01-01', 71, NOW)]);
    const answer = await push([weight('2030-01-01', 70, NOW - 1000)]);
    expect(answer.changes).toEqual([weight('2030-01-01', 71, NOW)]);
    expect((await push([weight('2030-01-01', 72, NOW + 1)], 1)).changes).toEqual([weight('2030-01-01', 72, NOW + 1)]);
  });

  it('keeps two people apart, also when they save the same thing', async () => {
    await push([weight('2030-01-01', 70)]);
    const sams = await push([weight('2030-01-01', 60)], 0, 'sam');
    expect(sams).toEqual({ cursor: 2, changes: [weight('2030-01-01', 60)], more: false, rejected: [] });
    expect((await push([])).changes).toEqual([weight('2030-01-01', 70)]);
  });

  it('passes deletions on, without the old value', async () => {
    await push([weight('2030-01-01', 70)]);
    const gone = { ...weight('2030-01-01', 70, NOW + 1), deleted: true };
    expect((await push([gone], 1)).changes).toEqual([{ ...gone, data: null }]);
  });

  it('stores the good entries and names the bad ones', async () => {
    const answer = await push([
      weight('2030-01-01', 9000),
      { ...weight('2030-01-02', 70), kind: 'unheard-of' },
      weight('2030-01-03', 70),
    ]);
    expect(answer.changes.map((change) => change.id)).toEqual(['2030-01-03']);
    expect(answer.rejected.map(({ kind, id }) => `${kind} ${id}`)).toEqual(['bodyweight 2030-01-01', 'unheard-of 2030-01-02']);
  });

  it('drops fields it does not know instead of storing them', async () => {
    const extra = { ...weight('2030-01-01', 70), data: { day: '2030-01-01', kg: 70, note: 'x' } };
    expect((await push([extra])).changes[0]?.data).toEqual({ day: '2030-01-01', kg: 70 });
  });

  it('brings a clock that runs far ahead back to now', async () => {
    const answer = await push([weight('2030-01-01', 70, NOW + 86_400_000)]);
    expect(answer.changes[0]?.updatedAt).toBe(NOW + 5 * 60_000);
  });

  it('hands over a long history in pages, each entry once', async () => {
    await db.query(
      `insert into records (kind, id, data, updated_at, seq)
       select 'bodyweight', 'e' || n, '{}'::jsonb, 1, nextval('records_seq') from generate_series(1, $1) n`,
      [PAGE + 5],
    );
    const first = await push([]);
    expect(first).toMatchObject({ more: true, cursor: PAGE });
    const second = await push([], first.cursor);
    expect(second.more).toBe(false);
    expect(new Set([...first.changes, ...second.changes].map((change) => change.id)).size).toBe(PAGE + 5);
  });

  it('stores nothing at all when the database fails halfway', async () => {
    const broken: typeof db = {
      ...db,
      transaction: (run) =>
        db.transaction((tx) =>
          run({
            query: (sql, params) => {
              if (params?.includes('2030-01-02')) throw new Error('gone');
              return tx.query(sql, params);
            },
          }),
        ),
    };
    await expect(sync(broken, OWNER, { cursor: 0, changes: [weight('2030-01-01', 70), weight('2030-01-02', 70)] }, NOW)).rejects.toThrow('gone');
    expect((await push([])).changes).toEqual([]);
  });
});
