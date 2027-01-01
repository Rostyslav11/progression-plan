// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SyncRequest, SyncResponse } from '@/shared/records';
import { ApiError } from './api';
import { Store } from './store';
import { Syncer } from './syncer';

let store: Store;
let count = 0;
beforeEach(async () => {
  store = new Store(`sync-${(count += 1)}`);
  await store.open();
});
afterEach(() => {
  store.close();
  vi.useRealTimers();
});

const weigh = (day: string, kg = 70) => store.save('bodyweight', day, { day, kg });

/** A server that takes everything. */
function server(answer: Partial<SyncResponse>[] = []) {
  return vi.fn(async (request: SyncRequest): Promise<SyncResponse> => ({
    cursor: request.cursor + 1,
    changes: [],
    more: false,
    rejected: [],
    ...answer.shift(),
  }));
}

describe('Syncer', () => {
  it('sends what is waiting and then has nothing left', async () => {
    await weigh('2030-01-01');
    const send = server();
    const syncer = new Syncer(store, send);
    await syncer.sync();
    expect(send).toHaveBeenCalledExactlyOnceWith({ person: 'owner', cursor: 0, changes: [expect.objectContaining({ id: '2030-01-01' })] });
    expect(store.summary().waiting).toBe(0);
    expect(syncer.state()).toEqual({ busy: false, problem: null });
  });

  it('says whose training the phone holds', async () => {
    await store.markOpened({ id: 'sam', email: null });
    const send = server();
    await new Syncer(store, send).sync();
    expect(send.mock.calls[0]?.[0].person).toBe('sam');
  });

  it('keeps asking while the server has more', async () => {
    const send = server([{ more: true }, { more: true }]);
    await new Syncer(store, send).sync();
    expect(send.mock.calls.map(([request]) => request.cursor)).toEqual([0, 1, 2]);
  });

  it('sends an entry that was saved while it was busy', async () => {
    await weigh('2030-01-01');
    const send = server();
    send.mockImplementationOnce(async () => {
      await weigh('2030-01-02');
      return { cursor: 1, changes: [], more: false, rejected: [] };
    });
    await new Syncer(store, send).sync();
    expect(send).toHaveBeenCalledTimes(2);
    expect(store.summary().waiting).toBe(0);
  });

  it('runs once more when asked during a run, never two at a time', async () => {
    const send = server();
    const syncer = new Syncer(store, send);
    await Promise.all([syncer.sync(), syncer.sync(), syncer.sync()]);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('keeps entries and names the problem when it cannot sync', async () => {
    await weigh('2030-01-01');
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    for (const [error, problem] of [
      [new ApiError('offline', ''), 'offline'],
      [new ApiError('signed_out', ''), 'signed_out'],
      [new ApiError('server_error', ''), 'server'],
      [new Error('bug'), 'server'],
    ] as const) {
      const syncer = new Syncer(store, () => Promise.reject(error));
      await syncer.sync();
      expect(syncer.state()).toEqual({ busy: false, problem });
      expect(store.summary().waiting).toBe(1);
      syncer.start()();
    }
    expect(log).toHaveBeenCalled();
  });

  it('tries again by itself after a failure', async () => {
    await weigh('2030-01-01');
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const send = server();
    send.mockRejectedValueOnce(new ApiError('offline', ''));
    await new Syncer(store, send).sync();
    vi.advanceTimersByTime(30_000);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('syncs at the start, after a save, and when the connection or the app comes back', async () => {
    const send = server();
    const syncer = new Syncer(store, send);
    const states: boolean[] = [];
    syncer.subscribe(() => states.push(syncer.state().busy));
    const stop = syncer.start();
    await vi.waitFor(() => expect(syncer.state().busy).toBe(false));
    expect(send).toHaveBeenCalledTimes(1);
    await weigh('2030-01-01');
    await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(2), 2000);
    await vi.waitFor(() => expect(syncer.state().busy).toBe(false));
    window.dispatchEvent(new Event('online'));
    await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(3));
    await vi.waitFor(() => expect(syncer.state().busy).toBe(false));
    document.dispatchEvent(new Event('visibilitychange'));
    await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(4));
    stop();
    window.dispatchEvent(new Event('online'));
    expect(send).toHaveBeenCalledTimes(4);
    expect(states).toContain(true);
  });
});
