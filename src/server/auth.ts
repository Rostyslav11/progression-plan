import { timingSafeEqual } from 'node:crypto';
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type RegistrationResponseJSON,
} from '@simplewebauthn/server';
import { APP_NAME } from '@/shared/app';
import type { Config } from './config';
import type { Db } from './db';
import { cookie, HttpError, readCookie } from './http';
import { OWNER } from './people';
import { hash, newToken } from './tokens';

export type Context = { db: Db; config: Config };

const SESSION_DAYS = 90;
const CHALLENGE_MINUTES = 5;
const SETUP_TRIES = 5;
const SETUP_WINDOW_MINUTES = 15;

const isSecure = (origin: string) => origin.startsWith('https://');
const rpId = (origin: string) => new URL(origin).hostname;

/** The __Host- prefix makes the browser refuse the cookie unless it is secure and ours alone. */
const cookieName = (base: string, secure: boolean) => (secure ? `__Host-${base}` : base);

const readToken = (request: Request, base: string) =>
  readCookie(request, cookieName(base, true)) ?? readCookie(request, cookieName(base, false));

const setCookie = (base: string, token: string, seconds: number, secure: boolean) =>
  cookie(cookieName(base, secure), token, { maxAge: seconds, secure });

// ---------------------------------------------------------------- sessions

export type Session = { person: string; cookies: string[] };

const sessionCookie = (token: string, secure: boolean) => setCookie('session', token, SESSION_DAYS * 86_400, secure);

async function startSession({ db }: Context, origin: string, person: string): Promise<string> {
  const token = newToken();
  await db.query(`delete from sessions where expires_at < now()`);
  await db.query(`insert into sessions (token_hash, person, expires_at) values ($1, $2, now() + make_interval(days => $3))`, [
    hash(token),
    person,
    SESSION_DAYS,
  ]);
  return sessionCookie(token, isSecure(origin));
}

/**
 * Null when nobody is signed in. A device in use stays signed in: once a day its 90 days
 * start again, and the answer has to carry the renewed cookie.
 */
export async function readSession({ db, config }: Context, request: Request): Promise<Session | null> {
  const token = readToken(request, 'session');
  if (!token) return null;
  const { rows } = await db.query<{ person: string; stale: boolean }>(
    `select person, last_seen_at < now() - interval '1 day' as stale from sessions where token_hash = $1 and expires_at > now()`,
    [hash(token)],
  );
  const session = rows[0];
  if (!session) return null;
  const { person } = session;
  if (!session.stale) return { person, cookies: [] };
  await db.query(
    `update sessions set last_seen_at = now(), expires_at = now() + make_interval(days => $2) where token_hash = $1`,
    [hash(token), SESSION_DAYS],
  );
  return { person, cookies: [sessionCookie(token, isSecure(config.origins[0] ?? ''))] };
}

export async function requireSession(context: Context, request: Request): Promise<Session> {
  const session = await readSession(context, request);
  if (!session) throw new HttpError(401, 'signed_out', 'Sign in first.');
  return session;
}

export async function endSession({ db }: Context, request: Request, origin: string): Promise<string[]> {
  const token = readToken(request, 'session');
  if (token) await db.query(`delete from sessions where token_hash = $1`, [hash(token)]);
  return [setCookie('session', '', 0, isSecure(origin))];
}

// -------------------------------------------------------------- challenges

type Purpose = 'register' | 'login';

async function saveChallenge({ db }: Context, purpose: Purpose, challenge: string, origin: string): Promise<string> {
  const token = newToken();
  await db.query(`delete from challenges where expires_at < now()`);
  await db.query(
    `insert into challenges (token_hash, challenge, purpose, expires_at) values ($1, $2, $3, now() + make_interval(mins => $4))`,
    [hash(token), challenge, purpose, CHALLENGE_MINUTES],
  );
  return setCookie('challenge', token, CHALLENGE_MINUTES * 60, isSecure(origin));
}

/** Deletes as it reads, so one answer can never be used twice. */
async function takeChallenge({ db }: Context, purpose: Purpose, request: Request): Promise<string> {
  const token = readToken(request, 'challenge');
  const { rows } = await db.query<{ challenge: string }>(
    `delete from challenges where token_hash = $1 and purpose = $2 and expires_at > now() returning challenge`,
    [hash(token ?? ''), purpose],
  );
  if (!rows[0]) throw new HttpError(400, 'expired', 'That took too long. Try again.');
  return rows[0].challenge;
}

// -------------------------------------------------------------- setup code

/**
 * The code is what lets a new device in, so it is guarded like a password. The try is
 * written down before the code is compared: many tries at once still count one by one.
 */
