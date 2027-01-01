import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeAuthenticator } from '@/test/authenticator';
import { testDb } from '@/test/db';
import { FakeGoogle, GOOGLE } from '@/test/google';
import type { Config } from './config';
import { createHandlers, handlers as liveHandlers } from './handlers';
import * as routes from '@/test/routes';

const ORIGIN = 'https://app.example.com';
const OWNER = { sub: '1', email: 'the.owner@gmail.com' };
const SAM = { sub: '2', email: 'sam@example.com' };

let db: Awaited<ReturnType<typeof testDb>>;
let config: Config;
let google: FakeGoogle;
const handlers = createHandlers(() => config, () => db);

beforeAll(async () => {
  db = await testDb();
}, 30_000);
afterAll(() => db.close());
beforeEach(async () => {
  config = { databaseUrl: 'postgres://test', google: GOOGLE, ownerEmail: 'TheOwner@gmail.com', maxProfiles: 3, origins: [ORIGIN] };
  google = new FakeGoogle();
  vi.stubGlobal('fetch', async (url: string, init: { body: URLSearchParams }) => {
    expect(url).toBe(GOOGLE.tokenUrl);
    return google.trade(init.body);
  });
  await db.query('truncate records, passkeys, sessions, challenges, reports');
  await db.query(`delete from people where id <> 'owner'`);
  await db.query('update people set email = null, google_id = null');
});

const READS: (keyof typeof handlers)[] = ['status', 'reportState'];

/** A browser: keeps its cookies and says where it is. */
class Browser {
  cookies = new Map<string, string>();
  lastSetCookies: string[] = [];
  constructor(readonly origin: string | null = ORIGIN) {}

  async send(name: keyof typeof handlers, body?: unknown) {
    const headers = new Headers();
    if (this.origin) headers.set('origin', this.origin);
    if (this.cookies.size) headers.set('cookie', [...this.cookies].map(([key, value]) => `${key}=${value}`).join('; '));
    const request = new Request(`${ORIGIN}/api`, {
      method: READS.includes(name) ? 'GET' : 'POST',
      headers,
      body: READS.includes(name) ? undefined : typeof body === 'string' ? body : JSON.stringify(body ?? {}),
    });
    const response = await handlers[name](request);
    this.keepCookies(response);
    return { status: response.status, body: await response.json() };
  }

  private keepCookies(response: Response) {
    this.lastSetCookies = response.headers.getSetCookie();
    for (const cookie of this.lastSetCookies) {
      const [pair = ''] = cookie.split(';');
      const [key = '', value = ''] = pair.split('=');
      if (value) this.cookies.set(key, value);
      else this.cookies.delete(key);
    }
  }

  /** Comes back from Google, as a plain visit to an address. Returns the page it ends on. */
  async comeBack(address: string) {
    const headers = new Headers({ cookie: [...this.cookies].map(([key, value]) => `${key}=${value}`).join('; ') });
    const response = await handlers.googleCallback(new Request(address, { headers }));
    this.keepCookies(response);
    expect(response.status).toBe(303);
    return response.headers.get('location');
  }

  /** `person` is whose training the phone holds already. */
  async withGoogle(account = OWNER, person: string | null = null) {
    const { body } = await this.send('googleStart', { person });
    return this.comeBack(google.pick(body.url, account));
  }

  async addFaceId(device = new FakeAuthenticator(this.origin ?? ORIGIN)) {
    const options = await this.send('registerOptions');
    return options.status === 200 ? this.send('registerVerify', device.register(options.body)) : options;
  }

  async signIn(device: FakeAuthenticator, person: string | null = null) {
    const options = await this.send('loginOptions', { person });
    return this.send('loginVerify', device.login(options.body));
  }
}

/** A browser the owner, or somebody else, has signed in on. */
async function signedIn(account = OWNER) {
  const browser = new Browser();
  expect(await browser.withGoogle(account)).toBe('/');
  return browser;
}

const me = async (browser: Browser) => (await browser.send('status')).body.person as { id: string; email: string; passkey: boolean } | null;

const NOTHING = { cursor: 0, changes: [] };

