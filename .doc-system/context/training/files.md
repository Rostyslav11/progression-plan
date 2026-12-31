---
name: files
description: Loading and saving a file — transfer.ts format, DataScreen, preview of new and replaced records, saveMany, backup copy through the share sheet, importing an old log
tags: [import, backup, fullstack]
scope: fullstack
last_updated: 31-12-2026
---

# Loading and saving a file

More, Your data. One format for both ways (`src/shared/transfer.ts`), so a saved copy can be loaded again:

```json
{ "app": "progression", "version": 1, "madeOn": "2030-01-01", "records": [{ "kind": "exercise", "id": "press", "data": {} }] }
```

- `readFile` checks every record with the app's schemas. Broken ones are left out and counted on screen.
- `compare` shows what is new, what would replace something, and what is the same, before anything is stored.
- `store.saveMany` writes all or nothing. Loading a file twice changes nothing. Loading never deletes.
- A copy is handed over through the share sheet (`src/client/files.ts`), because a download link does nothing in an app opened from the Home Screen.

## An old log

An old log is turned into this format outside the repository, and the file **never goes in here**. Give past sessions stable ids such as `log-001`, so a corrected file replaces them and does not double them. Mark guessed dates with `estimated`, finished days with `finished`, and lines that could not be read for certain with `unsure` and `raw`.

## Related Documentation

- [Logging a workout](logging.md)
- [Exercises, plan, machines and bands](exercises-and-plan.md)
- [Sync](../data-sync/sync.md)
