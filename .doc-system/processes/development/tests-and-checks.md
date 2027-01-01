---
name: tests-and-checks
description: Tests and the pull request check — vitest, PGlite, FakeAuthenticator, playwright e2e, check-change.mjs, 80% of changed lines, No docs needed line
tags: [testing, ci, process]
scope: process
last_updated: 01-01-2027
---

# Tests and checks

## Unit tests

`npm test` runs them all in about ten seconds. They sit next to the code.

- **Database:** `testDb()` starts a real Postgres inside the process and builds it with the real migrations. Don't fake SQL.
- **Sign-in:** `FakeAuthenticator` signs like a real passkey, and `FakeGoogle` checks what the app sends as Google does, so the server's checks run for real.
- **Screens:** `renderScreen()` shows a screen with a real store and a server that takes everything. Find things the way a person does, by role and label. `renderTrained()` does the same with the made-up training from `src/test/sample.ts` loaded, at an address of your choice.
- **Time zone:** tests run in Auckland. A mix-up between UTC and the phone's day fails there.
- **Test mode:** `vitest.config.mts` sets `NODE_ENV` to `test`. Vercel builds with `production`, where React has no `act` and every screen test would fail.
- **Browser test:** `e2e/app.test.ts` drives the built app in a phone-sized Chromium: sign in with a stand-in for Google, set up Face ID, log a weight and a whole workout offline, close and open the app offline, sync, sign in as somebody else, sign in again. It needs an empty database. Before it closes the app it waits until the screen shows what was saved: a tap alone does not mean the phone has written it.

## The pull request check

`.github/workflows/check.yml` runs types, lint, unit tests, the browser test and `scripts/check-change.mjs`. The browser test uses a build made with `npm run vercel-build` and Vercel's settings, so what passes here also builds there. The rules are in `scripts/lib/change-rules.mjs`:

1. Code changed, so a test must have changed.
2. No test may be switched off (`skip`, `only`, `todo`).
3. Tests must run 80% of the changed lines that hold code.
4. Code changed, so a doc under `.doc-system/` must have changed. The way around is a line in the pull request: `No docs needed: <reason>`.

Styles, pictures and docs count as no code. Small command files directly in `scripts/` need a test change but are not measured, so keep their logic in `scripts/lib/`. A change to the check itself is pointed out in its report.

Try it locally: `npm run test:coverage && npm run check:change`. It compares commits with `origin/main`, so commit first.

## Related Documentation

- [Add a kind of record](add-a-record-kind.md)
- [Hosting](../hosting/vercel-and-neon.md)
