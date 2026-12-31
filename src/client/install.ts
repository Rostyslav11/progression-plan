import { useSyncExternalStore } from 'react';

const QUERY = '(display-mode: standalone)';

function subscribe(listener: () => void): () => void {
  const query = window.matchMedia(QUERY);
  query.addEventListener('change', listener);
  return () => query.removeEventListener('change', listener);
}

const isInstalled = () =>
  window.matchMedia(QUERY).matches || ('standalone' in navigator && navigator.standalone === true);

/** True when the app was opened from its own icon and not in a browser tab. */
export const useInstalled = (): boolean => useSyncExternalStore(subscribe, isInstalled, () => true);