describe('signing in with Google', () => {
  it('opens what was saved before there were profiles to the owner', async () => {
    const browser = new Browser();
    expect((await browser.send('status')).body).toEqual({ missing: [], google: true, hasPasskey: false, signedIn: false, person: null });
    expect(await browser.withGoogle()).toBe('/');
    expect((await browser.send('status')).body).toMatchObject({ signedIn: true, person: { id: 'owner', email: OWNER.email, passkey: false } });
    expect((await browser.send('sync', NOTHING)).status).toBe(200);
  });

  it('asks Google for the address and nothing else, and lets the person choose the account', async () => {
    const { body } = await new Browser().send('googleStart', {});
    const query = new URL(body.url).searchParams;
    expect(query.get('scope')).toBe('openid email');
    expect(query.get('prompt')).toBe('select_account');
    expect(query.get('redirect_uri')).toBe(`${ORIGIN}/api/auth/google/callback`);
    expect(body.url).not.toContain(GOOGLE.clientSecret);
  });

  it('gives anybody else an empty profile of their own, and the same one next time', async () => {
    const sam = (await me(await signedIn(SAM)))!;
    expect(sam.id).not.toBe('owner');
    expect(await me(await signedIn({ ...SAM, email: 'sam-moved@example.com' }))).toEqual({ ...sam, email: 'sam-moved@example.com' });
    expect((await me(await signedIn({ sub: '3', email: 'kim@example.com' })))!.id).not.toBe(sam.id);
  });

  it('stops making profiles when there is no more room, and still lets in who has one', async () => {
    config.maxProfiles = 2;
    await signedIn(SAM);
    const late = new Browser();
    expect(await late.withGoogle({ sub: '3', email: 'kim@example.com' })).toBe('/more?problem=full');
    expect(await me(late)).toBeNull();
    await signedIn(SAM);
    await signedIn();
  });

  it('makes one profile when somebody signs in twice at once', async () => {
    const both = await Promise.all([signedIn(SAM), signedIn(SAM)]);
    expect(await me(both[0]!)).toEqual(await me(both[1]!));
  });

  it('never gives a profile to another account with the same address', async () => {
    const before = (await me(await signedIn(SAM)))!;
    const after = (await me(await signedIn({ sub: '9', email: SAM.email })))!;
    expect(after.id).not.toBe(before.id);
    // The first one still comes in by Google's number.
    expect((await me(await signedIn({ sub: SAM.sub, email: 'sam-new@example.com' })))!.id).toBe(before.id);
  });

  it('follows the owner’s address when it is corrected in the settings', async () => {
    config.ownerEmail = 'a-typo@example.com';
    expect((await me(await signedIn()))!.id).not.toBe('owner');
    config.ownerEmail = OWNER.email;
    expect((await me(await signedIn()))!.id).toBe('owner');
  });

  it('refuses somebody else on a phone that holds training, and makes them no profile', async () => {
    const phone = new Browser();
    expect(await phone.withGoogle(SAM, 'owner')).toBe('/more?problem=other_person');
    expect(await me(phone)).toBeNull();
    expect((await db.query('select id from people')).rows).toEqual([{ id: 'owner' }]);
    expect(await phone.withGoogle(OWNER, 'owner')).toBe('/');
  });

  it('accepts an answer once, in time, and only in the browser that asked', async () => {
    const browser = new Browser();
    const address = google.pick((await browser.send('googleStart', {})).body.url, OWNER);
    expect(await new Browser().comeBack(address)).toBe('/more?problem=lost');
    const thief = new Browser();
    await thief.send('googleStart', {});
    expect(await thief.comeBack(address)).toBe('/more?problem=expired');
    const copy = new Browser();
    copy.cookies = new Map(browser.cookies);
    expect(await browser.comeBack(address)).toBe('/');
    expect(await copy.comeBack(address)).toBe('/more?problem=expired');

    const late = new Browser();
    const lateAddress = google.pick((await late.send('googleStart', {})).body.url, OWNER);
    await db.query(`update challenges set expires_at = now() - interval '1 second'`);
    expect(await late.comeBack(lateAddress)).toBe('/more?problem=expired');
  });

  it('comes back to the app when the person changes their mind', async () => {
    const browser = new Browser();
    const { body } = await browser.send('googleStart', {});
    const state = new URL(body.url).searchParams.get('state');
    expect(await browser.comeBack(`${ORIGIN}/api/auth/google/callback?error=access_denied&state=${state}`)).toBe('/more?problem=cancelled');
  });

  it('believes only a fresh answer that is meant for this app, about a checked address', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    for (const claims of [
      { iss: 'https://evil.example' },
      { aud: 'another-app' },
      { exp: 1 },
      { nonce: 'from-another-sign-in' },
      { email_verified: false },
      { email_verified: 'false' },
      { email: undefined },
    ]) {
      google.claims = claims;
      expect(await new Browser().withGoogle()).toBe('/more?problem=google_failed');
    }
    google.claims = { email_verified: 'true' };
    expect(await new Browser().withGoogle()).toBe('/');

    config.google = { ...GOOGLE, clientSecret: 'an old one' };
    expect(await new Browser().withGoogle()).toBe('/more?problem=google_failed');
    // The log says which setting to look at, and not what is in it.
    expect(log.mock.calls.at(-1)).toContain('invalid_client');
    expect(JSON.stringify(log.mock.calls)).not.toContain('an old one');
    for (const answer of [() => Promise.reject(new TypeError('fetch failed')), async () => new Response('<html>'), async () => Response.json({ id_token: 'x' })]) {
      vi.stubGlobal('fetch', answer);
      expect(await new Browser().withGoogle()).toBe('/more?problem=google_failed');
    }
  });
});

