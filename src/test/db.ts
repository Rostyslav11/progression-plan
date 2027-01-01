import { PGlite } from '@electric-sql/pglite';
import type { Db } from '@/server/db';
import { hash } from '@/server/tokens';
import { applyMigrations } from '../../scripts/lib/migrate.mjs';

/** A real Postgres inside the test, built by the same migrations as the live one. */
export async function testDb(): Promise<Db & { close(): Promise<void> }> {
  const pg = await PGlite.create();
  await applyMigrations({ exec: (sql) => pg.exec(sql), query: (sql, params) => pg.query(sql, params) });
  return {
    query: (sql, params) => pg.query(sql, params),
    transaction: (run) => pg.transaction((tx) => run({ query: (sql, params) => tx.query(sql, params) })),
    close: () => pg.close(),
  };
}

/** Somebody besides the owner. */
export async function addPerson(db: Db, id: string): Promise<void> {
  await db.query(`insert into people (id) values ($1)`, [id]);
}

/** Signs a person in without a phone in hand. Returns what the session cookie holds. */
export async function addSession(db: Db, person: string): Promise<string> {
  const token = `session-of-${person}`;
  await db.query(`insert into sessions (token_hash, person, expires_at) values ($1, $2, now() + interval '90 days')`, [hash(token), person]);
  return token;
}
