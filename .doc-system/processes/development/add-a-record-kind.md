---
name: add-a-record-kind
description: Adding a new kind of record — RECORD_SCHEMAS, ids, optional fields, useRecords, no migration needed
tags: [records, sync, process]
scope: process
last_updated: 31-12-2026
---

# Add a kind of record

For anything new the app has to save. It needs no table and no endpoint.

1. Add the kind and its zod schema to `RECORD_SCHEMAS` in `src/shared/records.ts`.
2. Choose the id. If there can be only one per day or per thing, build the id from that, and saving twice corrects instead of doubling. Otherwise use `crypto.randomUUID()`.
3. Read with `useRecords('kind')`, write with `store.save(kind, id, data)`, both from `useServices()`. To change part of a record, use `store.update(kind, id, edit)`, or a quick second change can undo the first.
4. Put calculations in `src/shared`, with tests.
5. Saved copies hold every kind by themselves. Give it a name in `src/client/screens/data.tsx` if the owner should see how many there are.

**Changing a kind later:** old phones and old rows still hold the old shape. New fields must be optional or have a default. A stricter schema makes the server refuse what an old phone still has waiting.

**Personal data** never goes into the repository, not even as a default or a test value.

## Related Documentation

- [Sync](../../context/data-sync/sync.md)
- [Tests and checks](tests-and-checks.md)