describe('signing in with Face ID', () => {
  it('lets a person in with the passkey alone once it is set up', async () => {
    const phone = new FakeAuthenticator(ORIGIN);
    const safari = await signedIn();
    expect(await safari.addFaceId(phone)).toEqual({ status: 200, body: { ok: true } });
    expect((await safari.send('status')).body).toMatchObject({ hasPasskey: true, person: { passkey: true } });

    const installed = new Browser();
    expect((await installed.send('sync', NOTHING)).status).toBe(401);
    expect(await installed.signIn(phone)).toEqual({ status: 200, body: { ok: true, person: 'owner' } });
    expect((await installed.send('sync', NOTHING)).status).toBe(200);
    // Used again: the counter went up and was stored.
    expect((await new Browser().signIn(phone)).status).toBe(200);
  });

  it('keeps working without Google', async () => {
    const phone = new FakeAuthenticator(ORIGIN);
    await (await signedIn()).addFaceId(phone);
    config.google = null;
    const browser = new Browser();
    expect((await browser.send('status')).body).toMatchObject({ missing: [], google: false, hasPasskey: true });
    expect((await browser.signIn(phone)).status).toBe(200);
    expect((await browser.send('googleStart', {})).body.error).toBe('not_ready');
  });

  it('is set up by who is signed in, and by nobody else', async () => {
    const browser = await signedIn();
    await browser.addFaceId();
    expect((await browser.addFaceId()).status).toBe(200);
    expect((await new Browser().addFaceId()).body.error).toBe('signed_out');
    const options = await browser.send('registerOptions');
    browser.cookies.delete('__Host-session');
    expect((await browser.send('registerVerify', new FakeAuthenticator(ORIGIN).register(options.body))).body.error).toBe('signed_out');
    expect((await db.query('select 1 from passkeys')).rows).toHaveLength(2);
  });

  it('shows the address the passkey is for', async () => {
    const { body } = await (await signedIn(SAM)).send('registerOptions');
    expect(body.user.name).toBe(SAM.email);
  });

  it('sets cookies that scripts and other sites cannot use', async () => {
    const browser = await signedIn();
    const session = browser.lastSetCookies.find((cookie) => cookie.startsWith('__Host-session='));
    for (const part of ['HttpOnly', 'Secure', 'SameSite=Lax', 'Path=/']) expect(session).toContain(part);
    const { rows } = await db.query('select token_hash from sessions');
    expect(rows).toHaveLength(1);
    expect(session).not.toContain(rows[0]!.token_hash);
  });

  it('works on localhost, where cookies cannot be secure', async () => {
    config.origins = ['http://localhost:3000'];
    const browser = new Browser('http://localhost:3000');
    expect(await browser.withGoogle()).toBe('/');
    expect((await browser.addFaceId()).status).toBe(200);
    expect([...browser.cookies.keys()]).toEqual(['session']);
  });

  it('refuses a passkey it does not know', async () => {
    expect((await new Browser().signIn(new FakeAuthenticator(ORIGIN))).body.error).toBe('unknown_passkey');
  });

  it('refuses a passkey used on a look-alike site, or without Face ID', async () => {
    const browser = await signedIn();
    const lookalike = new FakeAuthenticator('https://app.example.net', 'app.example.com');
    expect((await browser.addFaceId(lookalike)).body.error).toBe('not_verified');
    const noFace = new FakeAuthenticator(ORIGIN, undefined, false);
    expect((await browser.addFaceId(noFace)).body.error).toBe('not_verified');
    expect((await db.query('select 1 from passkeys')).rows).toEqual([]);
  });

  it('refuses a forged signature', async () => {
    const phone = new FakeAuthenticator(ORIGIN);
    await (await signedIn()).addFaceId(phone);
    const browser = new Browser();
    const options = await browser.send('loginOptions');
    const answer = phone.login(options.body);
    answer.response.signature = new FakeAuthenticator(ORIGIN).login(options.body).response.signature;
    expect((await browser.send('loginVerify', answer)).body.error).toBe('not_verified');
  });

  it('accepts each answer once, and only in time', async () => {
    const phone = new FakeAuthenticator(ORIGIN);
    await (await signedIn()).addFaceId(phone);
    const browser = new Browser();
    const answer = phone.login((await browser.send('loginOptions')).body);
    const replay = new Browser();
    replay.cookies = new Map(browser.cookies);
    expect((await browser.send('loginVerify', answer)).status).toBe(200);
    expect((await replay.send('loginVerify', answer)).body.error).toBe('expired');

    const late = new Browser();
    const options = await late.send('loginOptions');
    await db.query(`update challenges set expires_at = now() - interval '1 second'`);
    expect((await late.send('loginVerify', phone.login(options.body))).body.error).toBe('expired');
  });
});

