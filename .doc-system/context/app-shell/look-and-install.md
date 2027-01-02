---
name: look-and-install
description: Look and Home Screen install — APP_NAME, icons from assets/icon.svg, manifest, install guide screen, soft grey look, colour tokens, data-theme, Host Grotesk font, cards, pills, navigation pill, dial
tags: [design, pwa, frontend]
scope: frontend
last_updated: 02-01-2027
---

# Look and Home Screen install

## Name and icon

- `APP_NAME` in `src/shared/app.ts` is the label under the icon and the only place to change it.
- `assets/icon.svg` is the one source for all icons. After a change run `npm run icons`. iPhones use `public/apple-icon.png`, others read `src/app/manifest.ts`.
- iPhone has no install button for web apps, so `/install` shows the four taps. The installed app keeps its data and sign-in apart from Safari, so everybody signs in there once more.

## Look

Soft grey ground, white cards with large corners and a light shadow, black type, and one orange for what matters now: the next exercise, the main button, what went up.

- Colours are CSS variables at the top of `src/app/globals.css`, light first and dark under `data-theme='dark'`. `GROUND` in `app.ts` repeats the background for the phone's own bars and has to match.
- `--accent` is the orange behind white text and is the same in both themes. Orange text and lines use `--accent-ink`, which is lighter in the dark.
- Orange also means planche, black (white in the dark) front lever, and grey everything else. `data-skill` on an element sets `--skill` and its far shade.
- The font is Host Grotesk, loaded from the package in `layout.tsx`, so it works offline.
- `src/client/theme.ts` stores Light, Dark or Automatic (follows the phone) in `localStorage`. Light is used until something is chosen. Its `applyTheme` runs as an inline script before the first paint, so it may not use anything outside itself.

### Parts that come back

| Part | Where | What for |
| --- | --- | --- |
| `Dial` | `ui/dial.tsx` | The number of a set. The arc fills up to the target, the outer marks are the sets of today |
| `PartialRep` | `ui/partial-rep.tsx` | How far the last rep got, in tenths |
| `Ring` | `ui/ring.tsx` | A share of a whole, on Progress |
| `GoalLine`, `Grid` | `ui/chart.tsx` | The record or goal, and the lines behind a chart |
| `.card`, `.group` | `globals.css` | One thing, or rows that belong together |

The main navigation is a dark pill that floats over the page, so every screen leaves room under its last row.

## Touch rules

Targets are at least 44px, main buttons 60px. Inputs are 16px or larger, or iPhone zooms in. Hover styles sit behind `(hover: hover)`. Zooming is never switched off. Text is 13px at the least.

## Buttons and rows

- `.button` is the one main step of a screen, `.button.quiet` the other big one. `.text-button` and `.chip` are for everything smaller: always a filled shape, never underlined text. On a card they take `--spot`, so they still stand out.
- An action that matters gets words. An icon alone is only for Back and for things that have a second, written way in.
- Buttons shrink a little under the finger, rows only dim. Both are in `globals.css`, so a new button needs nothing of its own.
- `.group` puts rows that belong together on one card, as on More. Somebody who opened the app from its icon is not shown how to install it.

## Related Documentation

- [Offline shell](offline-shell.md)
- [Logging a workout](../training/logging.md)
- [Body weight](../body-weight/body-weight.md)
