import { useSyncExternalStore } from 'react';
import { toAppPath, type AppPath } from '@/shared/paths';

const MOVED = 'app:moved';

/** Switches screens without asking the server, so it works offline. */
export function navigate(path: AppPath): void {
  if (path !== toAppPath(window.location.pathname)) window.history.pushState(null, '', path);
  window.scrollTo(0, 0);
  window.dispatchEvent(new Event(MOVED));
}

function subscribe(listener: () => void): () => void {
  window.addEventListener('popstate', listener);
  window.addEventListener(MOVED, listener);
  return () => {
    window.removeEventListener('popstate', listener);
    window.removeEventListener(MOVED, listener);
  };
}

export function usePath(): AppPath {
  return useSyncExternalStore(
    subscribe,
    () => toAppPath(window.location.pathname),
    () => '/' as const,
  );
}