describe('sessions', () => {
  it('renews the 90 days once a day, and not on every request', async () => {
    const browser = await signedIn();
    await browser.send('sync', NOTHING);
    expect(browser.lastSetCookies).toEqual([]);
    await db.query(`update sessions set last_seen_at = now() - interval '2 days', expires_at = now() + interval '1 day'`);
    await browser.send('sync', NOTHING);
    expect(browser.lastSetCookies[0]).toContain('Max-Age=7776000');
    const { rows } = await db.query<{ long: boolean }>(`select expires_at > now() + interval '89 days' as long from sessions`);
    expect(rows).toEqual([{ long: true }]);
  });

  it('ends on time and on sign-out', async () => {
    const browser = await signedIn();
    await db.query(`update sessions set expires_at = now() - interval '1 second'`);
    expect((await browser.send('sync', NOTHING)).body.error).toBe('signed_out');

    await browser.withGoogle();
    const stolen = new Browser();
    stolen.cookies = new Map(browser.cookies);
    expect((await browser.send('logout')).status).toBe(200);
    expect(browser.cookies.size).toBe(0);
    expect((await stolen.send('sync', NOTHING)).status).toBe(401);
  });
});

describe('two people', () => {
  const both = async () => {
    const [owner, sam] = [await signedIn(), await signedIn(SAM)];
    const { id } = (await me(sam))!;
    return { owner, sam, id };
  };
  const weighIn = (day: string, kg: number, person?: string) => ({
    ...(person && { person }),
    cursor: 0,
    changes: [{ kind: 'bodyweight', id: day, data: { day, kg }, updatedAt: 1, deleted: false }],
  });
  const weights = (answer: { body: { changes: { data: { kg: number } }[] } }) => answer.body.changes.map((change) => change.data.kg);

  it('each see only what is theirs, also on the same day', async () => {
    const { owner, sam, id } = await both();
    expect(weights(await owner.send('sync', weighIn('2030-01-01', 70)))).toEqual([70]);
    expect(weights(await sam.send('sync', weighIn('2030-01-01', 60, id)))).toEqual([60]);
    expect(weights(await owner.send('sync', NOTHING))).toEqual([70]);
  });

  it('never mix when one signs in on a phone that holds the training of the other', async () => {
    const { sam, id } = await both();
    // An app from before there were profiles does not say whose training it holds: the owner's.
    for (const body of [weighIn('2030-01-01', 70, 'owner'), weighIn('2030-01-01', 70)]) {
      expect((await sam.send('sync', body)).body.error).toBe('signed_out');
    }
    expect(weights(await sam.send('sync', { ...NOTHING, person: id }))).toEqual([]);
  });

  it('each have a report link of their own', async () => {
    const { owner, sam } = await both();
    await owner.send('createReport', { text: 'The owner', opens: 3 });
    expect((await sam.send('reportState')).body).toEqual({ link: null });
    await sam.send('createReport', { text: 'Sam', opens: 1 });
    await sam.send('cancelReport');
    expect((await owner.send('reportState')).body.link).toMatchObject({ opensLeft: 3 });
  });

  it('each sign in with their own passkey, and not on the phone of the other', async () => {
    const { sam, id } = await both();
    const samsPhone = new FakeAuthenticator(ORIGIN);
    expect((await sam.addFaceId(samsPhone)).status).toBe(200);
    expect((await new Browser().signIn(samsPhone)).body.person).toBe(id);
    expect((await new Browser().signIn(samsPhone, id)).status).toBe(200);
    const phone = new Browser();
    expect((await phone.signIn(samsPhone, 'owner')).body.error).toBe('other_person');
    expect(await me(phone)).toBeNull();
  });
});

