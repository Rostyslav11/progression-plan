---
name: sync
description: Sync between phone and server — records, IndexedDB Store, Syncer, waiting and refused entries, /api/sync cursor, last edit wins, clock limits, advisory lock
tags: [sync, offline, database, fullstack]
scope: fullstack
last_updated: 01-01-2027
---

# Sync

Everything saved is a **record**: a kind, an id and a small JSON value, checked by the zod schemas in `src/shared/records.ts` on both sides. All kinds share one table and one endpoint. Every record belongs to one person.

## On the phone

`Store` (`src/client/store.ts`) keeps all records in memory and in IndexedDB. A save goes to IndexedDB first, so "Saved" on screen means the phone has it. Each record is synced, waiting or refused. `update` changes a record from its latest version, one change after another. `saveMany` stores many at once, all or nothing.

`Syncer` (`src/client/syncer.ts`) sends what is waiting: at the start, shortly after a save, when the connection or the app comes back, and every 30 seconds after a failure. It never throws. The state shows under More.

## On the server

`POST /api/sync` takes `{ person, cursor, changes }` and answers `{ cursor, changes, more, rejected }` (`src/server/sync.ts`).

- The session says whose records they are. `person` is whose training the phone holds, and has to be the same one, see [profiles](../sign-in/google-and-passkeys.md).
- `cursor` is the highest `seq` the phone has seen. The answer holds everything after it, 1000 at a time.
- **The later edit wins**, by the phone's clock. An edit is always dated after the version it replaces. Dates more than 5 minutes ahead of the server are pulled back, so a wrong clock cannot win forever.
- Sending the same request twice changes nothing.
- A record that fails its schema comes back in `rejected` and the rest are stored. The phone keeps it and says so.
- Deleted records stay as empty rows, or another device would bring them back.
- One write runs at a time (an advisory lock), so `seq` numbers appear in order and no reader can miss one.

## Tables

`migrations/`: `people`, `records`, `passkeys`, `sessions`, `challenges`, `setup_attempts`, and `reports` for the [report link](../training/report-for-claude.md). Records, passkeys, sessions and reports each name a `person`. Everything from before there were people belongs to `owner` (`src/shared/people.ts`). `setup_attempts` is no longer used and goes in a later release. There is no ORM. `src/server/db.ts` wraps a `pg` pool, and tests pass an in-process Postgres with the same shape.

## Related Documentation

- [Add a kind of record](../../processes/development/add-a-record-kind.md)
- [Offline shell](../app-shell/offline-shell.md)
- [Hosting](../../processes/hosting/vercel-and-neon.md)
- [Loading and saving a file](../training/files.md)
