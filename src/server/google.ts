import { createHash } from 'node:crypto';
import { z } from 'zod';
import type { GoogleSettings } from './config';
import { HttpError } from './http';
import type { Account } from './people';
import { newToken } from './tokens';

export const CALLBACK = '/api/auth/google/callback';

/** What has to be remembered between leaving for Google and coming back. */
export type Trip = { state: string; nonce: string; verifier: string; origin: string };

export const newTrip = (origin: string): Trip => ({ state: newToken(), nonce: newToken(), verifier: newToken(), origin });

/** Google's page where the person picks an account. It asks for the address and nothing else. */
export function signInUrl(google: GoogleSettings, { state, nonce, verifier, origin }: Trip): string {
  const query = new URLSearchParams({
    client_id: google.clientId,
    redirect_uri: origin + CALLBACK,
    response_type: 'code',
    scope: 'openid email',
    state,
    nonce,
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    code_challenge_method: 'S256',
    // Always shows the accounts, or the phone's first one would be taken without asking.
    prompt: 'select_account',
  });
  return `${google.signInUrl}?${query.toString()}`;
}

const claimsSchema = z.object({
  iss: z.string(),
  aud: z.string(),
  exp: z.number(),
  nonce: z.string(),
  sub: z.string().min(1).max(255),
  email: z.string().min(3).max(320),
  // Google has sent this both ways.
  email_verified: z.union([z.boolean(), z.enum(['true', 'false'])]),
});

const failed = () => new HttpError(502, 'google_failed', 'Google did not confirm this sign-in. Try again.');

/**
 * Trades the code Google sent along for the account behind it. The answer comes straight
 * from Google over an encrypted connection, so its signature needs no check of its own
 * (OpenID Connect Core, 3.1.3.7). What it says is checked all the same.
 */
export async function readAccount(google: GoogleSettings, trip: Trip, code: string): Promise<Account> {
  const response = await fetch(google.tokenUrl, {
    method: 'POST',
    body: new URLSearchParams({
      code,
      client_id: google.clientId,
      client_secret: google.clientSecret,
      redirect_uri: trip.origin + CALLBACK,
      grant_type: 'authorization_code',
      code_verifier: trip.verifier,
    }),
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
  const body = (await response?.json().catch(() => null)) as { error?: unknown; id_token?: unknown } | null | undefined;
  if (!response?.ok || typeof body?.id_token !== 'string') {
    // Google's own word, such as "invalid_client", says which setting is wrong.
    console.error('Google did not take the code', response?.status ?? 'no answer', body?.error ?? '');
    throw failed();
  }
  const claims = claimsSchema.safeParse(payloadOf(body.id_token)).data;
  const isOurs =
    claims &&
    google.issuers.includes(claims.iss) &&
    claims.aud === google.clientId &&
    claims.exp * 1000 > Date.now() &&
    claims.nonce === trip.nonce &&
    String(claims.email_verified) === 'true';
  if (!isOurs) throw failed();
  return { googleId: claims.sub, email: claims.email };
}

function payloadOf(token: string): unknown {
  try {
    return JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString());
  } catch {
    return null;
  }
}
