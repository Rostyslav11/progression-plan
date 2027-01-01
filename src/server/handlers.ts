import type { AuthenticationResponseJSON, RegistrationResponseJSON } from '@simplewebauthn/server';
import { z } from 'zod';
import { syncRequestSchema } from '@/shared/records';
import { LINK_MINUTES, newLinkSchema } from '@/shared/report-link';
import {
  beginGoogle,
  beginLogin,
  beginRegistration,
  endSession,
  finishGoogle,
  finishLogin,
  finishRegistration,
  hasPasskey,
  readSession,
  requireSession,
  type Context,
} from './auth';
import { missingSettings, readConfig, type Config } from './config';
import { getDb, type Db } from './db';
import { goTo, HttpError, json, plain, readBody, requireOwnOrigin, respond } from './http';
import { cancelReport, createReport, dropDeadReports, hasReport, openReport, reportState } from './reports';
import { sync } from './sync';

type Handler = (request: Request) => Promise<Response>;

/** Browsers build these; the passkey library checks every field when it verifies them. */
const passkeyResponse = z.looseObject({
  id: z.string().min(1).max(1024),
  rawId: z.string(),
  type: z.literal('public-key'),
  response: z.looseObject({ clientDataJSON: z.string() }),
  clientExtensionResults: z.looseObject({}),
});

export type Handlers = Record<
  | 'status'
  | 'googleStart'
  | 'googleCallback'
  | 'registerOptions'
  | 'registerVerify'
  | 'loginOptions'
  | 'loginVerify'
  | 'logout'
  | 'sync'
  | 'reportState'
  | 'createReport'
  | 'cancelReport'
  | 'openReport'
  | 'peekReport',
  Handler
>;

/** Whose training the phone holds. Nobody yet on a new one. */
const expected = z.object({ person: z.string().max(100).nullish() });

const DEAD_LINK = `This link does not work any more. A report can be opened for ${LINK_MINUTES} minutes and a few times only. Make a new link in the app, under More, Report for Claude.\n`;

/** The last part of the address. */
const tokenOf = (request: Request) => new URL(request.url).pathname.split('/').at(-1) ?? '';

/** Every endpoint, given its settings and database. The files in app/api only point here. */
export function createHandlers(getConfig: () => Config, openDb: (url: string) => Db): Handlers {
  const context = (): Context => {
    const config = getConfig();
    if (!config.databaseUrl) throw new HttpError(503, 'not_ready', 'The database is not connected yet.');
    return { config, db: openDb(config.databaseUrl) };
  };

  /** For anything that changes something: our own pages only. */
  const post =
    (run: (context: Context, request: Request, origin: string) => Promise<Response>): Handler =>
    (request) =>
      respond(async () => {
        const ready = context();
        return run(ready, request, requireOwnOrigin(request, ready.config.origins));
      });

  return {
    status: (request) =>
      respond(async () => {
        const config = getConfig();
        const missing = missingSettings(config);
        if (!config.databaseUrl || config.origins.length === 0) {
          return json({ missing, google: false, hasPasskey: false, signedIn: false, person: null });
        }
        const ready = context();
        const google = config.google !== null;
        const session = await readSession(ready, request);
        const anyPasskey = await hasPasskey(ready);
        const person = session && { id: session.person, email: session.email, passkey: await hasPasskey(ready, session.person) };
        return json(
          // Without Google a passkey still lets its person in, so then nothing is missing yet.
          { missing: google || anyPasskey ? [] : missing, google, hasPasskey: anyPasskey, signedIn: session !== null, person },
          { cookies: session?.cookies },
        );
      }),

    googleStart: post(async (ready, request, origin) => {
      const { person = null } = await readBody(request, expected);
      const { url, cookies } = await beginGoogle(ready, origin, person);
      return json({ url }, { cookies });
    }),

    // A person is looking at this one, so it always ends on a page of the app.
    googleCallback: async (request) => {
      try {
        return goTo('/', await finishGoogle(context(), request));
      } catch (error) {
        if (!(error instanceof HttpError)) console.error('Sign-in with Google failed', error);
        return goTo(`/more?problem=${error instanceof HttpError ? error.code : 'server_error'}`);
      }
    },

    registerOptions: post(async (ready, request, origin) => {
      const { options, cookies } = await beginRegistration(ready, request, origin);
      return json(options, { cookies });
    }),

    registerVerify: post(async (ready, request, origin) => {
      const body = await readBody(request, passkeyResponse);
      return json({ ok: true }, { cookies: await finishRegistration(ready, request, origin, body as unknown as RegistrationResponseJSON) });
    }),

    loginOptions: post(async (ready, request, origin) => {
      const { person = null } = await readBody(request, expected);
      const { options, cookies } = await beginLogin(ready, origin, person);
      return json(options, { cookies });
    }),

    loginVerify: post(async (ready, request, origin) => {
      const body = await readBody(request, passkeyResponse);
      const { person, cookies } = await finishLogin(ready, request, origin, body as unknown as AuthenticationResponseJSON);
      return json({ ok: true, person }, { cookies });
    }),

    logout: post(async (ready, request, origin) => json({ ok: true }, { cookies: await endSession(ready, request, origin) })),

    sync: post(async (ready, request) => {
      const { person, cookies } = await requireSession(ready, request);
      const body = await readBody(request, syncRequestSchema);
      // Somebody else signed in on this phone. Their training must not take in what it holds.
      if (body.person !== person) throw new HttpError(401, 'signed_out', 'Sign in as the person whose training this is.');
      await dropDeadReports(ready.db);
      return json(await sync(ready.db, person, body), { cookies });
    }),

    reportState: (request) =>
      respond(async () => {
        const ready = context();
        const { person, cookies } = await requireSession(ready, request);
        return json({ link: await reportState(ready.db, person) }, { cookies });
      }),

    createReport: post(async (ready, request) => {
      const { person, cookies } = await requireSession(ready, request);
      return json(await createReport(ready.db, person, await readBody(request, newLinkSchema)), { cookies });
    }),

    cancelReport: post(async (ready, request) => {
      const { person, cookies } = await requireSession(ready, request);
      await cancelReport(ready.db, person);
      return json({ ok: true }, { cookies });
    }),

    // No sign-in here: whoever has the address may read.
    openReport: (request) =>
      respond(async () => {
        const text = await openReport(context().db, tokenOf(request));
        return text === null ? plain(DEAD_LINK, 404) : plain(text);
      }),

    // Without this, a program that only looks whether the page is there would use up an open.
    peekReport: (request) => respond(async () => plain('', (await hasReport(context().db, tokenOf(request))) ? 200 : 404)),
  };
}

export const handlers = createHandlers(readConfig, getDb);
