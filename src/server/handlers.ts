import type { AuthenticationResponseJSON, RegistrationResponseJSON } from '@simplewebauthn/server';
import { z } from 'zod';
import { syncRequestSchema } from '@/shared/records';
import { LINK_MINUTES, newLinkSchema } from '@/shared/report-link';
import {
  beginLogin,
  beginRegistration,
  endSession,
  finishLogin,
  finishRegistration,
  hasPasskey,
  readSession,
  requireSession,
  type Context,
} from './auth';
import { missingSettings, readConfig, type Config } from './config';
import { getDb, type Db } from './db';
import { HttpError, json, plain, readBody, requireOwnOrigin, respond } from './http';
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
        const missing = missingSettings(getConfig());
        if (missing.length > 0) return json({ missing, hasPasskey: false, signedIn: false });
        const ready = context();
        const session = await readSession(ready, request);
        return json(
          { missing, hasPasskey: await hasPasskey(ready), signedIn: session !== null },
          { cookies: session?.cookies },
        );
      }),

    registerOptions: post(async (ready, request, origin) => {
      const { setupCode } = await readBody(request, z.object({ setupCode: z.string().max(500).nullable() }));
      const { options, cookies } = await beginRegistration(ready, request, origin, setupCode);
      return json(options, { cookies });
    }),

    registerVerify: post(async (ready, request, origin) => {
      const body = await readBody(request, passkeyResponse);
      return json({ ok: true }, { cookies: await finishRegistration(ready, request, origin, body as unknown as RegistrationResponseJSON) });
    }),

    loginOptions: post(async (ready, _request, origin) => {
      const { options, cookies } = await beginLogin(ready, origin);
      return json(options, { cookies });
    }),

    loginVerify: post(async (ready, request, origin) => {
      const body = await readBody(request, passkeyResponse);
      return json({ ok: true }, { cookies: await finishLogin(ready, request, origin, body as unknown as AuthenticationResponseJSON) });
    }),

    logout: post(async (ready, request, origin) => json({ ok: true }, { cookies: await endSession(ready, request, origin) })),

    sync: post(async (ready, request) => {
      const { person, cookies } = await requireSession(ready, request);
      await dropDeadReports(ready.db);
      return json(await sync(ready.db, person, await readBody(request, syncRequestSchema)), { cookies });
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
