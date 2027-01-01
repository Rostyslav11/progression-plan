import {
  isRecordKind,
  RECORD_SCHEMAS,
  type Change,
  type Rejected,
  type SyncRequest,
  type SyncResponse,
} from '@/shared/records';
import type { Db } from './db';

export const PAGE = 1000;

/** How far ahead of us a phone's clock may run before its edits are brought back to now. */
const CLOCK_SLACK_MS = 5 * 60_000;

type RecordRow = { kind: string; id: string; data: unknown; updated_at: string | number; deleted: boolean; seq: string | number };

/** Splits what a phone sent into what can be stored and what cannot, so one bad entry never blocks the rest. */
export function sortChanges(changes: Change[], now: number): { accepted: Change[]; rejected: Rejected[] } {
  const accepted: Change[] = [];
  const rejected: Rejected[] = [];
  for (const change of changes) {
    const { kind, id } = change;
    const reject = (reason: string) => rejected.push({ kind, id, updatedAt: change.updatedAt, reason });
    if (!isRecordKind(kind)) {
      reject('Unknown kind of record');
      continue;
    }
    // A clock set to next year would otherwise win over every later edit.
    const updatedAt = Math.min(change.updatedAt, now + CLOCK_SLACK_MS);
    if (change.deleted) {
      accepted.push({ kind, id, data: null, updatedAt, deleted: true });
      continue;
    }
    const parsed = RECORD_SCHEMAS[kind].safeParse(change.data);
    if (parsed.success) accepted.push({ kind, id, data: parsed.data, updatedAt, deleted: false });
    else reject(parsed.error.issues[0]?.message ?? 'Not valid');
  }
  return { accepted, rejected };
}

/**
 * Stores what a person's phone sends and answers with everything of theirs it has not seen. Sending the
 * same request twice changes nothing the second time, so a phone that lost the answer
 * can simply ask again.
 */
export async function sync(db: Db, person: string, request: Omit<SyncRequest, 'person'>, now = Date.now()): Promise<SyncResponse> {
  const { accepted, rejected } = sortChanges(request.changes, now);
  const rows = await db.transaction(async (tx) => {
    if (accepted.length > 0) {
      // One writer at a time. Numbers then become visible in order, and a phone reading
      // "everything after 40" can never miss a 39 that was still being written.
      await tx.query(`select pg_advisory_xact_lock(727002)`);
      for (const change of accepted) {
        await tx.query(
          `insert into records (person, kind, id, data, updated_at, deleted, seq)
           values ($1, $2, $3, $4::jsonb, $5, $6, nextval('records_seq'))
           on conflict (person, kind, id) do update
             set data = excluded.data, updated_at = excluded.updated_at, deleted = excluded.deleted, seq = excluded.seq
             where records.updated_at < excluded.updated_at`,
          [person, change.kind, change.id, change.deleted ? null : JSON.stringify(change.data), change.updatedAt, change.deleted],
        );
      }
    }
    const found = await tx.query<RecordRow>(
      `select kind, id, data, updated_at, deleted, seq from records where person = $1 and seq > $2 order by seq limit $3`,
      [person, request.cursor, PAGE + 1],
    );
    return found.rows;
  });
  const page = rows.slice(0, PAGE);
  return {
    cursor: Number(page.at(-1)?.seq ?? request.cursor),
    changes: page.map((row) => ({
      kind: row.kind,
      id: row.id,
      data: row.data,
      updatedAt: Number(row.updated_at),
      deleted: row.deleted,
    })),
    more: rows.length > PAGE,
    rejected,
  };
}
