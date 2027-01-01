import { LINK_MINUTES, type LinkAnswer, type LinkState, type NewLink } from '@/shared/report-link';
import type { Db } from './db';
import { hash, newToken } from './tokens';

/** Reports behind a link that anyone who has it can open, for a short time. */

type Row = { opens_left: number; seconds: number };

const DEAD = `opens_left < 1 or expires_at <= now()`;
const SECONDS = `extract(epoch from expires_at - now())::int as seconds`;

/** Nothing of a report stays once its link is dead. */
export async function dropDeadReports(db: Db): Promise<void> {
  await db.query(`delete from reports where ${DEAD}`);
}

/** A new link takes the place of the person's last one, so there is never more than one to think of. */
export async function createReport(db: Db, person: string, { text, opens }: NewLink): Promise<LinkAnswer> {
  const token = newToken();
  await db.transaction(async (tx) => {
    await tx.query(`delete from reports where person = $1`, [person]);
    await tx.query(
      `insert into reports (token_hash, person, body, opens_left, expires_at) values ($1, $2, $3, $4, now() + make_interval(mins => $5))`,
      [hash(token), person, text, opens, LINK_MINUTES],
    );
  });
  return { token, opensLeft: opens, secondsLeft: LINK_MINUTES * 60 };
}

export async function cancelReport(db: Db, person: string): Promise<void> {
  await db.query(`delete from reports where person = $1`, [person]);
}

export async function reportState(db: Db, person: string): Promise<LinkState | null> {
  const { rows } = await db.query<Row>(`select opens_left, ${SECONDS} from reports where person = $1 and not (${DEAD})`, [person]);
  return rows[0] ? { opensLeft: rows[0].opens_left, secondsLeft: rows[0].seconds } : null;
}

/** Counts down and reads in one step, so two opens at the same moment never share one. */
export async function openReport(db: Db, token: string): Promise<string | null> {
  const { rows } = await db.query<{ body: string }>(
    `update reports set opens_left = opens_left - 1 where token_hash = $1 and not (${DEAD}) returning body`,
    [hash(token)],
  );
  await dropDeadReports(db);
  return rows[0]?.body ?? null;
}

/** For a program that only asks whether the page is there. */
export async function hasReport(db: Db, token: string): Promise<boolean> {
  return (await db.query(`select 1 from reports where token_hash = $1 and not (${DEAD})`, [hash(token)])).rows.length > 0;
}
