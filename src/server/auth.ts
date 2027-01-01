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
import { newTrip, readAccount, signInUrl, type Trip } from './google';
import { cookie, HttpError, readCookie } from './http';
import { personOf } from './people';
import { hash, newToken } from './tokens';

export type Context = { db: Db; config: Config };

const SESSION_DAYS = 90;
const CHALLENGE_MINUTES = 5;
/** Google may ask for a password and a code first. */
const GOOGLE_MINUTES = 15;

const isSecure = (origin: string) => origin.startsWith('https://');
const rpId = (origin: string) => new URL(origin).hostname;

/** The __Host- prefix makes the browser refuse the cookie unless it is secure and ours alone. */
const cookieName = (base: string, secure: boolean) => (secure ? `__Host-${base}` : base);

const readToken = (request: Request, base: string) =>
  readCookie(request, cookieName(base, true)) ?? readCookie(request, cookieName(base, false));

const setCookie = (base: string, token: string, seconds: number, secure: boolean) =>
  cookie(cookieName(base, secure), token, { maxAge: seconds, secure });

// ---------------------------------------------------------------- sessions

export type Session = { person: string; email: string | null; cookies: string[] };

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
  const { rows } = await db.query<{ person: string; email: string | null; stale: boolean }>(
    `select s.person, p.email, s.last_seen_at < now() - interval '1 day' as stale
     from sessions s join people p on p.id = s.person where s.token_hash = $1 and s.expires_at > now()`,
    [hash(token)],
  );
  const session = rows[0];
  if (!session) return null;
  const { person, email } = session;
  if (!session.stale) return { person, email, cookies: [] };
  await db.query(
    `update sessions set last_seen_at = now(), expires_at = now() + make_interval(days => $2) where token_hash = $1`,
    [hash(token), SESSION_DAYS],
  );
  return { person, email, cookies: [sessionCookie(token, isSecure(config.origins[0] ?? ''))] };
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

type Purpose = 'register' | 'login' | 'google';

type Details = {
  /** Whose training the phone holds. Nobody else may sign in there. */
  person?: string | null;
  trip?: Trip;
};

type Challenge = { challenge: string; details: Details };

async function saveChallenge({ db }: Context, purpose: Purpose, { challenge, details }: Challenge, origin: string): Promise<string> {
  const token = newToken();
  const minutes = purpose === 'google' ? GOOGLE_MINUTES : CHALLENGE_MINUTES;
  await db.query(`delete from challenges where expires_at < now()`);
  await db.query(
    `insert into challenges (token_hash, challenge, purpose, details, expires_at) values ($1, $2, $3, $4::jsonb, now() + make_interval(mins => $5))`,
    [hash(token), challenge, purpose, JSON.stringify(details), minutes],
  );
  return setCookie('challenge', token, minutes * 60, isSecure(origin));
}

/** Deletes as it reads, so one answer can never be used twice. */
async function takeChallenge({ db }: Context, purpose: Purpose, request: Request): Promise<Challenge> {
  const token = readToken(request, 'challenge');
  const { rows } = await db.query<Challenge>(
    `delete from challenges where token_hash = $1 and purpose = $2 and expires_at > now() returning challenge, details`,
    [hash(token ?? ''), purpose],
  );
  if (!rows[0]) throw new HttpError(400, 'expired', 'That took too long. Try again.');
  return rows[0];
}

const endChallenge = (origin: string) => setCookie('challenge', '', 0, isSecure(origin));

// ------------------------------------------------------------------ google

/** Where to send the browser. `person` is whose training the phone holds, if any. */
export async function beginGoogle(context: Context, origin: string, person: string | null) {
  const { google } = context.config;
  if (!google) throw new HttpError(503, 'not_ready', 'Sign-in with Google is not set up on the server yet.');
  const trip = newTrip(origin);
  const cookies = [await saveChallenge(context, 'google', { challenge: trip.state, details: { person, trip } }, origin)];
  return { url: signInUrl(google, trip), cookies };
}

