// @ts-check
/// <reference lib="webworker" />

/**
 * Lets the app open without a connection. Every screen is the same static page, so one
 * cached copy of it, with its scripts, styles and fonts, is enough. Training data never
 * passes through here: it lives in the phone's database and behind /api, which this file
 * leaves alone.
 */
const sw = /** @type {ServiceWorkerGlobalScope} */ (/** @type {unknown} */ (self));

const CACHE = 'shell-v1';
const SHELL = '/';
const STATIC = '/_next/static/';
const FILES = ['/manifest.webmanifest', '/icons/icon-192.png', '/apple-icon.png'];

/** Finds every script, style and font the page names. */
function assetsIn(/** @type {string} */ html) {
  return [...new Set(html.match(/\/_next\/static\/[^"'\\\s?<>]+?\.(?:js|css|woff2)/g) ?? [])];
}

/** Finds the fonts a stylesheet names. Their addresses are relative to the stylesheet. */
function fontsIn(/** @type {string} */ css, /** @type {string} */ url) {
  const base = new URL(url, sw.location.origin);
  return [...css.matchAll(/url\(["']?([^"')]+\.woff2)["']?\)/g)].map(([, font]) => new URL(font, base).pathname);
}

async function store(/** @type {Cache} */ cache, /** @type {string} */ url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  await cache.put(url, response.clone());
  return response;
}

/**
 * Fetches the newest page and everything it needs, and only then swaps it in, so a
 * connection lost halfway leaves the old version whole. Returns true when it was new.
 */
async function refreshShell() {
  const response = await fetch(SHELL, { cache: 'no-store' });
  const isPage = response.headers.get('content-type')?.includes('text/html');
  // A redirect means a sign-in wall in front of the site, not the app.
  if (!response.ok || response.redirected || !isPage) throw new Error('The app page is not available');

  const cache = await caches.open(CACHE);
  const html = await response.clone().text();
  const old = await cache.match(SHELL).then((found) => found?.text());
  if (old === html) return false;

  const wanted = new Set(assetsIn(html));
  for (const url of wanted) {
    const asset = (await cache.match(url)) ?? (await store(cache, url));
    // Sets take in new members while they are being walked, so fonts are fetched too.
    if (url.endsWith('.css')) fontsIn(await asset.clone().text(), url).forEach((font) => wanted.add(font));
  }
  await Promise.all(FILES.map((url) => store(cache, url).catch(() => undefined)));
  await cache.put(SHELL, response);

  // Pages still open on the previous version keep its files until the next change.
  const keep = new Set([...wanted, ...assetsIn(old ?? '')]);
  for (const request of await cache.keys()) {
    const { pathname } = new URL(request.url);
    if (pathname.startsWith(STATIC) && !keep.has(pathname) && !pathname.endsWith('.woff2')) await cache.delete(request);
  }
  return old !== undefined;
}

/** Looks for a new version and tells open pages when there is one. */
async function checkForUpdate() {
  const isNew = await refreshShell().catch(() => false);
  if (!isNew) return;
  for (const client of await sw.clients.matchAll({ type: 'window' })) client.postMessage({ type: 'update-ready' });
}

async function openShell(/** @type {FetchEvent} */ event) {
  const cached = await caches.open(CACHE).then((cache) => cache.match(SHELL));
  if (!cached) return fetch(event.request);
  event.waitUntil(checkForUpdate());
  return cached;
}

async function cacheFirst(/** @type {Request} */ request) {
  const cache = await caches.open(CACHE);
  return (await cache.match(request)) ?? fetch(request);
}

sw.addEventListener('install', (event) => {
  event.waitUntil(refreshShell().then(() => sw.skipWaiting()));
});

sw.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name))))
      .then(() => sw.clients.claim()),
  );
});

sw.addEventListener('message', (event) => {
  if (event.data?.type === 'check-for-update') event.waitUntil(checkForUpdate());
});

sw.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== sw.location.origin || url.pathname.startsWith('/api/')) return;
  // Shared reports are read outside the app and must always come from the server.
  if (url.pathname.startsWith('/r/')) return;
  if (request.mode === 'navigate') event.respondWith(openShell(event));
  else if (url.pathname.startsWith(STATIC) || FILES.includes(url.pathname)) event.respondWith(cacheFirst(request));
});
