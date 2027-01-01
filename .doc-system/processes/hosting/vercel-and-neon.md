---
name: vercel-and-neon
description: Hosting on Vercel with Neon — DATABASE_URL, Google sign-in settings, OWNER_EMAIL, MAX_PROFILES, production-only migrations, deployment order, preview builds, lost device, rollback
tags: [deployment, vercel, neon, process]
scope: process
last_updated: 01-01-2027
---

# Hosting on Vercel and Neon

The first setup is in the [README](../../../README.md). Merging to `main` deploys to production. Other branches get preview addresses.

## Settings

| Name | What for |
| --- | --- |
| `DATABASE_URL` | Set by Vercel when Neon is connected. Production only |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Sign-in with Google. Production only |
| `OWNER_EMAIL` | The Google address of the owner, whose profile holds everything saved before there were profiles. Use a Gmail address. Production only |
| `MAX_PROFILES` | How many people may have a profile, the owner included. 10 if left out |
| `APP_ORIGIN` | Only when the app is opened on an address Vercel does not report |

A changed setting takes effect with the next deployment. Previews have no database, so they show the sign-in screen with a list of what is missing. That is meant: a branch must not reach real data.

## What a deployment does

`npm run vercel-build`: unit tests, then the build, then `scripts/migrate.mjs --only-production`. If any step fails, the old version stays online. Migrations run after the build, so a broken build never changes the database. The functions run in Frankfurt (`vercel.json`), so the database belongs there too.

## Migrations

Add `migrations/000N_name.sql`. Files run once, in name order, all or nothing. For a moment the old code runs against the new tables, so only add. Remove a column one release after the code stops using it. Going back to an older deployment does not undo a migration.

## A lost phone

1. Delete its row in `sessions` in Neon's SQL editor, or all rows to sign out everywhere.
2. If the passkey was only on that phone, delete its row in `passkeys` too.
3. Sign in on the new phone with Google. Everything synced comes back.

## Google

The client is under [Google Auth Platform](https://console.cloud.google.com/auth/clients), type "Web application". Its audience is "External", because "Internal" and "Personal" let nobody else in. The app asks only for the address, so Google needs no review. The redirect address is the app's address and `/api/auth/google/callback`, letter for letter. The secret is shown once. If it may be known, add a second one there, put it in `GOOGLE_CLIENT_SECRET`, deploy, and delete the first.

## Removing a profile

Sign-in makes profiles, and the app has no screen to delete one. In Neon's SQL editor, delete the person's rows in `records`, `reports`, `sessions` and `passkeys`, then their row in `people`. This cannot be undone. `owner` has to stay.

## Related Documentation

- [Sign-in](../../context/sign-in/google-and-passkeys.md)
- [Sync](../../context/data-sync/sync.md)
