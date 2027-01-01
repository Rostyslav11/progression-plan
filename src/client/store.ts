import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import {
  MAX_CHANGES,
  RECORD_SCHEMAS,
  isRecordKind,
  type Change,
  type RecordData,
  type RecordKind,
  type Rejected,
  type SyncResponse,
} from '@/shared/records';
import { OWNER } from '@/shared/people';
import type { Person } from './api';

/** Where a record stands with the server. Kept as numbers because they are indexed. */
const SYNCED = 0;
const WAITING = 1;
const REFUSED = 2;

type StoredRecord = Change & { state: number };

type Meta = {
  /** The last server number this phone has seen. */
  cursor: number;
  /** When the server last answered, in milliseconds. */
  lastSynced: number;
  /** Set once somebody has signed in here, so the app can open without a connection. */
  opened: boolean;
  /** Whose training this is. Missing on a phone from before there were profiles: the owner's. */
  person: string;
  email: string | null;
};

interface Schema extends DBSchema {
  records: { key: [string, string]; value: StoredRecord; indexes: { state: number } };
  meta: { key: string; value: unknown };
}

export type StoreSummary = { waiting: number; refused: number; lastSynced: number | null };

const EMPTY: readonly never[] = [];

/**
 * The phone's own copy of everything. Screens read from memory, every write goes to the
 * phone's database first, and only then does the server hear about it. Nothing here
 * needs a connection.
 */
export class Store {
  private db: IDBPDatabase<Schema> | undefined;
  private records = new Map<string, StoredRecord>();
  private lists = new Map<string, readonly unknown[]>();
  private summaryCache: StoreSummary | undefined;
  private meta: Partial<Meta> = {};
  private listeners = new Set<() => void>();
  private lastEdit = 0;
  private queue: Promise<unknown> = Promise.resolve();
  private channel: BroadcastChannel | undefined;

  constructor(
    private readonly name = 'progression',
    private readonly now: () => number = Date.now,
  ) {}

  async open(): Promise<void> {
    this.db = await openDB<Schema>(this.name, 1, {
      upgrade(db) {
        db.createObjectStore('records', { keyPath: ['kind', 'id'] }).createIndex('state', 'state');
        db.createObjectStore('meta');
      },
    });
    await this.load();
    if (typeof BroadcastChannel !== 'undefined') {
      // Another tab changed the database: read it again, or this one shows old numbers.
      this.channel = new BroadcastChannel(this.name);
      this.channel.onmessage = () => void this.load().then(() => this.notify());
    }
  }

  close(): void {
    this.channel?.close();
    this.db?.close();
  }

  private get database(): IDBPDatabase<Schema> {
    if (!this.db) throw new Error('The store is not open yet');
    return this.db;
  }

  private async load(): Promise<void> {
    const tx = this.database.transaction(['records', 'meta']);
    const [records, keys, values] = await Promise.all([
      tx.objectStore('records').getAll(),
      tx.objectStore('meta').getAllKeys(),
      tx.objectStore('meta').getAll(),
      tx.done,
    ]);
    this.records = new Map(records.map((record) => [keyOf(record.kind, record.id), record]));
    this.meta = Object.fromEntries(keys.map((key, index) => [key, values[index]]));
    this.lists.clear();
    this.summaryCache = undefined;
  }

  // ---------------------------------------------------------------- reading

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private notify(): void {
    for (const listener of this.listeners) listener();
  }

  /** The same array comes back until something of this kind changes, as React expects. */
  list<K extends RecordKind>(kind: K): readonly RecordData<K>[] {
    let list = this.lists.get(kind);
    if (!list) {
      const found = [...this.records.values()].filter((record) => record.kind === kind && !record.deleted);
      list = found.length ? found.map((record) => record.data) : EMPTY;
      this.lists.set(kind, list);
    }
    return list as readonly RecordData<K>[];
  }

  get<K extends RecordKind>(kind: K, id: string): RecordData<K> | null {
    const record = this.records.get(keyOf(kind, id));
    return record && !record.deleted ? (record.data as RecordData<K>) : null;
  }

  summary = (): StoreSummary => {
    if (!this.summaryCache) {
      let waiting = 0;
      let refused = 0;
      for (const { state } of this.records.values()) {
        if (state === WAITING) waiting += 1;
        if (state === REFUSED) refused += 1;
      }
      this.summaryCache = { waiting, refused, lastSynced: this.meta.lastSynced ?? null };
    }
    return this.summaryCache;
  };

  /** Everything on this phone, for a backup file. */
  all(): { kind: RecordKind; id: string; data: unknown }[] {
    return [...this.records.values()]
      .filter((record) => !record.deleted && isRecordKind(record.kind))
      .map(({ kind, id, data }) => ({ kind: kind as RecordKind, id, data }));
  }

  get cursor(): number {
    return this.meta.cursor ?? 0;
  }

  get opened(): boolean {
    return this.meta.opened ?? false;
  }

  get person(): string {
    return this.meta.person ?? OWNER;
  }

  get email(): string | null {
    return this.meta.email ?? null;
  }

  // ---------------------------------------------------------------- writing

  /** Resolves once the phone itself has it. Throws if the value is not allowed or cannot be stored. */
  async save<K extends RecordKind>(kind: K, id: string, data: RecordData<K>): Promise<void> {
    await this.write(kind, id, RECORD_SCHEMAS[kind].parse(data), false);
  }

