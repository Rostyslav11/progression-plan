import { z } from 'zod';
import { AREAS, type Area } from './areas';
import { isDay } from './dates';
import { LEVELS, type Level } from './levels';
import { MUSCLES, type Muscle } from './muscles';
import { OWNER } from './people';

/**
 * Everything the app saves is a record: a kind, an id and a small JSON value. The phone
 * and the server check values with these same schemas. To store something new, add a kind
 * here. No database change is needed.
 */
const day = z.string().refine(isDay, 'Not a calendar day');
const bodyKg = z.number().min(30).max(250);
const slug = z.string().regex(/^[a-z0-9-]{1,64}$/);
const name = z.string().trim().min(1).max(80);
const note = z.string().max(1000);
const yes = z.literal(true);
const level = z.enum(Object.keys(LEVELS) as [Level, ...Level[]]);
const count = z.number().int().min(0).max(20);
const amount = z.number().min(0).max(600);
export const MAX_ABOUT = 4000;
/** One value, or one for each week of the plan. The last one also covers later weeks. */
const weekly = <T extends z.ZodType>(value: T) => z.array(value).min(1).max(52);

/**
 * One set. Only what was logged is there: a hold has seconds, a lift has kilograms and
 * reps. 7.6 reps means 7 full ones and 60% of the next.
 */
const setSchema = z.object({
  kg: z.number().min(0).max(1000).optional(),
  /** What the pin or the plates say, on a machine that shows no kilograms. */
  stack: z.number().min(0).max(1000).optional(),
  reps: amount.optional(),
  /** Front lever raises: more reps with the knees bent, straight after the straight ones. */
  bent: amount.optional(),
  /** One-arm and one-leg work: the reps of the other side, when they differ. */
  other: amount.optional(),
  seconds: amount.optional(),
  side: z.enum(['left', 'right']).optional(),
  level: level.optional(),
  /** The id of a band in the `bands` record. */
  band: slug.optional(),
  warmup: yes.optional(),
  note: note.optional(),
});

/** What was planned for one exercise on one day. */
const goalSchema = z.object({
  /** Hard sets. 0 when only the minutes count. */
  sets: count,
  /** Reps, or seconds for a hold. */
  from: amount,
  to: amount,
  minutes: count.max(120).optional(),
  /** The weight to start from while there is no history. */
  kg: z.number().min(0).max(1000).optional(),
  level: level.optional(),
  /** After this many sets without a band, a band comes on. */
  bandAfter: count.optional(),
  /** How many levels harder the sets with the band are. */
  levelUp: count.optional(),
});

const entrySchema = z.object({
  id: slug,
  /** The id of an `exercise` record. */
  exercise: slug,
  /** The id of a `machine` record. */
  machine: slug.optional(),
  goal: goalSchema.optional(),
  sets: z.array(setSchema).max(40),
  skipped: yes.optional(),
  /** The person said this one is finished, whatever was planned. */
  closed: yes.optional(),
  /** Done on a light day, so it says nothing about going down. */
  light: yes.optional(),
  /** Why an old line could not be read for certain. It stays out of records and charts. */
  unsure: note.optional(),
  /** The line as it was written in an old log. */
  raw: note.optional(),
  note: note.optional(),
});

const planItemSchema = z.object({
  exercise: slug,
  sets: weekly(count),
  from: weekly(amount),
  to: weekly(amount),
  minutes: count.max(120).optional(),
  kg: z.number().min(0).max(1000).optional(),
  level: level.optional(),
  bandAfter: count.optional(),
  levelUp: count.optional(),
  note: note.optional(),
});

