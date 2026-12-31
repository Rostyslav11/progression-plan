import { z } from 'zod';
import { isDay } from './dates';

/**
 * Everything the app saves is a record: a kind, an id and a small JSON value. The phone
 * and the server check values with these same schemas. To store something new, add a kind
 * here. No database change is needed.
 */
const day = z.string().refine(isDay, 'Not a calendar day');
const bodyKg = z.number().min(30).max(250);

export const RECORD_SCHEMAS = {
  /** One a day. The id is the day itself, so weighing in twice corrects the first. */
  bodyweight: z.object({ day, kg: bodyKg }),
  /** One record, id 'app'. */
  settings: z.object({ goalKg: bodyKg.nullable() }),
} as const;

export type RecordKind = keyof typeof RECORD_SCHEMAS;
export type RecordData<K extends RecordKind> = z.infer<(typeof RECORD_SCHEMAS)[K]>;
export type BodyWeight = RecordData<'bodyweight'>;
export type Settings = RecordData<'settings'>;

export const RECORD_KINDS = Object.keys(RECORD_SCHEMAS) as RecordKind[];

export const isRecordKind = (kind: string): kind is RecordKind => Object.hasOwn(RECORD_SCHEMAS, kind);

/** A record as it travels between phone and server. `data` is null once deleted. */
export const changeSchema = z.object({
  kind: z.string().min(1).max(40),
  id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
  data: z.unknown(),
  /** Milliseconds since 1970, by the phone's clock. The later edit wins. */
  updatedAt: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  deleted: z.boolean(),
});
export type Change = z.infer<typeof changeSchema>;

export const MAX_CHANGES = 200;

export const syncRequestSchema = z.object({
  /** The last server number this phone has seen. 0 asks for everything. */
  cursor: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  changes: z.array(changeSchema).max(MAX_CHANGES),
});
export type SyncRequest = z.infer<typeof syncRequestSchema>;

export type Rejected = { kind: string; id: string; updatedAt: number; reason: string };

export type SyncResponse = {
  cursor: number;
  changes: Change[];
  /** True when there is more to fetch than fits in one answer. */
  more: boolean;
  rejected: Rejected[];
};
