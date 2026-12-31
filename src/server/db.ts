import { attachDatabasePool } from '@vercel/functions';
import { Pool } from 'pg';

type Row = Record<string, unknown>;

export type Queryable = {
  query<T extends Row = Row>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
};

/** The little the app needs from Postgres. Tests pass an in-process one. */
export type Db = Queryable & {
  transaction<T>(run: (tx: Queryable) => Promise<T>): Promise<T>;
};

export function poolDb(pool: Pick<Pool, 'query' | 'connect'>): Db {
  return {
    query: (sql, params) => pool.query(sql, params),
    async transaction(run) {
      const client = await pool.connect();
      try {
        await client.query('begin');
        const result = await run({ query: (sql, params) => client.query(sql, params) });
        await client.query('commit');
        client.release();
        return result;
      } catch (error) {
        // A connection whose rollback failed is in an unknown state: drop it.
        const broken = await client.query('rollback').then(() => false, () => true);
        client.release(broken);
        throw error;
      }
    },
  };
}

let shared: Db | undefined;

/** One pool per server instance, closed by Vercel when the instance is paused. */
export function getDb(url: string): Db {
  if (!shared) {
    const pool = new Pool({ connectionString: url, max: 5, idleTimeoutMillis: 5_000 });
    // Without a listener, a dropped idle connection would crash the server.
    pool.on('error', (error) => console.error('Idle database connection failed', error.message));
    attachDatabasePool(pool);
    shared = poolDb(pool);
  }
  return shared;
}
