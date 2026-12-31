import { createContext, useContext, useSyncExternalStore } from 'react';
import { localDay } from '@/shared/dates';
import type { RecordData, RecordKind } from '@/shared/records';
import { Store, type StoreSummary } from './store';
import type { Syncer, SyncState } from './syncer';

export type Services = { store: Store; syncer: Syncer };

export const ServicesContext = createContext<Services | null>(null);

export function useServices(): Services {
  const services = useContext(ServicesContext);
  if (!services) throw new Error('This screen has to be inside ServicesContext');
  return services;
}

export function useRecords<K extends RecordKind>(kind: K): readonly RecordData<K>[] {
  const { store } = useServices();
  const read = () => store.list(kind);
  return useSyncExternalStore(store.subscribe, read, read);
}

export function useSummary(): StoreSummary {
  const { store } = useServices();
  return useSyncExternalStore(store.subscribe, store.summary, store.summary);
}

export function useSyncState(): SyncState {
  const { syncer } = useServices();
  return useSyncExternalStore(syncer.subscribe, syncer.state, syncer.state);
}

function onClock(listener: () => void): () => void {
  const timer = setInterval(listener, 60_000);
  document.addEventListener('visibilitychange', listener);
  return () => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', listener);
  };
}

/** Today's date, also after the app was left open past midnight. */
export const useToday = (): string => useSyncExternalStore(onClock, () => localDay(), () => localDay());