describe('the link to a report', () => {
  const text = '# Training report\nMade up\nEnd of report\n';
  /** What a stranger with the address gets, with no cookie and no Origin. */
  const visit = async (token: string, method: 'GET' | 'HEAD' = 'GET') => {
    const response = await handlers[method === 'GET' ? 'openReport' : 'peekReport'](new Request(`${ORIGIN}/r/${token}`, { method }));
    return { status: response.status, headers: response.headers, text: await response.text() };
  };
  const make = async (browser: Browser, opens = 3) => (await browser.send('createReport', { text, opens })).body as { token: string };
  const saved = async () => (await db.query('select * from reports')).rows;

  it('gives the text to whoever has the address, as plain text that nobody keeps', async () => {
    const phone = await signedIn();
    const answer = await phone.send('createReport', { text, opens: 3 });
    expect(answer).toMatchObject({ status: 200, body: { opensLeft: 3, secondsLeft: 1800 } });
    const page = await visit(answer.body.token);
    expect(page).toMatchObject({ status: 200, text });
    expect(page.headers.get('content-type')).toBe('text/plain; charset=utf-8');
    expect(page.headers.get('cache-control')).toBe('no-store');
    // Claude refuses addresses longer than 250 characters.
    expect(`${ORIGIN}/r/${answer.body.token}`.length).toBeLessThan(100);
  });

  it('stops after the last open and leaves nothing behind', async () => {
    const phone = await signedIn();
    const { token } = await make(phone);
    await visit(token);
    expect((await phone.send('reportState')).body.link).toMatchObject({ opensLeft: 2 });
    await visit(token);
    expect((await visit(token)).status).toBe(200);
    expect(await saved()).toEqual([]);
    const dead = await visit(token);
    expect(dead.status).toBe(404);
    expect(dead.text).toContain('This link does not work any more');
    expect((await phone.send('reportState')).body).toEqual({ link: null });
  });

  it('never gives a one-time link away twice, not even at the same moment', async () => {
    const { token } = await make(await signedIn(), 1);
    const pages = await Promise.all([visit(token), visit(token), visit(token)]);
    expect(pages.map((page) => page.status).sort()).toEqual([200, 404, 404]);
  });

  it('stops after half an hour, and the next sync removes the text', async () => {
    const phone = await signedIn();
    const { token } = await make(phone);
    await db.query(`update reports set expires_at = now() - interval '1 second'`);
    expect((await phone.send('reportState')).body).toEqual({ link: null });
    expect((await phone.send('sync', NOTHING)).status).toBe(200);
    expect(await saved()).toEqual([]);
    expect((await visit(token)).status).toBe(404);
  });

  it('can be cancelled, and a new one takes the place of the last', async () => {
    const phone = await signedIn();
    const first = await make(phone);
    const second = await make(phone);
    expect((await visit(first.token)).status).toBe(404);
    expect((await phone.send('cancelReport')).status).toBe(200);
    expect((await visit(second.token)).status).toBe(404);
  });

  it('does not count a program that only looks whether the page is there', async () => {
    const phone = await signedIn();
    const { token } = await make(phone, 1);
    expect(await visit(token, 'HEAD')).toMatchObject({ status: 200, text: '' });
    expect((await visit(token)).status).toBe(200);
    expect((await visit(token, 'HEAD')).status).toBe(404);
  });

  it('keeps only a hash of the address', async () => {
    const { token } = await make(await signedIn());
    expect(JSON.stringify(await saved())).not.toContain(token);
  });

  it('is made, seen and cancelled only by who is signed in', async () => {
    const { token } = await make(await signedIn());
    const stranger = new Browser();
    for (const name of ['createReport', 'reportState', 'cancelReport'] as const) {
      expect((await stranger.send(name, { text, opens: 3 })).status).toBe(401);
    }
    expect((await visit(token)).status).toBe(200);
  });

  it('refuses a link without an end', async () => {
    const phone = await signedIn();
    for (const opens of [0, 99, undefined]) expect((await phone.send('createReport', { text, opens })).status).toBe(400);
    expect((await phone.send('createReport', { text: '', opens: 1 })).status).toBe(400);
  });
});

