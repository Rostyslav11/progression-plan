import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const MIGRATIONS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../migrations');

/**
 * Runs every migration that has not run yet, in name order, all in one transaction: it
 * either all lands or none of it does.
 *
 * @param {{ exec(sql: string): Promise<unknown>, query(sql: string, params?: unknown[]): Promise<{ rows: any[] }> }} client
 * @returns {Promise<string[]>} the names that ran
 */
export async function applyMigrations(client, dir = MIGRATIONS_DIR) {
  const names = (await readdir(dir)).filter((name) => name.endsWith('.sql')).sort();
  const ran = [];
  await client.exec('begin');
  try {
    // Two deployments at once must not both run the same file.
    await client.exec('select pg_advisory_xact_lock(727001)');
    await client.exec(
      'create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())',
    );
    const done = new Set((await client.query('select name from schema_migrations')).rows.map((row) => row.name));
    for (const name of names) {
      if (done.has(name)) continue;
      await client.exec(await readFile(path.join(dir, name), 'utf8'));
      await client.query('insert into schema_migrations (name) values ($1)', [name]);
      ran.push(name);
    }
    await client.exec('commit');
  } catch (error) {
    await client.exec('rollback');
    throw error;
  }
  return ran;
}

/**
 * Decides whether this build may touch the database. Preview builds never do, so a branch
 * cannot change the real tables before it is merged.
 *
 * @param {Record<string, string | undefined>} env
 * @returns {{ url: string } | { skip: string }}
 */
export function migrationTarget(env, onlyProduction) {
  if (onlyProduction && env.VERCEL_ENV !== 'production') return { skip: 'not a production build' };
  const url = env.DATABASE_URL_UNPOOLED || env.DATABASE_URL;
  if (url) return { url };
  if (onlyProduction) return { skip: 'DATABASE_URL is not set yet' };
  throw new Error('DATABASE_URL is not set');
}
