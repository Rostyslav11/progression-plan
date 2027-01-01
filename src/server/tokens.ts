import { createHash, randomBytes } from 'node:crypto';

/** 256 random bits, safe in an address and in a cookie. Nobody guesses it. */
export const newToken = (): string => randomBytes(32).toString('base64url');

/** What the database keeps, so that a copy of it opens nothing. */
export const hash = (token: string): string => createHash('sha256').update(token).digest('hex');
