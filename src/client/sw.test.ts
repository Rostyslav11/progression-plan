import { beforeEach, describe, expect, it, vi } from 'vitest';

// Named indirectly: it is a plain script for browsers, which TypeScript will not import.
const WORKER = '../../public/sw.js';

const ORIGIN = 'https://app.example.com';

/** Enough of a browser for the service worker: a cache, a network and open pages. */
class FakeCache {
  entries = new Map<string, Response>();
  private url = (key: string | Request) => new URL(typeof key === 'string' ? key : key.url, ORIGIN).href;
  match = async (key: string | Request) => this.entries.get(this.url(key))?.clone();
  put = async (key: string | Request, value: Response) => void this.entries.set(this.url(key), value);
  delete = async (key: string | Request) => this.entries.delete(this.url(key));
  keys = async () => [...this.entries.keys()].map((url) => ({ url }) as Request);
  get paths() {
    return [...this.entries.keys()].map((url) => new URL(url).pathname);
  }
}

let shell: FakeCache;
let cacheNames: Map<string, FakeCache>;
let network: Map<string, string | Error>;
let pages: { postMessage: ReturnType<typeof vi.fn> }[];
let listeners: Map<string, (event: never) => void>;
let skipWaiting: ReturnType<typeof vi.fn>;

const page = (version: string) => `<html><link href="/_next/static/css/${version}.css"><script src="/_next/static/chunks/${version}.js"></script></html>`;

function publish(version: string) {
  network.set('/', page(version));
  network.set(`/_next/static/css/${version}.css`, 'a{src:url(../media/font-s.p.woff2)}');
  network.set(`/_next/static/chunks/${version}.js`, `run('${version}')`);
}

beforeEach(async () => {
  cacheNames = new Map();
  network = new Map<string, string | Error>([
    ['/_next/static/media/font-s.p.woff2', 'font'],
    ['/manifest.webmanifest', '{}'],
    ['/icons/icon-192.png', 'png'],
  ]);
  pages = [{ postMessage: vi.fn() }];
  listeners = new Map();
  skipWaiting = vi.fn();
  publish('v1');
  vi.stubGlobal('self', {
    location: { origin: ORIGIN },
    skipWaiting,
    clients: { claim: vi.fn(), matchAll: async () => pages },
    addEventListener: (type: string, listener: (event: never) => void) => listeners.set(type, listener),
  });
  vi.stubGlobal('caches', {
    open: async (name: string) => {
      if (!cacheNames.has(name)) cacheNames.set(name, new FakeCache());
      return cacheNames.get(name);
    },
    keys: async () => [...cacheNames.keys()],
    delete: async (name: string) => cacheNames.delete(name),
  });
  vi.stubGlobal('fetch', async (target: string | Request) => {
    const path = new URL(typeof target === 'string' ? target : target.url, ORIGIN).pathname;
    const body = network.get(path);
    if (body instanceof Error) throw body;
    return new Response(body ?? 'missing', { status: body === undefined ? 404 : 200, headers: { 'content-type': path === '/' ? 'text/html' : 'x/y' } });
  });
  vi.resetModules();
  await import(/* @vite-ignore */ WORKER);
});

/** Fires an event and waits for all the work it started. */
async function fire(type: string, props: object = {}) {
  const work: Promise<unknown>[] = [];
  let answer: Promise<Response> | undefined;
  const event = { waitUntil: (p: Promise<unknown>) => work.push(p), respondWith: (p: Promise<Response>) => (answer = p), ...props };
  listeners.get(type)!(event as never);
  const response = await answer;
  await Promise.all(work);
  return response;
}
const get = (path: string, props: object = {}) => fire('fetch', { request: { url: new URL(path, ORIGIN).href, method: 'GET', mode: 'cors', ...props } });
const openPage = (path: string) => get(path, { mode: 'navigate' });

async function install() {
  await fire('install');
  shell = cacheNames.get('shell-v1')!;
}

describe('service worker', () => {
  it('stores the page and all it needs, fonts inside styles too', async () => {
    await install();
    expect(shell.paths).toEqual(expect.arrayContaining(['/', '/_next/static/css/v1.css', '/_next/static/chunks/v1.js', '/_next/static/media/font-s.p.woff2', '/manifest.webmanifest']));
    expect(skipWaiting).toHaveBeenCalledOnce();
  });

  it('opens every screen without a connection', async () => {
    await install();
    for (const path of network.keys()) network.set(path, new Error('offline'));
    expect(await (await openPage('/progress'))!.text()).toBe(page('v1'));
    expect(await (await get('/_next/static/chunks/v1.js'))!.text()).toBe(`run('v1')`);
    expect(pages[0]!.postMessage).not.toHaveBeenCalled();
  });

  it('leaves data, reports, other sites and writes to the network', async () => {
    await install();
    expect(await get('/api/sync')).toBeUndefined();
    expect(await openPage('/r/some-report')).toBeUndefined();
    expect(await get('https://other.example/_next/static/x.js')).toBeUndefined();
    expect(await get('/', { method: 'POST' })).toBeUndefined();
    expect(await get('/robots.txt')).toBeUndefined();
    expect(shell.paths.some((path) => path.startsWith('/api'))).toBe(false);
  });

  it('opens the old version at once, then fetches the new one and says so', async () => {
    await install();
    publish('v2');
    expect(await (await openPage('/'))!.text()).toBe(page('v1'));
    expect(pages[0]!.postMessage).toHaveBeenCalledExactlyOnceWith({ type: 'update-ready' });
    expect(await (await openPage('/'))!.text()).toBe(page('v2'));
    expect(pages[0]!.postMessage).toHaveBeenCalledOnce();
  });

  it('keeps the previous version for pages still open, and drops the one before', async () => {
    await install();
    publish('v2');
    await openPage('/');
    expect(shell.paths).toContain('/_next/static/chunks/v1.js');
    publish('v3');
    await fire('message', { data: { type: 'check-for-update' } });
    expect(shell.paths).not.toContain('/_next/static/chunks/v1.js');
    expect(shell.paths).toEqual(expect.arrayContaining(['/_next/static/chunks/v2.js', '/_next/static/chunks/v3.js']));
  });

  it('stays on the old version when the new one arrives only in part', async () => {
    await install();
    publish('v2');
    network.delete('/_next/static/chunks/v2.js');
    await openPage('/');
    expect(await (await openPage('/'))!.text()).toBe(page('v1'));
    expect(pages[0]!.postMessage).not.toHaveBeenCalled();
  });

  it('asks the network when nothing is stored', async () => {
    expect(await (await openPage('/'))!.text()).toBe(page('v1'));
  });

  it('clears caches of an older format', async () => {
    cacheNames.set('shell-v0', new FakeCache());
    await install();
    await fire('activate');
    expect([...cacheNames.keys()]).toEqual(['shell-v1']);
  });

  it('ignores messages it does not know', async () => {
    await install();
    publish('v2');
    await fire('message', { data: null });
    expect(pages[0]!.postMessage).not.toHaveBeenCalled();
  });
});
