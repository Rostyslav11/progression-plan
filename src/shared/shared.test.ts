import { describe, expect, it } from 'vitest';
import nextConfig from '../../next.config';
import manifest from '@/app/manifest';
import { APP_NAME } from './app';
import { APP_PATHS, toAppPath } from './paths';
import { changeSchema, isRecordKind, RECORD_SCHEMAS } from './records';
import { securityHeaders } from './security-headers';

describe('screen addresses', () => {
  it('sends unknown and untidy addresses somewhere sensible', () => {
    expect(toAppPath('/progress/')).toBe('/progress');
    expect(toAppPath('/')).toBe('/');
    expect(toAppPath('/nothing-here')).toBe('/');
  });

  it('serves the one page at every screen address', async () => {
    const rewrites = (await nextConfig.rewrites!()) as { source: string; destination: string }[];
    expect(rewrites.map((rule) => rule.source)).toEqual(APP_PATHS.filter((path) => path !== '/'));
    expect(new Set(rewrites.map((rule) => rule.destination))).toEqual(new Set(['/']));
  });
});

describe('headers', () => {
  it('never lets the browser keep an old service worker', async () => {
    const rules = await nextConfig.headers!();
    const worker = rules.find((rule) => rule.source === '/sw.js');
    expect(worker?.headers).toContainEqual({ key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' });
  });

  it('keeps other sites out, and allows eval only in development', () => {
    const policy = (isDev: boolean) => securityHeaders(isDev).find((header) => header.key === 'Content-Security-Policy')!.value;
    expect(policy(false)).toContain(`connect-src 'self'`);
    expect(policy(false)).toContain(`frame-ancestors 'none'`);
    expect(policy(false)).not.toContain('unsafe-eval');
    expect(policy(true)).toContain('unsafe-eval');
  });
});

describe('records', () => {
  it('checks values by kind', () => {
    expect(isRecordKind('bodyweight')).toBe(true);
    expect(isRecordKind('toString')).toBe(false);
    expect(RECORD_SCHEMAS.bodyweight.safeParse({ day: '2030-01-01', kg: 70 }).success).toBe(true);
    expect(RECORD_SCHEMAS.bodyweight.safeParse({ day: '2030-02-31', kg: 70 }).success).toBe(false);
    expect(RECORD_SCHEMAS.bodyweight.safeParse({ day: '2030-01-01', kg: 7 }).success).toBe(false);
    expect(RECORD_SCHEMAS.settings.safeParse({ goalKg: null }).success).toBe(true);
  });

  it('refuses ids that could mean something to a database or a path', () => {
    const change = { kind: 'bodyweight', data: null, updatedAt: 1, deleted: false };
    expect(changeSchema.safeParse({ ...change, id: '2030-01-01' }).success).toBe(true);
    for (const id of ['', '../x', "a'b", 'a b', 'x'.repeat(65)]) expect(changeSchema.safeParse({ ...change, id }).success).toBe(false);
  });
});

it('installs under its own name, full screen', () => {
  expect(manifest()).toMatchObject({ name: APP_NAME, short_name: APP_NAME, display: 'standalone', start_url: '/' });
});
