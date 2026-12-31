import { useSyncExternalStore } from 'react';
import type { Day } from '@/shared/dates';
import type { Entry, Plan } from '@/shared/records';
import { onMoved } from './router';

/** What was just taken out of a workout, so that a slip can be undone. */
export type Removed = {
  day: Day;
  entry: Entry;
  /** Where it stood in the list. */
  index: number;
  name: string;
  /** The plan as it was, once the exercise was taken out of that too. */
  planBefore?: Plan;
};

let removed: Removed | null = null;
let stopWaiting = () => {};
const listeners = new Set<() => void>();

function set(next: Removed | null): void {
  stopWaiting();
  removed = next;
  // It stays on offer until another screen opens.
  stopWaiting = next ? onMoved(() => set(null)) : () => {};
  listeners.forEach((listener) => listener());
}

/** Call this once the right screen is open: moving on takes the offer away. */
export const offerUndo = (what: Removed): void => set(what);
export const forgetRemoved = (): void => set(null);

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const useRemoved = (): Removed | null =>
  useSyncExternalStore(
    subscribe,
    () => removed,
    () => null,
  );
