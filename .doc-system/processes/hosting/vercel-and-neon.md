---
name: vercel-and-neon
description: Hosting on Vercel with Neon — DATABASE_URL, SETUP_CODE, production-only migrations, deployment order, preview builds, lost device, rollback
tags: [deployment, vercel, neon, process]
scope: process
last_updated: 31-12-2026
---

# Hosting on Vercel and Neon

The first setup is in the [README](../../../README.md). Merging to `main` deploys to production. Other branches get preview addresses.

## Settings

| Name | What for |
| --- | --- |
| `DATABASE_URL` | Set by Vercel when Neon is connected. Production only |
| `SETUP_CODE` | Lets a new device in. 16 characters or more. Production only |
| `APP_ORIGIN` | Only when the app is opened on an address Vercel does not report |

A changed setting takes effect with the next deployment. Previews have no database, so they show the sign-in screen with a list of what is missing. That is meant: a branch must not reach real data.

## What a deployment does

`npm run vercel-build`: unit tests, then the build, then `scripts/migrate.mjs --only-production`. If any step fails, the old version stays online. Migrations run after the build, so a broken build never changes the database. The functions run in Frankfurt (`vercel.json`), so the database belongs there too.

## Migrations

Add `migrations/000N_name.sql`. Files run once, in name order, all or nothing. For a moment the old code runs against the new tables, so only add. Remove a column one release after the code stops using it. Going back to an older deployment does not undo a migration.

## A lost phone

1. Delete its row in `sessions` in Neon's SQL editor, or all rows to sign out everywhere.
2. If the passkey was only on that phone, delete its row in `passkeys` too.
3. Sign in on the new phone with the setup code. Everything synced comes back.

If somebody may know the setup code, change `SETUP_CODE` and deploy again.

## Related Documentation

- [Sign-in](../../context/sign-in/passkeys.md)
- [Sync](../../context/data-sync/sync.md)