/** The browser is back from Google. Returns the cookies that sign it in. */
export async function finishGoogle(context: Context, request: Request): Promise<string[]> {
  const { google } = context.config;
  // On an iPhone, Google may have opened in a window that does not share the app's cookies.
  if (!readToken(request, 'challenge')) throw new HttpError(400, 'lost', 'This window did not start the sign-in.');
  const { challenge, details } = await takeChallenge(context, 'google', request);
  const answer = new URL(request.url).searchParams;
  if (!google || !details.trip || answer.get('state') !== challenge) throw new HttpError(400, 'expired', 'That took too long. Try again.');
  const code = answer.get('code');
  if (!code) throw new HttpError(400, 'cancelled', 'Google did not sign you in.');
  const account = await readAccount(google, details.trip, code);
  const person = await personOf(context.db, context.config, account, details.person ?? null);
  const { origin } = details.trip;
  return [await startSession(context, origin, person), endChallenge(origin)];
}

// ---------------------------------------------------------------- passkeys

type PasskeyRow = { id: string; person: string; public_key: string; counter: string | number; transports: string[] };

/** Whether this person has one, or anybody at all. */
export async function hasPasskey({ db }: Context, person: string | null = null): Promise<boolean> {
  return (await db.query(`select 1 from passkeys where $1::text is null or person = $1 limit 1`, [person])).rows.length > 0;
}

/** Starts adding a passkey for the person who is signed in. */
export async function beginRegistration(context: Context, request: Request, origin: string) {
  const { person, email } = await requireSession(context, request);
  const { rows } = await context.db.query<PasskeyRow>(`select id, transports from passkeys where person = $1`, [person]);
  const options = await generateRegistrationOptions({
    rpName: APP_NAME,
    rpID: rpId(origin),
    userName: email ?? APP_NAME,
    userID: new TextEncoder().encode(person),
    attestationType: 'none',
    excludeCredentials: rows.map((row) => ({ id: row.id, transports: row.transports })),
    authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
  });
  return { options, cookies: [await saveChallenge(context, 'register', { challenge: options.challenge, details: {} }, origin)] };
}

export async function finishRegistration(
  context: Context,
  request: Request,
  origin: string,
  response: RegistrationResponseJSON,
): Promise<string[]> {
  const { person } = await requireSession(context, request);
  const { challenge } = await takeChallenge(context, 'register', request);
  const result = await verifyRegistrationResponse({
    response,
    expectedChallenge: challenge,
    expectedOrigin: origin,
    expectedRPID: rpId(origin),
    requireUserVerification: true,
  }).catch(() => null);
  if (!result?.verified || !result.registrationInfo) {
    throw new HttpError(400, 'not_verified', 'This passkey could not be checked. Try again.');
  }
  const { credential } = result.registrationInfo;
  await context.db.query(`insert into passkeys (id, person, public_key, counter, transports) values ($1, $2, $3, $4, $5)`, [
    credential.id,
    person,
    Buffer.from(credential.publicKey).toString('base64url'),
    credential.counter,
    credential.transports ?? [],
  ]);
  return [endChallenge(origin)];
}

/**
 * Lists no passkeys: the phone knows its own, and a stranger learns nothing. `person` is
 * whose training the phone holds, if any.
 */
export async function beginLogin(context: Context, origin: string, person: string | null) {
  const options = await generateAuthenticationOptions({ rpID: rpId(origin), userVerification: 'required' });
  return { options, cookies: [await saveChallenge(context, 'login', { challenge: options.challenge, details: { person } }, origin)] };
}

export async function finishLogin(
  context: Context,
  request: Request,
  origin: string,
  response: AuthenticationResponseJSON,
): Promise<{ person: string; cookies: string[] }> {
  const { challenge, details } = await takeChallenge(context, 'login', request);
  const { rows } = await context.db.query<PasskeyRow>(`select * from passkeys where id = $1`, [response.id]);
  const passkey = rows[0];
  if (!passkey) {
    throw new HttpError(403, 'unknown_passkey', 'This passkey is not known here. Sign in with Google.');
  }
  const result = await verifyAuthenticationResponse({
    response,
    expectedChallenge: challenge,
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
  const { person } = passkey;
  if (details.person && details.person !== person) {
    throw new HttpError(403, 'other_person', 'This phone holds the training of somebody else. Sign out first.');
  }
  await context.db.query(`update passkeys set counter = $2, last_used_at = now() where id = $1`, [
    passkey.id,
    result.authenticationInfo.newCounter,
  ]);
  return { person, cookies: [await startSession(context, origin, person), endChallenge(origin)] };
}
