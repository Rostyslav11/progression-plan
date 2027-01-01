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

Targets are at least 44px, main buttons 60px. Inputs are 16px or larger, or iPhone zooms in. Hover styles sit behind `(hover: hover)`. Zooming is never switched off.

## Related Documentation

- [Offline shell](offline-shell.md)
- [Logging a workout](../training/logging.md)
- [Body weight](../body-weight/body-weight.md)
