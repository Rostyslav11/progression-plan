---
name: targets-and-records
description: How targets and records are worked out — like for like (machine, gym, level, band, side), estimated one-rep max, targetKg step up, draftSet, bandAfter and levelUp, summary verdicts
tags: [training, calculations, shared]
scope: shared
last_updated: 31-12-2026
---

# Targets and records

All pure functions in `src/shared`, used by every screen.

## What counts

`hardSets` leaves out warm-ups. `buildHistory` leaves out skipped and `unsure` entries. The history of an exercise is a list of past days, newest first.

## Like for like

Two sets are only compared when they were done the same way (`Like` in `history.ts`): the same machine, and for `sameGymOnly` exercises the same gym, the same level, band and side. So a planche hold with a band has its own record, and a new leg press starts fresh.

## How good a set is

`scoreOf` turns a set into one number. Lifts use an estimated one-rep max, weight × (1 + reps / 30), so 42.5 kg × 6 beats 40 kg × 8. Pull-ups, chin-ups and dips add the body weight of that day. For raises, bent-knee reps only decide between sets with the same number of straight ones.

## The next target

`targetKg` in `target.ts`: once every planned set reached the top of the range at the best weight, the weight goes up by the exercise's `step` (2.5 kg if none is given). Otherwise it stays. A lighter last set does not pull it down. A [light day](light-weeks.md) keeps the weight, and later targets skip it.

`draftSet` fills in the next set: last time's reps at the same weight, or the bottom of the range at a new one. For skills, `bandAfter` says how many sets come without a band, and `levelUp` how much harder the sets with the band are. The band is the one used last.

## The summary

`summarize` gives each exercise one verdict against last time: record, up, same, down or first. The set shown is the best of the day.

## Related Documentation

- [Logging a workout](logging.md)
- [Progression](progression.md)
- [Progress](progress.md)
- [Exercises, plan, machines and bands](exercises-and-plan.md)
- [Body weight](../body-weight/body-weight.md)
