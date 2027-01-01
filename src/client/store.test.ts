import { openDB } from 'idb';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Change, SyncResponse } from '@/shared/records';
import { Store } from './store';

const open: Store[] = [];
let count = 0;

async function openStore(name = `store-${(count += 1)}`, now?: () => number) {
  const store = new Store(name, now);
  await store.open();
  open.push(store);
  return { store, name };
}
afterEach(() => open.splice(0).forEach((store) => store.close()));

const weight = (day: string, kg: number) => ({ day, kg });
const answer = (changes: Change[] = [], more: Partial<SyncResponse> = {}): SyncResponse => ({ cursor: 1, changes, more: false, rejected: [], ...more });

describe('Store', () => {
  it('keeps what was saved after the app is closed', async () => {
    const { store, name } = await openStore();
    await store.save('bodyweight', '2030-01-01', weight('2030-01-01', 70));
    await store.markOpened({ id: 'sam', email: 'sam@example.com' });
    store.close();

    const { store: again } = await openStore(name);
    expect(again.get('bodyweight', '2030-01-01')).toEqual(weight('2030-01-01', 70));
    expect([again.opened, again.person, again.email]).toEqual([true, 'sam', 'sam@example.com']);
    expect(again.summary()).toEqual({ waiting: 1, refused: 0, lastSynced: null });
  });

  it('refuses a value that is not allowed, and stores nothing', async () => {
    const { store } = await openStore();
    await expect(store.save('bodyweight', '2030-01-01', weight('2030-01-01', 7))).rejects.toThrow();
    expect(store.list('bodyweight')).toEqual([]);
  });

  it('hands out the same list until something in it changes', async () => {
    const { store } = await openStore();
    await store.save('bodyweight', '2030-01-01', weight('2030-01-01', 70));
    const list = store.list('bodyweight');
    await store.save('settings', 'app', { goalKg: 65 });
    expect(store.list('bodyweight')).toBe(list);
    await store.save('bodyweight', '2030-01-02', weight('2030-01-02', 71));
    expect(store.list('bodyweight')).toHaveLength(2);
  });

  it('tells screens about changes until they stop listening', async () => {
    const { store } = await openStore();
    const listener = vi.fn();
    const stop = store.subscribe(listener);
    await store.save('settings', 'app', { goalKg: 65 });
    expect(listener).toHaveBeenCalledOnce();
    stop();
    await store.save('settings', 'app', { goalKg: 66 });
    expect(listener).toHaveBeenCalledOnce();
  });

  it('hides a deleted entry but still tells the server', async () => {
    const { store } = await openStore();
    await store.save('bodyweight', '2030-01-01', weight('2030-01-01', 70));
    await store.remove('bodyweight', '2030-01-01');
    await store.remove('bodyweight', 'never-there');
    expect(store.get('bodyweight', '2030-01-01')).toBeNull();
    expect(store.list('bodyweight')).toEqual([]);
    expect(store.waiting()).toEqual([expect.objectContaining({ id: '2030-01-01', data: null, deleted: true })]);
  });

  it('dates each edit after the one before, even when the clock goes back', async () => {
    let clock = 5000;
    const { store } = await openStore(undefined, () => clock);
    await store.save('settings', 'app', { goalKg: 65 });
    clock = 1000;
    await store.save('settings', 'app', { goalKg: 66 });
    expect(store.waiting()[0]?.updatedAt).toBe(5001);
  });

  it('keeps two saves in the same moment apart', async () => {
    const { store } = await openStore(undefined, () => 1000);
    await Promise.all([store.save('settings', 'app', { goalKg: 65 }), store.save('settings', 'app', { goalKg: 66 })]);
    expect(store.get('settings', 'app')).toEqual({ goalKg: 66 });
    expect(store.waiting()[0]?.updatedAt).toBe(1001);
  });

  it('marks what the server took, refused, and what changed meanwhile', async () => {
    const { store, name } = await openStore();
    for (const day of ['2030-01-01', '2030-01-02', '2030-01-03']) await store.save('bodyweight', day, weight(day, 70));
    const sent = store.waiting();
    await store.save('bodyweight', '2030-01-03', weight('2030-01-03', 71));
    const { kind, id, updatedAt } = sent.find((change) => change.id === '2030-01-02')!;
    await store.applySync(sent, answer([], { cursor: 9, rejected: [{ kind, id, updatedAt, reason: 'no' }] }));

    expect(store.waiting().map((change) => change.id)).toEqual(['2030-01-03']);
    expect(store.summary()).toMatchObject({ waiting: 1, refused: 1, lastSynced: expect.any(Number) });
    expect(store.cursor).toBe(9);
    store.close();
    expect((await openStore(name)).store.cursor).toBe(9);
  });

  it('takes in newer values from the server but never over a newer edit here', async () => {
    const { store } = await openStore(undefined, () => 1000);
    await store.save('bodyweight', '2030-01-01', weight('2030-01-01', 70));
    await store.save('bodyweight', '2030-01-02', weight('2030-01-02', 70));
    const incoming = (id: string, updatedAt: number): Change => ({ kind: 'bodyweight', id, data: weight(id, 80), updatedAt, deleted: false });
    await store.applySync([], answer([incoming('2030-01-01', 2000), incoming('2030-01-02', 500), incoming('2030-01-03', 1)]));
    expect(store.list('bodyweight').map((entry) => entry.kg)).toEqual([80, 70, 80]);
    expect(store.waiting().map((change) => change.id)).toEqual(['2030-01-02']);
  });

  it('removes what another device deleted', async () => {
    const { store } = await openStore(undefined, () => 1000);
    await store.applySync([], answer([{ kind: 'bodyweight', id: '2030-01-01', data: weight('2030-01-01', 70), updatedAt: 1, deleted: false }]));
    await store.applySync([], answer([{ kind: 'bodyweight', id: '2030-01-01', data: null, updatedAt: 2, deleted: true }]));
    expect(store.list('bodyweight')).toEqual([]);
  });

  it('shows changes made in another tab', async () => {
    const { store, name } = await openStore();
    const { store: other } = await openStore(name);
    await store.save('settings', 'app', { goalKg: 65 });
    await vi.waitFor(() => expect(other.get('settings', 'app')).toEqual({ goalKg: 65 }));
  });

  it('leaves nothing behind after signing out', async () => {
    const { store, name } = await openStore();
    await store.save('settings', 'app', { goalKg: 65 });
    await store.markOpened({ id: 'sam', email: 'sam@example.com' });
    await store.clear();
    expect(store.list('settings')).toEqual([]);
    store.close();
    const { store: again } = await openStore(name);
    expect([again.opened, again.email, again.cursor, again.list('settings')]).toEqual([false, null, 0, []]);
  });

  it('belongs to the owner on a phone from before there were profiles', async () => {
    const { store, name } = await openStore();
    store.close();
    const old = await openDB(name);
    await old.put('meta', true, 'opened');
    old.close();
    const { store: again } = await openStore(name);
    expect([again.opened, again.person, again.email]).toEqual([true, 'owner', null]);
  });

  it('says so when it is used too early', async () => {
    await expect(new Store('early').save('settings', 'app', { goalKg: null })).rejects.toThrow('not open');
  });
});
