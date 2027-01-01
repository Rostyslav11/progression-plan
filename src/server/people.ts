import { OWNER } from '@/shared/people';
import type { Config } from './config';
import type { Db } from './db';
import { HttpError } from './http';
import { newToken } from './tokens';

export type Account = {
  /** Google's own number for the account. */
  googleId: string;
  email: string;
};

/** Gmail ignores dots, small or capital letters and anything after a plus sign. So does this. */
export function plainEmail(email: string): string {
  const lower = email.trim().toLowerCase();
  const [name = '', domain = ''] = lower.split('@');
  if (domain !== 'gmail.com' && domain !== 'googlemail.com') return lower;
  return `${name.replace(/\+.*$/, '').replaceAll('.', '')}@gmail.com`;
}

/**
 * Whose profile a Google account opens. The owner's address opens everything saved before
 * there were profiles. An account that is new here gets an empty profile, while there is room,
 * except on a phone that holds somebody's training: there only that person, `expected`, may
 * sign in.
 */
export async function personOf(db: Db, { ownerEmail, maxProfiles }: Config, account: Account, expected: string | null): Promise<string> {
  const { googleId } = account;
  const email = account.email.toLowerCase();
  const isOwner = plainEmail(email) === plainEmail(ownerEmail);
  return db.transaction(async (tx) => {
    // One at a time, so that two sign-ins at once cannot make two profiles for one account.
    await tx.query(`lock table people in share row exclusive mode`);
    // By Google's number and not by address: an address can pass on to somebody else.
    const found = await tx.query<{ id: string }>(`select id from people where google_id = $1 and id <> $2`, [googleId, OWNER]);
    const id = isOwner ? OWNER : (found.rows[0]?.id ?? null);
    if (expected !== null && id !== expected) {
      throw new HttpError(403, 'other_person', 'This phone holds the training of somebody else. Sign out first.');
    }
    const { rows } = await tx.query<{ count: number }>(`select count(*)::int as count from people`);
    if (id === null && rows[0]!.count >= maxProfiles) throw new HttpError(403, 'full', 'There is no room for another profile.');
    // An account opens one profile only. It moves when the owner's address in the settings changes.
    await tx.query(
      `update people set email = nullif(email, $2), google_id = nullif(google_id, $3) where id is distinct from $1 and (email = $2 or google_id = $3)`,
      [id, email, googleId],
    );
    const person = id ?? newToken();
    await tx.query(
      `insert into people (id, email, google_id) values ($1, $2, $3) on conflict (id) do update set email = excluded.email, google_id = excluded.google_id`,
      [person, email, googleId],
    );
    return person;
  });
}
