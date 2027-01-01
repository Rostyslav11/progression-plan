import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { applyMigrations, MIGRATIONS_DIR, migrationTarget } from './migrate.mjs';

describe('applyMigrations', () => {
  let pg;
  beforeEach(async () => {
    pg = await PGlite.create();
  }, 30_000);
  afterEach(() => pg.close());

  const folder = async (files) => {
    const dir = await mkdtemp(path.join(tmpdir(), 'migrations-'));
    for (const [name, sql] of Object.entries(files)) await writeFile(path.join(dir, name), sql);
    return dir;
  };

  it('runs each file once, in order', async () => {
    const dir = await folder({ '0002_b.sql': 'insert into a values (1);', '0001_a.sql': 'create table a (n int);', 'notes.md': 'no' });
    expect(await applyMigrations(pg, dir)).toEqual(['0001_a.sql', '0002_b.sql']);
    expect(await applyMigrations(pg, dir)).toEqual([]);
    expect((await pg.query('select n from a')).rows).toEqual([{ n: 1 }]);
  });

  it('takes everything back when one file fails', async () => {
    const dir = await folder({ '0001_a.sql': 'create table a (n int);', '0002_b.sql': 'insert into nowhere values (1);' });
    await expect(applyMigrations(pg, dir)).rejects.toThrow('nowhere');
    expect((await pg.query(`select to_regclass('a') as a`)).rows).toEqual([{ a: null }]);
  });

  it('builds the real tables', async () => {
    await applyMigrations(pg, MIGRATIONS_DIR);
    const { rows } = await pg.query(`select table_name from information_schema.tables where table_schema = 'public' order by 1`);
    expect(rows.map((row) => row.table_name)).toEqual(['challenges', 'passkeys', 'records', 'reports', 'schema_migrations', 'sessions', 'setup_attempts']);
  });
});

describe('migrationTarget', () => {
  const url = 'postgres://db';
  it('keeps preview builds away from the database', () => {
    expect(migrationTarget({ VERCEL_ENV: 'preview', DATABASE_URL: url }, true)).toHaveProperty('skip');
    expect(migrationTarget({ VERCEL_ENV: 'production', DATABASE_URL: url }, true)).toEqual({ url });
  });

  it('lets the first deployment through before a database exists', () => {
    expect(migrationTarget({ VERCEL_ENV: 'production' }, true)).toHaveProperty('skip');
    expect(() => migrationTarget({}, false)).toThrow('DATABASE_URL');
  });

  it('prefers the direct connection', () => {
    expect(migrationTarget({ DATABASE_URL: url, DATABASE_URL_UNPOOLED: 'postgres://direct' }, false)).toEqual({ url: 'postgres://direct' });
  });
});