  /**
   * Changes a record starting from its newest version. Two quick changes wait for each
   * other, so the second never overwrites the first.
   */
  update<K extends RecordKind>(kind: K, id: string, edit: (current: RecordData<K> | null) => RecordData<K>): Promise<void> {
    const run = this.queue.then(() => this.save(kind, id, edit(this.get(kind, id))));
    this.queue = run.catch(() => {});
    return run;
  }

  /** Stores many records at once: all of them, or none if one is not allowed. */
  async saveMany(items: readonly { kind: RecordKind; id: string; data: unknown }[]): Promise<void> {
    const records = items.map(({ kind, id, data }) => this.stamp(kind, id, RECORD_SCHEMAS[kind].parse(data), false));
    const tx = this.database.transaction('records', 'readwrite');
    await Promise.all([...records.map((record) => tx.store.put(record)), tx.done]);
    for (const record of records) this.records.set(keyOf(record.kind, record.id), record);
    this.changed(new Set(records.map((record) => record.kind)));
  }

  /** Deleted records stay as empty markers, or another device would bring them back. */
  async remove(kind: RecordKind, id: string): Promise<void> {
    if (this.records.has(keyOf(kind, id))) await this.write(kind, id, null, true);
  }

  private stamp(kind: RecordKind, id: string, data: unknown, deleted: boolean): StoredRecord {
    const previous = this.records.get(keyOf(kind, id));
    // Always later than the version it replaces, even if the phone's clock was set back or
    // two taps land in the same millisecond. The server drops the second of two equal dates.
    const updatedAt = Math.max(this.now(), (previous?.updatedAt ?? 0) + 1, this.lastEdit + 1);
    this.lastEdit = updatedAt;
    return { kind, id, data, updatedAt, deleted, state: WAITING };
  }

  private async write(kind: RecordKind, id: string, data: unknown, deleted: boolean): Promise<void> {
    const record = this.stamp(kind, id, data, deleted);
    await this.database.put('records', record);
    this.records.set(keyOf(kind, id), record);
    this.changed([kind]);
  }

  /** From now on the app opens without asking who it is. */
  async markOpened({ id, email }: Person): Promise<void> {
    const opened = { opened: true, person: id, email };
    const tx = this.database.transaction('meta', 'readwrite');
    await Promise.all([...Object.entries(opened).map(([key, value]) => tx.store.put(value, key)), tx.done]);
    this.meta = { ...this.meta, ...opened };
    this.changed([]);
  }

  private changed(kinds: Iterable<string>): void {
    for (const kind of kinds) this.lists.delete(kind);
    this.summaryCache = undefined;
    this.notify();
    this.channel?.postMessage('changed');
  }

  // ---------------------------------------------------------------- syncing

  /** The oldest edits the server has not taken yet, up to one request's worth. */
  waiting(): Change[] {
    return [...this.records.values()]
      .filter((record) => record.state === WAITING)
      .sort((a, b) => a.updatedAt - b.updatedAt)
      .slice(0, MAX_CHANGES)
      .map(({ kind, id, data, updatedAt, deleted }) => ({ kind, id, data, updatedAt, deleted }));
  }

  /**
   * Takes in one answer from the server, all in one step: if the app is closed halfway,
   * the same answer is simply fetched again.
   */
  async applySync(sent: Change[], response: SyncResponse): Promise<void> {
    const tx = this.database.transaction(['records', 'meta'], 'readwrite');
    const records = tx.objectStore('records');
    const updated: StoredRecord[] = [];
    const put = async (record: StoredRecord) => {
      await records.put(record);
      updated.push(record);
    };
    const refused = new Map<string, Rejected>(response.rejected.map((item) => [keyOf(item.kind, item.id), item]));

    for (const change of sent) {
      const current = await records.get([change.kind, change.id]);
      // Edited again while the request was out: that newer edit still has to go.
      if (!current || current.updatedAt !== change.updatedAt) continue;
      await put({ ...current, state: refused.has(keyOf(change.kind, change.id)) ? REFUSED : SYNCED });
    }
    for (const change of response.changes) {
      const current = await records.get([change.kind, change.id]);
      if (current?.state === WAITING && current.updatedAt > change.updatedAt) continue;
      await put({ ...change, state: SYNCED });
    }
    const lastSynced = this.now();
    await tx.objectStore('meta').put(response.cursor, 'cursor');
    await tx.objectStore('meta').put(lastSynced, 'lastSynced');
    await tx.done;

    for (const record of updated) this.records.set(keyOf(record.kind, record.id), record);
    this.meta = { ...this.meta, cursor: response.cursor, lastSynced };
    this.changed(new Set(updated.map((record) => record.kind)));
  }

  /** Signing out takes everything off this phone. */
  async clear(): Promise<void> {
    const tx = this.database.transaction(['records', 'meta'], 'readwrite');
    await Promise.all([tx.objectStore('records').clear(), tx.objectStore('meta').clear(), tx.done]);
    this.records.clear();
    this.lists.clear();
    this.meta = {};
    this.changed([]);
  }
}

const keyOf = (kind: string, id: string) => `${kind}/${id}`;
