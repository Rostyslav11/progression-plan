import { z } from 'zod';

/** The link to a report. It stops working by itself. */
export const LINK_MINUTES = 30;
/** Claude sometimes opens a page twice, so the usual link allows more than one open. */
export const LINK_OPENS = [3, 1] as const;
export type LinkOpens = (typeof LINK_OPENS)[number];

const MAX_REPORT = 1_000_000;

export const newLinkSchema = z.object({
  text: z.string().min(1).max(MAX_REPORT),
  opens: z.union([z.literal(3), z.literal(1)]),
});
export type NewLink = z.infer<typeof newLinkSchema>;

/** Seconds, not a time of day: the clock of the phone may be wrong. */
export type LinkState = { secondsLeft: number; opensLeft: number };
export type LinkAnswer = LinkState & { token: string };

export const linkPath = (token: string): string => `/r/${token}`;
