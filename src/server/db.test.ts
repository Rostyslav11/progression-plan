import { describe, expect, it, vi } from 'vitest';
import { getDb, poolDb } from './db';

function fakePool(fail: (sql: string) => boolean = () => false) {
  const client = {
    query: vi.fn(async (sql: string) => {
      if (fail(sql)) throw new Error(`failed: ${sql}`);
      return { rows: [{ sql }] };
    }),
    release: vi.fn(),
  };
  const pool = { query: vi.fn(async () => ({ rows: [{ ok: 1 }] })), connect: vi.fn(async () => client) };
  return { client, db: poolDb(pool as never) };
}

describe('poolDb', () => {
  it('commits what worked and gives the connection back', async () => {
    const { client, db } = fakePool();
    expect(await db.query('select 1')).toEqual({ rows: [{ ok: 1 }] });
    expect(await db.transaction(async (tx) => (await tx.query('insert')).rows[0])).toEqual({ sql: 'insert' });
    expect(client.query.mock.calls.map(([sql]) => sql)).toEqual(['begin', 'insert', 'commit']);
    expect(client.release).toHaveBeenCalledExactlyOnceWith();
  });

  it('takes everything back when one step fails', async () => {
    const { client, db } = fakePool((sql) => sql === 'insert');
    await expect(db.transaction((tx) => tx.query('insert'))).rejects.toThrow('failed: insert');
    expect(client.query.mock.calls.map(([sql]) => sql)).toEqual(['begin', 'insert', 'rollback']);
    expect(client.release).toHaveBeenCalledExactlyOnceWith(false);
  });

  it('throws the connection away when even the rollback fails', async () => {
    const { client, db } = fakePool((sql) => sql !== 'begin');
    await expect(db.transaction((tx) => tx.query('insert'))).rejects.toThrow('failed: insert');
    expect(client.release).toHaveBeenCalledExactlyOnceWith(true);
  });
});

it('opens one pool per server, without connecting yet', () => {
  expect(getDb('postgres://localhost:1/none')).toBe(getDb('postgres://localhost:1/none'));
});
