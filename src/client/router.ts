import { useSyncExternalStore } from 'react';
import { toAppPath, type AppPath, type Route } from '@/shared/paths';

const MOVED = 'app:moved';
const here = () => window.location.pathname + window.location.search;

/** Marks addresses we added ourselves, so going back never leaves the app. */
const OURS = { inApp: true };

type Options = {
  /** Takes the place of the current screen, so "back" skips it. */
  replace?: boolean;
};

/** Switches screens without asking the server, so it works offline. */
export function navigate(to: Route, { replace = false }: Options = {}): void {
  if (replace) window.history.replaceState(window.history.state, '', to);
  else if (to !== here()) window.history.pushState(OURS, '', to);
  window.scrollTo(0, 0);
  window.dispatchEvent(new Event(MOVED));
}

/** One screen back, or to `fallback` when the app was opened right here. */
export function goBack(fallback: Route): void {
  if ((window.history.state as typeof OURS | null)?.inApp) window.history.back();
  else navigate(fallback, { replace: true });
}

/** Calls back whenever another screen opens. */
export function onMoved(listener: () => void): () => void {
  window.addEventListener('popstate', listener);
  window.addEventListener(MOVED, listener);
  return () => {
    window.removeEventListener('popstate', listener);
    window.removeEventListener(MOVED, listener);
  };
}

export function usePath(): AppPath {
  return useSyncExternalStore(
    onMoved,
    () => toAppPath(window.location.pathname),
    () => '/' as const,
  );
}

/** One value from the address, such as the day on screen. */
export function useQuery(name: string): string | null {
  return useSyncExternalStore(
    onMoved,
    () => new URLSearchParams(window.location.search).get(name),
    () => null,
  );
}
