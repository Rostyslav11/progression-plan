import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { vi } from 'vitest';
import type { SyncRequest, SyncResponse } from '@/shared/records';
import { ServicesContext } from '@/client/services';
import { Store } from '@/client/store';
import { Syncer } from '@/client/syncer';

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

/** jsdom has no media queries. `matching` lists the ones that are true. */
export function stubMedia(...matching: string[]) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: matching.includes(query),
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}
