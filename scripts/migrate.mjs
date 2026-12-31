// Brings the database up to date. Usage: node scripts/migrate.mjs [--only-production]
import pg from 'pg';
import { applyMigrations, migrationTarget } from './lib/migrate.mjs';

const target = migrationTarget(process.env, process.argv.includes('--only-production'));
if ('skip' in target) {
  console.log(`Migrations skipped: ${target.skip}.`);
} else {
  const client = new pg.Client({ connectionString: target.url });
  await client.connect();
  try {
    const ran = await applyMigrations({ exec: (sql) => client.query(sql), query: (sql, params) => client.query(sql, params) });
    console.log(ran.length ? `Migrations run: ${ran.join(', ')}` : 'The database is up to date.');
  } finally {
    await client.end();
  }
}
