---
name: look-and-install
description: Look and Home Screen install — APP_NAME, icons from assets/icon.svg, manifest, install guide screen, colour tokens, data-theme, Archivo font, chart style
tags: [design, pwa, frontend]
scope: frontend
last_updated: 01-01-2027
---

# Look and Home Screen install

## Name and icon

- `APP_NAME` in `src/shared/app.ts` is the label under the icon and the only place to change it.
- `assets/icon.svg` is the one source for all icons. After a change run `npm run icons`. iPhones use `public/apple-icon.png`, others read `src/app/manifest.ts`.
- iPhone has no install button for web apps, so `/install` shows the four taps. The installed app keeps its data and sign-in apart from Safari, so everybody signs in there once more.

## Look

The idea is a steel bar. In charts the goal is the bar. On the logging screen the rep number jumps above it when the target is met. After a workout, what went up stands above it.

- Colours are CSS variables at the top of `src/app/globals.css`, dark first and light under `data-theme='light'`. `GROUND` in `app.ts` repeats the background for the phone's own bars and has to match.
- Red means planche, blue front lever, and bone white everything else. `data-skill` on an element sets `--skill` and its two shades. Don't use red or blue for decoration.
- The font is Archivo with its width axis: headings are wide (112%) and heavy.
- `src/client/theme.ts` stores Dark, Light or Automatic (follows the phone) in `localStorage`. Its `applyTheme` runs as an inline script before the first paint, so it may not use anything outside itself.

## Touch rules

Targets are at least 44px, main buttons 60px. Inputs are 16px or larger, or iPhone zooms in. Hover styles sit behind `(hover: hover)`. Zooming is never switched off. Text is 13px at the least.

## Buttons and rows

- `.button` is the one main step of a screen, `.button.quiet` the other big one. `.text-button` and `.chip` are for everything smaller: always a filled shape, never underlined text. On a card they take the next lighter ground.
- An action that matters gets words. An icon alone is only for Back and for things that have a second, written way in.
- Buttons shrink a little under the finger, rows only dim. Both are in `globals.css`, so a new button needs nothing of its own.
- `.group` puts rows that belong together on one card, as on More. Somebody who opened the app from its icon is not shown how to install it.

## Related Documentation

- [Offline shell](offline-shell.md)
- [Logging a workout](../training/logging.md)
- [Body weight](../body-weight/body-weight.md)