export const RECORD_SCHEMAS = {
  /** One a day. The id is the day itself, so weighing in twice corrects the first. */
  bodyweight: z.object({ day, kg: bodyKg }),
  /** One record, id 'app'. */
  settings: z.object({ goalKg: bodyKg.nullable() }),
  /** One record, id 'app': goals and rules in the person's own words, for whoever reads a report. */
  about: z.object({ text: z.string().max(MAX_ABOUT) }),
  exercise: z.object({
    id: slug,
    name,
    measure: z.enum(['weight', 'reps', 'hold']),
    /** The body is part of the load, as in pull-ups. Kilograms are what hangs on top. */
    bodyweight: yes.optional(),
    skill: z.enum(['planche', 'front-lever', 'handstand']).optional(),
    /** Done at a level from tuck to full, with or without a band. */
    levels: yes.optional(),
    /** A set can go on with bent knees. */
    bent: yes.optional(),
    /** One arm or one leg at a time. */
    eachSide: yes.optional(),
    /** Its weights mean nothing in another gym. */
    sameGymOnly: yes.optional(),
    /** The smallest step up, in kilograms. */
    step: z.number().min(0.5).max(20).optional(),
    /** 1 for a main muscle, 0.5 for one that helps. */
    muscles: z.partialRecord(z.enum(Object.keys(MUSCLES) as [Muscle, ...Muscle[]]), z.number().min(0).max(1)).optional(),
    /** Ways to do it, from easy to hard, in the person's own words. */
    path: z.array(z.string().trim().min(1).max(200)).max(20).optional(),
    /** Which of these it is now, counted from 0. */
    pathAt: z.number().int().min(0).max(19).optional(),
    note: note.optional(),
  }),
  /** A machine this person uses. Names not used yet come from the list in machines.ts. */
  machine: z.object({
    id: slug,
    name,
    line: z.string().max(80).optional(),
    /** Seat, pads and pin, in the person's own words. */
    setup: z.string().max(200).optional(),
    /** It stands in the gym this person goes to now. */
    mine: z.boolean(),
  }),
  /** One record, id 'app'. Lightest first: moving up this list is progress. */
  bands: z.object({
    list: z.array(z.object({ id: slug, name, color: z.string().regex(/^#[0-9a-f]{6}$/i), kg: z.number().min(0).max(200).optional() })).max(30),
  }),
  /** One record, id 'app'. */
  plan: z.object({
    name,
    /** The Monday of week 1. */
    start: day,
    weeks: count.min(1).max(52),
    days: z
      .array(
        z.object({
          /** 1 is Monday, 7 is Sunday. */
          weekday: z.number().int().min(1).max(7),
          title: name,
          items: z.array(planItemSchema).max(40),
        }),
      )
      .max(7),
    /** What was changed and when, so charts can show it. */
    changes: z.array(z.object({ day, text: note })).max(500).optional(),
  }),
  /** What was decided about some days. The id comes from `lightId`, so the same answer twice is one. */
  light: z.object({
    from: day,
    days: z.number().int().min(1).max(28),
    areas: z.array(z.enum(Object.keys(AREAS) as [Area, ...Area[]])).min(1).max(3),
    /** `light` makes the days easy, `usual` trains a light week of the plan like any other, `later` puts a suggestion off. */
    answer: z.enum(['light', 'usual', 'later']),
  }),
  /** One training day. The id of a day logged in the app is the day itself. */
  session: z.object({
    id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
    day,
    /** The day is a guess, because the old log had no dates. */
    estimated: yes.optional(),
    title: name,
    /** Which gym, when weights differ between them. */
    gym: slug.optional(),
    entries: z.array(entrySchema).max(60),
    finished: yes.optional(),
    /** 0 is none, 3 is stop. */
    pain: z
      .object({ elbows: z.number().int().min(0).max(3), wrists: z.number().int().min(0).max(3), shoulders: z.number().int().min(0).max(3) })
      .optional(),
    note: note.optional(),
  }),
} as const;

export type RecordKind = keyof typeof RECORD_SCHEMAS;
export type RecordData<K extends RecordKind> = z.infer<(typeof RECORD_SCHEMAS)[K]>;
export type BodyWeight = RecordData<'bodyweight'>;
export type Settings = RecordData<'settings'>;
export type Exercise = RecordData<'exercise'>;
export type Machine = RecordData<'machine'>;
export type Light = RecordData<'light'>;
export type Band = RecordData<'bands'>['list'][number];
export type Plan = RecordData<'plan'>;
export type PlanDay = Plan['days'][number];
export type PlanItem = PlanDay['items'][number];
export type Session = RecordData<'session'>;
export type Entry = Session['entries'][number];
export type LoggedSet = Entry['sets'][number];
export type Goal = NonNullable<Entry['goal']>;
export type Pain = NonNullable<Session['pain']>;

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
  /** Whose training the phone holds. Before there were profiles, phones did not say. */
  person: z.string().max(100).default(OWNER),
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
