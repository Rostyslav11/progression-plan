import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeAuthenticator } from '@/test/authenticator';
import { addPerson, addSession, testDb } from '@/test/db';
import type { Config } from './config';
import { createHandlers, handlers as liveHandlers } from './handlers';
import * as routes from '@/test/routes';

const ORIGIN = 'https://app.example.com';
const CODE = 'a-long-setup-code-1';

let db: Awaited<ReturnType<typeof testDb>>;
let config: Config;
const handlers = createHandlers(() => config, () => db);

beforeAll(async () => {
  db = await testDb();
  await addPerson(db, 'sam');
}, 30_000);
afterAll(() => db.close());
beforeEach(async () => {
  config = { databaseUrl: 'postgres://test', setupCode: CODE, origins: [ORIGIN] };
  await db.query('truncate records, passkeys, sessions, challenges, setup_attempts, reports');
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
    this.lastSetCookies = response.headers.getSetCookie();
    for (const cookie of this.lastSetCookies) {
      const [pair = ''] = cookie.split(';');
      const [key = '', value = ''] = pair.split('=');
      if (value) this.cookies.set(key, value);
      else this.cookies.delete(key);
    }
    return { status: response.status, body: await response.json() };
  }

  async setUp(device = new FakeAuthenticator(ORIGIN), setupCode: string | null = CODE) {
    const options = await this.send('registerOptions', { setupCode });
    return options.status === 200 ? this.send('registerVerify', device.register(options.body)) : options;
  }

  async signIn(device: FakeAuthenticator) {
    const options = await this.send('loginOptions');
    return this.send('loginVerify', device.login(options.body));
  }
}

const NOTHING = { cursor: 0, changes: [] };

describe('setting up and signing in', () => {
  it('lets the owner in with the setup code, then with the passkey alone', async () => {
    const phone = new FakeAuthenticator(ORIGIN);
    const safari = new Browser();
    expect((await safari.send('status')).body).toEqual({ missing: [], hasPasskey: false, signedIn: false });
    expect(await safari.setUp(phone)).toEqual({ status: 200, body: { ok: true } });
    expect((await safari.send('status')).body).toEqual({ missing: [], hasPasskey: true, signedIn: true });

    const installed = new Browser();
    expect((await installed.send('sync', NOTHING)).status).toBe(401);
    expect((await installed.signIn(phone)).status).toBe(200);
    expect((await installed.send('sync', NOTHING)).status).toBe(200);
    // Used again: the counter went up and was stored.
    expect((await new Browser().signIn(phone)).status).toBe(200);
  });

  it('sets cookies that scripts and other sites cannot use', async () => {
    const browser = new Browser();
    await browser.setUp();
    const session = browser.lastSetCookies.find((cookie) => cookie.startsWith('__Host-session='));
    for (const part of ['HttpOnly', 'Secure', 'SameSite=Lax', 'Path=/']) expect(session).toContain(part);
    const { rows } = await db.query('select token_hash from sessions');
    expect(rows).toHaveLength(1);
    expect(session).not.toContain(rows[0]!.token_hash);
  });

  it('works on localhost, where cookies cannot be secure', async () => {
    config.origins = ['http://localhost:3000'];
    const browser = new Browser('http://localhost:3000');
    expect((await browser.setUp(new FakeAuthenticator('http://localhost:3000'))).status).toBe(200);
    expect([...browser.cookies.keys()]).toEqual(['session']);
  });

  it('refuses a wrong setup code, and every code after five tries', async () => {
    const thief = new Browser();
    for (let i = 0; i < 5; i += 1) expect((await thief.setUp(undefined, `guess-${i}`)).body.error).toBe('wrong_code');
    expect((await thief.setUp()).status).toBe(429);
    expect((await db.query('select 1 from setup_attempts')).rows).toHaveLength(5);
    await db.query(`update setup_attempts set at = at - interval '16 minutes'`);
    expect((await thief.setUp()).status).toBe(200);
  });

  it('counts tries that arrive at the same moment', async () => {
    const tries = await Promise.all(Array.from({ length: 12 }, () => new Browser().setUp(undefined, 'guess')));
    expect(tries.filter((answer) => answer.status === 403).length).toBeLessThanOrEqual(5);
  });

  it('forgets earlier slips once the right code is given', async () => {
    await new Browser().setUp(undefined, 'slip');
    await new Browser().setUp();
    expect((await db.query('select * from setup_attempts')).rows).toEqual([]);
  });

  it('lets a signed-in device add another passkey without the code', async () => {
    const browser = new Browser();
    await browser.setUp();
    expect((await browser.setUp(new FakeAuthenticator(ORIGIN), null)).status).toBe(200);
    expect((await new Browser().setUp(new FakeAuthenticator(ORIGIN), null)).status).toBe(403);
    expect((await db.query('select 1 from passkeys')).rows).toHaveLength(2);
  });

  it('refuses a passkey it does not know', async () => {
    expect((await new Browser().signIn(new FakeAuthenticator(ORIGIN))).body.error).toBe('unknown_passkey');
  });

  it('refuses a passkey used on a look-alike site, or without Face ID', async () => {
    const lookalike = new FakeAuthenticator('https://app.example.net', 'app.example.com');
    expect((await new Browser().setUp(lookalike)).body.error).toBe('not_verified');
    const noFace = new FakeAuthenticator(ORIGIN, undefined, false);
    expect((await new Browser().setUp(noFace)).body.error).toBe('not_verified');
    expect((await db.query('select 1 from passkeys')).rows).toEqual([]);
  });

  it('refuses a forged signature', async () => {
    const phone = new FakeAuthenticator(ORIGIN);
    await new Browser().setUp(phone);
    const browser = new Browser();
    const options = await browser.send('loginOptions');
    const answer = phone.login(options.body);
    answer.response.signature = new FakeAuthenticator(ORIGIN).login(options.body).response.signature;
    expect((await browser.send('loginVerify', answer)).body.error).toBe('not_verified');
  });

  it('accepts each answer once, and only in time', async () => {
    const phone = new FakeAuthenticator(ORIGIN);
    await new Browser().setUp(phone);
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
    const browser = new Browser();
    await browser.setUp();
    await browser.send('sync', NOTHING);
    expect(browser.lastSetCookies).toEqual([]);
    await db.query(`update sessions set last_seen_at = now() - interval '2 days', expires_at = now() + interval '1 day'`);
    await browser.send('sync', NOTHING);
    expect(browser.lastSetCookies[0]).toContain('Max-Age=7776000');
    const { rows } = await db.query<{ long: boolean }>(`select expires_at > now() + interval '89 days' as long from sessions`);
    expect(rows).toEqual([{ long: true }]);
  });

  it('ends on time and on sign-out', async () => {
    const browser = new Browser();
    await browser.setUp();
    await db.query(`update sessions set expires_at = now() - interval '1 second'`);
    expect((await browser.send('sync', NOTHING)).body.error).toBe('signed_out');

    await browser.setUp();
    const stolen = new Browser();
    stolen.cookies = new Map(browser.cookies);
    expect((await browser.send('logout')).status).toBe(200);
    expect(browser.cookies.size).toBe(0);
    expect((await stolen.send('sync', NOTHING)).status).toBe(401);
  });
});

