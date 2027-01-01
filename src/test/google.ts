import { createHash } from 'node:crypto';
import type { GoogleSettings } from '@/server/config';

export const GOOGLE: GoogleSettings = {
  clientId: 'made-up-client',
  clientSecret: 'made-up-secret',
  signInUrl: 'https://google.example/auth',
  tokenUrl: 'https://google.example/token',
  issuers: ['https://google.example'],
};

type Account = { sub: string; email: string };

/**
 * Stands in for Google: gives out a code for an account, and trades it once for a token, if
 * everything the app sends along fits. `claims` bends what the token says.
 */
export class FakeGoogle {
  private readonly codes = new Map<string, { query: URLSearchParams; account: Account }>();
  claims: Record<string, unknown> = {};

  constructor(private readonly settings = GOOGLE) {}

  /** The person picks an account. Returns where Google sends the browser. */
  pick(url: string, account: Account): string {
    const query = new URL(url).searchParams;
    if (query.get('client_id') !== this.settings.clientId) throw new Error('Google does not know this app');
    const code = `code-${this.codes.size + 1}`;
    this.codes.set(code, { query, account });
    return `${query.get('redirect_uri')}?${new URLSearchParams({ state: query.get('state') ?? '', code }).toString()}`;
  }

  /** What the server asks Google behind the scenes. */
  trade(form: URLSearchParams): Response {
    const issued = this.codes.get(form.get('code') ?? '');
    this.codes.delete(form.get('code') ?? '');
    const refuse = (error: string) => Response.json({ error }, { status: 400 });
    if (form.get('client_id') !== this.settings.clientId || form.get('client_secret') !== this.settings.clientSecret) return refuse('invalid_client');
    if (!issued || form.get('grant_type') !== 'authorization_code') return refuse('invalid_grant');
    const { query, account } = issued;
    const challenge = createHash('sha256').update(form.get('code_verifier') ?? '').digest('base64url');
    if (query.get('code_challenge') !== challenge || query.get('redirect_uri') !== form.get('redirect_uri')) return refuse('invalid_grant');
    const claims = {
      iss: this.settings.issuers[0],
      aud: this.settings.clientId,
      exp: Math.floor(Date.now() / 1000) + 3600,
      nonce: query.get('nonce'),
      email_verified: true,
      ...account,
      ...this.claims,
    };
    const part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
    return Response.json({ id_token: [part({ alg: 'none' }), part(claims), 'unsigned'].join('.') });
  }
}
