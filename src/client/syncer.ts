import type { SyncRequest, SyncResponse } from '@/shared/records';
import { ApiError } from './api';
import type { Store } from './store';

export type SyncProblem = 'offline' | 'signed_out' | 'server';
export type SyncState = { busy: boolean; problem: SyncProblem | null };

const AFTER_SAVE_MS = 800;
const RETRY_MS = 30_000;

/** Keeps the phone and the server the same, whenever there is a connection. */
export class Syncer {
  private current: SyncState = { busy: false, problem: null };
  private running: Promise<void> | undefined;
  private again = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private listeners = new Set<() => void>();

  constructor(
    private readonly store: Store,
    private readonly send: (request: SyncRequest) => Promise<SyncResponse>,
  ) {}

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  state = (): SyncState => this.current;

  private set(next: Partial<SyncState>): void {
    this.current = { ...this.current, ...next };
    for (const listener of this.listeners) listener();
  }

  /** Never throws: a failed sync is a normal day at the gym. The problem is in `state`. */
  sync = (): Promise<void> => {
    if (this.running) {
      this.again = true;
      return this.running;
    }
    clearTimeout(this.timer);
    this.running = this.run().finally(() => {
      this.running = undefined;
    });
    return this.running;
  };

  private async run(): Promise<void> {
    this.set({ busy: true });
    let problem: SyncProblem | null = null;
    try {
      let more: boolean;
      do {
        this.again = false;
        const changes = this.store.waiting();
        const response = await this.send({ person: this.store.person, cursor: this.store.cursor, changes });
        await this.store.applySync(changes, response);
        more = response.more || this.store.waiting().length > 0;
      } while (more || this.again);
    } catch (error) {
      problem = problemOf(error);
    }
    this.set({ busy: false, problem });
    if (problem && problem !== 'signed_out' && this.store.summary().waiting > 0) this.soon(RETRY_MS);
  }

  private soon(delay: number): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.sync(), delay);
  }

  /** Starts syncing on its own: now, after each save, and each time the app comes back. */
  start(): () => void {
    let waiting = this.store.summary().waiting;
    const unsubscribe = this.store.subscribe(() => {
      const next = this.store.summary().waiting;
      if (next > 0 && next >= waiting && !this.running) this.soon(AFTER_SAVE_MS);
      waiting = next;
    });
    const back = () => {
      if (document.visibilityState === 'visible') void this.sync();
    };
    window.addEventListener('online', back);
    document.addEventListener('visibilitychange', back);
    void this.sync();
    return () => {
      unsubscribe();
      clearTimeout(this.timer);
      window.removeEventListener('online', back);
      document.removeEventListener('visibilitychange', back);
    };
  }
}

function problemOf(error: unknown): SyncProblem {
  if (error instanceof ApiError && error.code === 'offline') return 'offline';
  if (error instanceof ApiError && error.code === 'signed_out') return 'signed_out';
  if (!(error instanceof ApiError)) console.error('Sync failed', error);
  return 'server';
}
