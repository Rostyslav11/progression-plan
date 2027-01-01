import { createServer, type Server } from 'node:http';
import { FakeGoogle, GOOGLE } from '../src/test/google';

/** Where the stand-in for Google listens. The app gets this address as GOOGLE_STAND_IN. */
export const GOOGLE_URL = 'http://localhost:3101';

const ACCOUNTS = [
  { sub: '1', email: 'owner@example.com' },
  { sub: '2', email: 'sam@example.com' },
];

/** A page to pick an account on, and the address the app trades its code at. */
export async function startGoogle(): Promise<Server> {
  const google = new FakeGoogle({ ...GOOGLE, issuers: [GOOGLE_URL] });
  const server = createServer(async (request, response) => {
    if (request.method === 'POST') {
      let body = '';
      for await (const chunk of request) body += chunk;
      const answer = google.trade(new URLSearchParams(body));
      response.writeHead(answer.status, { 'Content-Type': 'application/json' }).end(await answer.text());
      return;
    }
    const url = new URL(request.url ?? '/', GOOGLE_URL);
    const link = ({ email, sub }: (typeof ACCOUNTS)[number]) => `<p><a href="${google.pick(url.href, { email, sub }).replaceAll('&', '&amp;')}">${email}</a></p>`;
    response.writeHead(200, { 'Content-Type': 'text/html' }).end(url.pathname === '/auth' ? ACCOUNTS.map(link).join('') : '');
  });
  await new Promise<void>((resolve) => server.listen(Number(new URL(GOOGLE_URL).port), resolve));
  return server;
}
