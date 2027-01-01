import { describe, expect, it } from 'vitest';
import { missingSettings, readConfig } from './config';

const GOOGLE = { GOOGLE_CLIENT_ID: 'an-id', GOOGLE_CLIENT_SECRET: 'a-secret', OWNER_EMAIL: ' owner@example.com ' };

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

  it('signs in with Google once all of it is set', () => {
    const config = readConfig({ ...GOOGLE, VERCEL_ENV: 'production' });
    expect(config.google).toMatchObject({ clientId: 'an-id', clientSecret: 'a-secret', tokenUrl: 'https://oauth2.googleapis.com/token' });
    expect(config.ownerEmail).toBe('owner@example.com');
    for (const name of Object.keys(GOOGLE)) expect(readConfig({ ...GOOGLE, [name]: ' ' }).google).toBeNull();
  });

  it('takes a stand-in for Google on this computer, and never on Vercel', () => {
    const GOOGLE_STAND_IN = 'http://localhost:3101';
    expect(readConfig({ ...GOOGLE, GOOGLE_STAND_IN }).google?.tokenUrl).toBe('http://localhost:3101/token');
    for (const VERCEL_ENV of ['production', 'preview', 'development']) {
      const { google } = readConfig({ ...GOOGLE, GOOGLE_STAND_IN, VERCEL_ENV });
      expect(JSON.stringify(google)).not.toContain('localhost');
    }
  });

  it('has room for ten profiles unless a number is set', () => {
    expect(readConfig({}).maxProfiles).toBe(10);
    expect(readConfig({ MAX_PROFILES: 'many' }).maxProfiles).toBe(10);
    expect(readConfig({ MAX_PROFILES: ' 2 ' }).maxProfiles).toBe(2);
  });
});

it('names what is still missing, and never what is set', () => {
  expect(missingSettings(readConfig({}))).toHaveLength(2);
  const missing = missingSettings(readConfig(GOOGLE));
  expect(missing).toEqual([expect.stringContaining('DATABASE_URL')]);
  expect(missing.join()).not.toContain('a-secret');
  const ready = { ...GOOGLE, DATABASE_URL: 'postgres://x' };
  expect(missingSettings(readConfig(ready))).toEqual([]);
  // Without its own address the server would refuse every request, so it has to say why.
  expect(missingSettings(readConfig({ ...ready, VERCEL_ENV: 'production' }))).toEqual([expect.stringContaining('APP_ORIGIN')]);
});
