import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import { COVERAGE_EXCLUDE, COVERAGE_INCLUDE } from './scripts/lib/change-rules.mjs';

export default defineConfig({
  // public/sw.js is imported by its test, so it must be treated as source here.
  publicDir: false,
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.mjs'],
    setupFiles: ['./src/test/setup.ts'],
    restoreMocks: true,
    unstubGlobals: true,
    env: {
      // Dates in the app are the phone's local dates. A zone far from UTC shows mix-ups.
      TZ: 'Pacific/Auckland',
      // Vercel builds with "production" set, and React leaves its test tools out of that version.
      NODE_ENV: 'test',
    },
    coverage: {
      provider: 'v8',
      include: COVERAGE_INCLUDE,
      exclude: COVERAGE_EXCLUDE,
      reporter: ['text-summary', 'json'],
    },
  },
});
