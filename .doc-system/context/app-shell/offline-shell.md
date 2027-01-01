---
name: offline-shell
description: Offline app shell — single static page, next.config rewrites, client router, public/sw.js cache, update-ready banner, security headers
tags: [pwa, offline, service-worker, frontend]
scope: frontend
last_updated: 01-01-2027
---

# Offline shell

The app has to open in a gym with no signal. So every screen is **the same static page**, with no personal data in it. The browser gets the page, then `src/client/app.tsx` picks the screen from the address.

- `APP_PATHS` in `src/shared/paths.ts` lists the screens. `next.config.ts` rewrites each of them to `/`. A new screen needs an entry there and a line in `app.tsx`.
- `src/client/router.ts` switches screens with `history.pushState`. Never use `next/link` between screens: it asks the server. Build addresses with `routeTo`. What a screen is about goes in the query, as in `/log?day=…&entry=…`, and the stored page opens with any query.
- Only the three main screens and the parts of Progress show the tab bar (`hasTabs`). The others are steps of a task with a way back (`ScreenHead`). Moving on to the next step replaces the address, so "back" leads out of the task.
- Data never comes with the page. It comes from the phone's own database, see [sync](../data-sync/sync.md).
- After a new screen opened, `readFromTop` in `app.tsx` moves the focus to its title, so a screen reader starts there. A control that is still on screen, such as a tab, keeps the focus.

## What opens first

`findPhase` in `app.tsx` decides. A phone that has signed in before opens at once with its own data, connection or not. A new phone asks `/api/auth/status` and shows the sign-in screen. If the session ends later, logging still works and a banner asks to sign in again.

## Service worker

`public/sw.js` is plain JavaScript, served as is and never cached by the browser.

- On install it stores `/` and every script, style and font the page names. Fonts are found inside the stylesheets.
- Opening any screen answers from that copy, then looks for a newer page in the background. The new version replaces the old one only after all its files have arrived.
- When a new version is ready, open pages get an `update-ready` message and show "New version ready". Nothing reloads by itself, because that could lose a half-typed set.
- `/api/` and `/r/` ([shared reports](../training/report-for-claude.md)) are never touched or stored.
- All code must be reachable from the page's own scripts. A lazy `import()` would not be stored for offline use.

It is registered only in production builds.

## Headers

`src/shared/security-headers.ts` limits scripts, requests and framing to this site. Inline scripts are allowed, because a static page cannot carry a fresh nonce. So never put text from outside into `dangerouslySetInnerHTML`.

## Related Documentation

- [Look and Home Screen install](look-and-install.md)
- [Sync](../data-sync/sync.md)
- [Sign-in](../sign-in/google-and-passkeys.md)
- [Logging a workout](../training/logging.md)