describe('requests', () => {
  it('refuses anything sent by another site, even with a good cookie', async () => {
    const browser = await signedIn();
    for (const origin of ['https://evil.example', null]) {
      const other = new Browser(origin);
      other.cookies = browser.cookies;
      for (const name of ['sync', 'logout', 'createReport', 'cancelReport', 'googleStart', 'registerOptions', 'registerVerify', 'loginOptions', 'loginVerify'] as const) {
        expect((await other.send(name, NOTHING)).body.error).toBe('wrong_origin');
      }
    }
  });

  it('refuses bodies that are not what it asked for', async () => {
    const browser = await signedIn();
    expect((await browser.send('sync', '{')).status).toBe(400);
    expect((await browser.send('sync', { cursor: -1, changes: [] })).status).toBe(400);
    expect((await browser.send('loginVerify', { id: 5 })).status).toBe(400);
    expect((await browser.send('sync', 'x'.repeat(2_000_001))).status).toBe(413);
  });

  it('says what is missing before it is set up, and nothing else works', async () => {
    config = { ...config, databaseUrl: null, google: null };
    expect((await new Browser().send('status')).body.missing).toHaveLength(2);
    expect((await new Browser().send('sync', NOTHING)).status).toBe(503);
    config.databaseUrl = 'postgres://test';
    expect((await new Browser().send('status')).body).toMatchObject({ missing: [expect.stringContaining('GOOGLE_CLIENT_ID')], google: false });
  });

  it('hides the details of a failure from the caller', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const failing = createHandlers(
      () => config,
      () => ({ ...db, query: () => Promise.reject(new Error('password is hunter2')) }),
    );
    const response = await failing.status(new Request(ORIGIN, { headers: { cookie: '__Host-session=x' } }));
    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain('hunter2');
    expect(log).toHaveBeenCalledOnce();

    const page = await failing.googleCallback(new Request(`${ORIGIN}/api/auth/google/callback?code=x`, { headers: { cookie: '__Host-challenge=x' } }));
    expect(page.headers.get('location')).toBe('/more?problem=server_error');
  });
});

it('connects every address to its own handler', () => {
  expect(routes.status.GET).toBe(liveHandlers.status);
  expect(routes.googleStart.POST).toBe(liveHandlers.googleStart);
  expect(routes.googleCallback.GET).toBe(liveHandlers.googleCallback);
  expect(routes.registerOptions.POST).toBe(liveHandlers.registerOptions);
  expect(routes.registerVerify.POST).toBe(liveHandlers.registerVerify);
  expect(routes.loginOptions.POST).toBe(liveHandlers.loginOptions);
  expect(routes.loginVerify.POST).toBe(liveHandlers.loginVerify);
  expect(routes.logout.POST).toBe(liveHandlers.logout);
  expect(routes.sync.POST).toBe(liveHandlers.sync);
  expect(routes.report.GET).toBe(liveHandlers.reportState);
  expect(routes.report.POST).toBe(liveHandlers.createReport);
  expect(routes.cancelReport.POST).toBe(liveHandlers.cancelReport);
  expect(routes.reportPage.GET).toBe(liveHandlers.openReport);
  expect(routes.reportPage.HEAD).toBe(liveHandlers.peekReport);
});
