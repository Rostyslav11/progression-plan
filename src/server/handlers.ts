import type { AuthenticationResponseJSON, RegistrationResponseJSON } from '@simplewebauthn/server';
import { z } from 'zod';
import { syncRequestSchema } from '@/shared/records';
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
import { HttpError, json, readBody, requireOwnOrigin, respond } from './http';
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
  'status' | 'registerOptions' | 'registerVerify' | 'loginOptions' | 'loginVerify' | 'logout' | 'sync',
  Handler
>;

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
      const { cookies } = await requireSession(ready, request);
      return json(await sync(ready.db, await readBody(request, syncRequestSchema)), { cookies });
    }),
  };
}

export const handlers = createHandlers(readConfig, getDb);
