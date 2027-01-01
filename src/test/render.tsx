import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { vi } from 'vitest';
import type { SyncRequest, SyncResponse } from '@/shared/records';
import type { Status } from '@/client/api';
import { ServicesContext } from '@/client/services';
import { Store } from '@/client/store';
import { Syncer } from '@/client/syncer';
import { localDay } from '@/shared/dates';
import { sampleItems } from './sample';

let count = 0;

/** Shows a screen with a real, empty store and a server that takes everything. */
export async function renderScreen(screen: ReactNode, prepare?: (store: Store) => Promise<void>) {
  const store = new Store(`screen-${(count += 1)}-${Math.random()}`);
  await store.open();
  await prepare?.(store);
  const send = vi.fn(
    async (request: SyncRequest): Promise<SyncResponse> => ({ cursor: request.cursor + 1, changes: [], more: false, rejected: [] }),
  );
  const syncer = new Syncer(store, send);
  render(<ServicesContext value={{ store, syncer }}>{screen}</ServicesContext>);
  return { store, syncer, send };
}

/** Shows a screen at an address, with the made-up training already on the phone. */
export function renderTrained(screen: ReactNode, path = '/', prepare?: (store: Store) => Promise<void>) {
  window.history.replaceState(null, '', path);
  return renderScreen(screen, async (store) => {
    await store.saveMany(sampleItems(localDay()));
    await prepare?.(store);
  });
}

/** What a server with everything set up says to a stranger, with `more` changed. */
export const statusOf = (more: Partial<Status> = {}): Status => ({ missing: [], google: true, hasPasskey: false, signedIn: false, person: null, ...more });

/** Where the app is now. */
export const here = () => window.location.pathname + window.location.search;

/** jsdom has no media queries. `matching` lists the ones that are true. */
export function stubMedia(...matching: string[]) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: matching.includes(query),
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}