describe('two people', () => {
  const weighIn = (day: string, kg: number) => ({
    cursor: 0,
    changes: [{ kind: 'bodyweight', id: day, data: { day, kg }, updatedAt: 1, deleted: false }],
  });
  const both = async () => {
    const owner = new Browser();
    await owner.setUp();
    const sam = new Browser();
    sam.cookies.set('__Host-session', await addSession(db, 'sam'));
    return { owner, sam };
  };
  const days = (answer: { body: { changes: { id: string }[] } }) => answer.body.changes.map((change) => change.id);

  it('each see only what is theirs', async () => {
    const { owner, sam } = await both();
    expect(days(await owner.send('sync', weighIn('2030-01-01', 70)))).toEqual(['2030-01-01']);
    expect(days(await sam.send('sync', weighIn('2030-01-02', 60)))).toEqual(['2030-01-02']);
    expect(days(await owner.send('sync', NOTHING))).toEqual(['2030-01-01']);
  });

  it('each have a report link of their own', async () => {
    const { owner, sam } = await both();
    await owner.send('createReport', { text: 'The owner', opens: 3 });
    expect((await sam.send('reportState')).body).toEqual({ link: null });
    await sam.send('createReport', { text: 'Sam', opens: 1 });
    await sam.send('cancelReport');
    expect((await owner.send('reportState')).body.link).toMatchObject({ opensLeft: 3 });
  });

  it('each sign in with their own passkey', async () => {
    const { owner, sam } = await both();
    await owner.send('sync', weighIn('2030-01-01', 70));
    await sam.send('sync', weighIn('2030-01-02', 60));
    const samsPhone = new FakeAuthenticator(ORIGIN);
    expect((await sam.setUp(samsPhone, null)).status).toBe(200);
    const installed = new Browser();
    await installed.signIn(samsPhone);
    expect(days(await installed.send('sync', NOTHING))).toEqual(['2030-01-02']);
  });
});

describe('the link to a report', () => {
  const text = '# Training report\nMade up\nEnd of report\n';
  /** What a stranger with the address gets, with no cookie and no Origin. */
  const visit = async (token: string, method: 'GET' | 'HEAD' = 'GET') => {
    const response = await handlers[method === 'GET' ? 'openReport' : 'peekReport'](new Request(`${ORIGIN}/r/${token}`, { method }));
    return { status: response.status, headers: response.headers, text: await response.text() };
  };
  const signedIn = async () => {
    const browser = new Browser();
    await browser.setUp();
    return browser;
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

  it('is made, seen and cancelled by the owner alone', async () => {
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
    const browser = new Browser();
    await browser.setUp();
    for (const origin of ['https://evil.example', null]) {
      const other = new Browser(origin);
      other.cookies = browser.cookies;
      for (const name of ['sync', 'logout', 'createReport', 'cancelReport', 'registerOptions', 'registerVerify', 'loginOptions', 'loginVerify'] as const) {
        expect((await other.send(name, NOTHING)).body.error).toBe('wrong_origin');
      }
    }
  });

  it('refuses bodies that are not what it asked for', async () => {
    const browser = new Browser();
    await browser.setUp();
    expect((await browser.send('sync', '{')).status).toBe(400);
    expect((await browser.send('sync', { cursor: -1, changes: [] })).status).toBe(400);
    expect((await browser.send('loginVerify', { id: 5 })).status).toBe(400);
    expect((await browser.send('sync', 'x'.repeat(2_000_001))).status).toBe(413);
  });

  it('says what is missing before it is set up, and nothing else works', async () => {
    config = { databaseUrl: null, setupCode: null, origins: [ORIGIN] };
    expect((await new Browser().send('status')).body.missing).toHaveLength(2);
    expect((await new Browser().send('sync', NOTHING)).status).toBe(503);
    config = { databaseUrl: 'postgres://test', setupCode: null, origins: [ORIGIN] };
    expect((await new Browser().setUp(undefined, '')).body.error).toBe('not_ready');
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
  });
});

it('connects every address to its own handler', () => {
  expect(routes.status.GET).toBe(liveHandlers.status);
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
