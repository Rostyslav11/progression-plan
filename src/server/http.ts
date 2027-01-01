import type { z } from 'zod';

/** An answer to send as is. Handlers throw it to stop early. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export function json(body: unknown, init: { status?: number; cookies?: string[] } = {}): Response {
  const headers = new Headers({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  for (const cookie of init.cookies ?? []) headers.append('Set-Cookie', cookie);
  return new Response(JSON.stringify(body), { status: init.status ?? 200, headers });
}

/** Plain text for whoever has the address, never kept by a browser or a cache on the way. */
export function plain(text: string, status = 200): Response {
  return new Response(text, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
}

/** Sends the browser on to a page of the app. */
export function goTo(path: string, cookies: string[] = []): Response {
  const headers = new Headers({ Location: path, 'Cache-Control': 'no-store' });
  for (const cookie of cookies) headers.append('Set-Cookie', cookie);
  return new Response(null, { status: 303, headers });
}

/** Turns thrown errors into answers. Unknown ones are logged and never described to the caller. */
export async function respond(run: () => Promise<Response>): Promise<Response> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof HttpError) return json({ error: error.code, message: error.message }, { status: error.status });
    console.error('Request failed', error);
    return json({ error: 'server_error', message: 'Something went wrong on the server.' }, { status: 500 });
  }
}

/** Refuses a request sent by another site. Browsers always add Origin to a POST. */
export function requireOwnOrigin(request: Request, origins: string[]): string {
  const origin = request.headers.get('origin');
  if (!origin || !origins.includes(origin)) {
    throw new HttpError(403, 'wrong_origin', 'This request did not come from the app.');
  }
  return origin;
}

const MAX_BODY = 2_000_000;

export async function readBody<T>(request: Request, schema: z.ZodType<T>): Promise<T> {
  const text = await request.text();
  if (text.length > MAX_BODY) throw new HttpError(413, 'too_large', 'That is too much data for one request.');
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new HttpError(400, 'bad_request', 'The request is not valid JSON.');
  }
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw new HttpError(400, 'bad_request', 'The request is not in the expected shape.');
  return parsed.data;
}

export function readCookie(request: Request, name: string): string | null {
  for (const part of (request.headers.get('cookie') ?? '').split(';')) {
    const [key, ...value] = part.trim().split('=');
    if (key === name) return value.join('=') || null;
  }
  return null;
}

/** Cookies are out of reach of page scripts and are never sent by other sites' requests. */
export function cookie(name: string, value: string, options: { maxAge: number; secure: boolean }): string {
  return `${name}=${value}; Path=/; Max-Age=${options.maxAge}; HttpOnly; SameSite=Lax${options.secure ? '; Secure' : ''}`;
}