async function checkSetupCode({ db, config }: Context, given: string): Promise<void> {
  if (!config.setupCode) throw new HttpError(503, 'not_ready', 'The setup code is not set on the server yet.');
  await db.query(`delete from setup_attempts where at < now() - make_interval(mins => $1)`, [SETUP_WINDOW_MINUTES]);
  const attempt = await db.query<{ id: string }>(`insert into setup_attempts default values returning id`);
  const { rows } = await db.query<{ tries: number }>(`select count(*)::int as tries from setup_attempts`);
  if ((rows[0]?.tries ?? 0) > SETUP_TRIES) {
    // A refused try does not count, or an impatient owner would keep the lock alive.
    await db.query(`delete from setup_attempts where id = $1`, [attempt.rows[0]?.id]);
    throw new HttpError(429, 'too_many_tries', `Too many tries. Wait ${SETUP_WINDOW_MINUTES} minutes.`);
  }
  // Hashing first gives both sides the same length, which timingSafeEqual needs.
  const same = timingSafeEqual(Buffer.from(hash(given.trim())), Buffer.from(hash(config.setupCode)));
  if (!same) throw new HttpError(403, 'wrong_code', 'That is not the setup code.');
  await db.query(`delete from setup_attempts`);
}

// ---------------------------------------------------------------- passkeys

type PasskeyRow = { id: string; person: string; public_key: string; counter: string | number; transports: string[] };

export async function hasPasskey({ db }: Context): Promise<boolean> {
  return (await db.query(`select 1 from passkeys limit 1`)).rows.length > 0;
}

/** Starts adding a passkey. Needs the setup code, which is the owner's, unless this device is already signed in. */
export async function beginRegistration(context: Context, request: Request, origin: string, setupCode: string | null) {
  const session = await readSession(context, request);
  if (!session) await checkSetupCode(context, setupCode ?? '');
  const person = session?.person ?? OWNER;
  const { rows } = await context.db.query<PasskeyRow>(`select id, transports from passkeys where person = $1`, [person]);
  const options = await generateRegistrationOptions({
    rpName: APP_NAME,
    rpID: rpId(origin),
    userName: APP_NAME,
    userID: new TextEncoder().encode(person),
    attestationType: 'none',
    excludeCredentials: rows.map((row) => ({ id: row.id, transports: row.transports })),
    authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
  });
  return { options, cookies: [await saveChallenge(context, 'register', options.challenge, origin)] };
}

export async function finishRegistration(
  context: Context,
  request: Request,
  origin: string,
  response: RegistrationResponseJSON,
): Promise<string[]> {
  const expectedChallenge = await takeChallenge(context, 'register', request);
  const result = await verifyRegistrationResponse({
    response,
    expectedChallenge,
    expectedOrigin: origin,
    expectedRPID: rpId(origin),
    requireUserVerification: true,
  }).catch(() => null);
  if (!result?.verified || !result.registrationInfo) {
    throw new HttpError(400, 'not_verified', 'This passkey could not be checked. Try again.');
  }
  const { credential } = result.registrationInfo;
  const person = (await readSession(context, request))?.person ?? OWNER;
  await context.db.query(`insert into passkeys (id, person, public_key, counter, transports) values ($1, $2, $3, $4, $5)`, [
    credential.id,
    person,
    Buffer.from(credential.publicKey).toString('base64url'),
    credential.counter,
    credential.transports ?? [],
  ]);
  return [await startSession(context, origin, person), setCookie('challenge', '', 0, isSecure(origin))];
}

/** Lists no passkeys: the phone knows its own, and a stranger learns nothing. */
export async function beginLogin(context: Context, origin: string) {
  const options = await generateAuthenticationOptions({ rpID: rpId(origin), userVerification: 'required' });
  return { options, cookies: [await saveChallenge(context, 'login', options.challenge, origin)] };
}

export async function finishLogin(
  context: Context,
  request: Request,
  origin: string,
  response: AuthenticationResponseJSON,
): Promise<string[]> {
  const expectedChallenge = await takeChallenge(context, 'login', request);
  const { rows } = await context.db.query<PasskeyRow>(`select * from passkeys where id = $1`, [response.id]);
  const passkey = rows[0];
  if (!passkey) {
    throw new HttpError(403, 'unknown_passkey', 'This passkey is not known here. Use the setup code to add this device.');
  }
  const result = await verifyAuthenticationResponse({
    response,
    expectedChallenge,
    expectedOrigin: origin,
    expectedRPID: rpId(origin),
    requireUserVerification: true,
    credential: {
      id: passkey.id,
      publicKey: new Uint8Array(Buffer.from(passkey.public_key, 'base64url')),
      counter: Number(passkey.counter),
      transports: passkey.transports,
    },
  }).catch(() => null);
  if (!result?.verified) throw new HttpError(403, 'not_verified', 'This passkey could not be checked. Try again.');
  await context.db.query(`update passkeys set counter = $2, last_used_at = now() where id = $1`, [
    passkey.id,
    result.authenticationInfo.newCounter,
  ]);
  return [await startSession(context, origin, passkey.person), setCookie('challenge', '', 0, isSecure(origin))];
}
