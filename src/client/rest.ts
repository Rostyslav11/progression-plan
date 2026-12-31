import { useSyncExternalStore } from 'react';
import type { Exercise } from '@/shared/records';

/**
 * The rest between sets. Only the moment it ends is kept, on the phone itself, so the
 * clock is right after the screen was locked or the app was closed.
 */
const KEY = 'rest-until';
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((listener) => listener());

/** Seconds. Lifts with the body as load are the heavy ones. */
export const restAfter = (exercise: Exercise): number => (exercise.measure !== 'weight' ? 90 : exercise.bodyweight ? 180 : 120);

export function startRest(seconds: number): void {
  localStorage.setItem(KEY, String(Date.now() + seconds * 1000));
  tell();
}

export function skipRest(): void {
  localStorage.removeItem(KEY);
  tell();
}

/** Whole seconds left, 0 when there is no rest. */
export function restLeft(): number {
  const until = Number(localStorage.getItem(KEY) ?? 0);
  return Math.max(0, Math.ceil((until - Date.now()) / 1000));
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const timer = setInterval(listener, 250);
  return () => {
    listeners.delete(listener);
    clearInterval(timer);
  };
}

export const useRest = (): number => useSyncExternalStore(subscribe, restLeft, () => 0);
