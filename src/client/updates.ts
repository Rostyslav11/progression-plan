import { useSyncExternalStore } from 'react';

const CHECK_EVERY_MS = 60 * 60_000;

let ready = false;
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** True once a newer version of the app is on the phone and a reload would open it. */
export const useUpdateReady = (): boolean => useSyncExternalStore(subscribe, () => ready, () => false);

/** Sets up offline opening, and looks for a new version when the app comes back after an hour. */
export function startUpdates(container: ServiceWorkerContainer, now: () => number = Date.now): () => void {
  let checked = now();
  const onMessage = (event: MessageEvent) => {
    if (event.data?.type !== 'update-ready') return;
    ready = true;
    for (const listener of listeners) listener();
  };
  const onVisible = () => {
    if (document.visibilityState !== 'visible' || now() - checked < CHECK_EVERY_MS) return;
    checked = now();
    container.controller?.postMessage({ type: 'check-for-update' });
  };
  container.addEventListener('message', onMessage);
  document.addEventListener('visibilitychange', onVisible);
  container
    .register('/sw.js', { updateViaCache: 'none' })
    .catch((error) => console.error('The app will not open offline', error));
  return () => {
    container.removeEventListener('message', onMessage);
    document.removeEventListener('visibilitychange', onVisible);
  };
}
