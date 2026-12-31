import { describe, expect, it } from 'vitest';
import { missingSettings, readConfig } from './config';

const CODE = 'a-long-setup-code-1';

describe('readConfig', () => {
  it('trusts only the main address in production', () => {
    const config = readConfig({
      VERCEL_ENV: 'production',
      VERCEL_PROJECT_PRODUCTION_URL: 'app.example.com',
      VERCEL_URL: 'app-abc123.example.com',
      VERCEL_BRANCH_URL: 'app-main.example.com',
    });
    expect(config.origins).toEqual(['https://app.example.com']);
  });

  it('knows both addresses of a preview', () => {
    const config = readConfig({ VERCEL_ENV: 'preview', VERCEL_BRANCH_URL: 'b.example.com', VERCEL_URL: 'u.example.com' });
    expect(config.origins).toEqual(['https://b.example.com', 'https://u.example.com']);
  });

  it('puts a set address first and drops a trailing slash', () => {
    const config = readConfig({ VERCEL_ENV: 'production', APP_ORIGIN: 'https://my.example/', VERCEL_PROJECT_PRODUCTION_URL: 'app.example.com' });
    expect(config.origins[0]).toBe('https://my.example');
  });

  it('uses localhost only away from Vercel', () => {
    expect(readConfig({}).origins).toEqual(['http://localhost:3000']);
    expect(readConfig({ VERCEL_ENV: 'production' }).origins).toEqual([]);
  });

  it('treats a short setup code as no code', () => {
    expect(readConfig({ SETUP_CODE: 'short' }).setupCode).toBeNull();
    expect(readConfig({ SETUP_CODE: ` ${CODE} ` }).setupCode).toBe(CODE);
  });
});

it('names what is still missing, and never what is set', () => {
  expect(missingSettings(readConfig({}))).toHaveLength(2);
  const missing = missingSettings(readConfig({ SETUP_CODE: CODE }));
  expect(missing).toEqual([expect.stringContaining('DATABASE_URL')]);
  expect(missing.join()).not.toContain(CODE);
  const ready = { SETUP_CODE: CODE, DATABASE_URL: 'postgres://x' };
  expect(missingSettings(readConfig(ready))).toEqual([]);
  // Without its own address the server would refuse every request, so it has to say why.
  expect(missingSettings(readConfig({ ...ready, VERCEL_ENV: 'production' }))).toEqual([expect.stringContaining('APP_ORIGIN')]);
});
