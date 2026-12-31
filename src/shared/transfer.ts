import { isRecordKind, RECORD_SCHEMAS, type RecordKind } from './records';

/** A file with everything in it: the backup, and how an old log gets in. */
export const FILE_APP = 'progression';
export const FILE_VERSION = 1;

export type Item = { kind: RecordKind; id: string; data: unknown };
export type FileContent = { items: Item[]; refused: { kind: string; id: string; reason: string }[] };

export function toFile(items: readonly Item[], madeOn: string): string {
  return JSON.stringify({ app: FILE_APP, version: FILE_VERSION, madeOn, records: items });
}

/** Reads a file. Null when it is not one of ours. Records that break the rules are named, not hidden. */
export function readFile(text: string): FileContent | null {
  let file: unknown;
  try {
    file = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof file !== 'object' || file === null) return null;
  const { app, version, records } = file as Record<string, unknown>;
  if (app !== FILE_APP || version !== FILE_VERSION || !Array.isArray(records)) return null;

  const content: FileContent = { items: [], refused: [] };
  for (const record of records as unknown[]) {
    const { kind, id, data } = (typeof record === 'object' && record !== null ? record : {}) as Record<string, unknown>;
    const where = { kind: String(kind), id: String(id) };
    if (typeof kind !== 'string' || !isRecordKind(kind)) content.refused.push({ ...where, reason: 'unknown kind' });
    else if (typeof id !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(id)) content.refused.push({ ...where, reason: 'bad id' });
    else {
      const parsed = RECORD_SCHEMAS[kind].safeParse(data);
      if (parsed.success) content.items.push({ kind, id, data: parsed.data });
      else content.refused.push({ ...where, reason: parsed.error.issues[0]?.message ?? 'not valid' });
    }
  }
  return content;
}

/** The same value, whatever order its fields are in. */
export function isSame(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const [left, right] = [a, b].map((value) => Object.entries(value).filter(([, item]) => item !== undefined));
  if (!left || !right || left.length !== right.length) return false;
  const other = new Map(right);
  return left.every(([key, value]) => other.has(key) && isSame(value, other.get(key)));
}

export type Difference = { added: Item[]; changed: Item[]; same: number };

/** What loading a file would do, so the person can see it first. */
export function compare(items: readonly Item[], get: (kind: RecordKind, id: string) => unknown): Difference {
  const difference: Difference = { added: [], changed: [], same: 0 };
  for (const item of items) {
    const current = get(item.kind, item.id);
    if (current === null) difference.added.push(item);
    else if (isSame(current, item.data)) difference.same += 1;
    else difference.changed.push(item);
  }
  return difference;
}
