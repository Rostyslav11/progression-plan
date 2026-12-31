# Progression, a training log for the phone

A web app for one person: log training between sets, offline in a gym, and see what goes up. Next.js on Vercel, Postgres for the data, installed from the iPhone's Home Screen.

## Documentation — doc-system

**IMPORTANT: Before planning any feature or implementing anything, proactively use the `find-docs` skill** to surface the relevant existing docs first, so you build on what is already documented instead of rediscovering it.

After implementing changes, proactively offer to run **`/doc-sync`** — use the `AskUserQuestion` tool to ask. It creates docs for newly-added features and areas, and updates the existing docs affected by the change.

In this repository docs are part of every change, not an offer: when nobody is there to ask, run `/doc-sync` anyway, in the same pull request. If the plugin is not loaded in your session, do the same by hand: start at `.doc-system/INDEX.md`, read the docs that fit, and write or update them in the same shape.

## Tests: every code change comes with unit tests

- Write or change a unit test in the same commit as the code. A bug fix starts with a test that fails.
- Put it next to the code, as `name.test.ts`. Test what the person or the caller sees, not how the code does it.
- Run `npm test` before every commit. It takes about ten seconds.
- Never skip, delete or loosen a test to get past the check.

GitHub enforces this on every pull request, and Vercel runs the tests before it deploys. A pull request fails when:

1. code changed and no test did,
2. any test fails or is switched off,
3. tests run less than 80% of the changed lines,
4. code changed and nothing in `.doc-system/` did, unless the pull request has a line `No docs needed: <reason>`.

Try it before you push: `npm run test:coverage && npm run check:change`.

## This repository is public

- No personal data, ever: no weights, training logs, plans, names or addresses, not in code, tests, docs, commits or pull requests. Test data is made up.
- No secrets. They live in Vercel's settings. `.env.example` names them without values.
- Training history and plans are loaded through the app, from a private file that stays out of git.

## Working here

- Read the guide in `node_modules/next/dist/docs/` before using a Next.js feature. This version differs from what you may remember.
- `src/shared` runs on both sides and holds all calculations, `src/server` only on the server, `src/client` only on the phone.
- Something new to save is a new kind in `src/shared/records.ts`, not a new table.
- A migration that has run is never edited. Add a new file. The old version of the app keeps running while the new one goes live, so add columns, and remove them only in a later release.
- Merging to `main` puts the app live. Ask the owner first.
- Screens are used one-handed between sets: big targets (44px at least), few words, nothing that needs a connection.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | The app on localhost:3000. Needs `.env.local`, see `.env.example` |
| `npm test` | Unit tests, with a real Postgres inside the process |
| `npm run e2e` | The built app in a phone-sized browser. Needs `npm run build` and an empty database in `DATABASE_URL` |
| `npm run typecheck`, `npm run lint` | Types and style |
| `npm run db:migrate` | Brings the database in `DATABASE_URL` up to date |
| `npm run icons` | Redraws the icons from `assets/icon.svg` |
