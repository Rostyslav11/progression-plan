---
name: progress
description: Progress screens — up, steady, stalled, down and new flags (standingOf, overview), series, tired sets, /progress, /trend chart, /skills now and next, level ladder
tags: [training, charts, calculations, fullstack]
scope: fullstack
last_updated: 02-01-2027
---

# Progress

Shows what goes up and what goes down. The Progress tab has four parts: Exercises (`/progress`), Skills (`/skills`), [Muscles](muscles.md) and [Weight](../body-weight/body-weight.md). `/trend` is one exercise over time. The rules are in `src/shared/progress.ts` and `skills.ts`.

## Series

Days are only compared when they were done the same way, see [like for like](targets-and-records.md). `seriesOf` makes one series for each level, band and side. The first is what the latest workout began with, and the flag rests on it.

## Flags

One bad day never counts. `standingOf` looks at the last two days of a series.

| Flag | Meaning |
| --- | --- |
| Up | A record in one of the last two days, or a harder level without a band |
| Down | The last two days are both low against the best of the 84 days before |
| Stalled | No better for 21 days and three workouts. Shown with Steady |
| Steady | Everything else |
| New | Only one day to look at |

Low means more than 5% under the best, and at least one rep or two seconds. Two cases are not low:

- **Tired muscles.** An exercise that came after more sets for the same muscles is compared with days that were as tiring (`tired`). If it is only low against fresher days, it stays Steady with "when it came earlier".
- **More weight than ever.** The one-rep formula favours many reps, so a heavier set with fewer reps does not count as weaker.

Four cards at the top of `/progress` say how many exercises are in each group, with a ring for the share of all, and a tap goes to it.

Exercises not done for `ACTIVE_DAYS` move to a closed list at the end.

## Skills

"Now and next" has a card for each skill done in the last four weeks: the latest best, the owner's own step, and what moves it up ([Progression](progression.md)). `upsNow` works that out without a workout, from the day the exercise was done last. Below it, `levelRows` lists tuck to full with the best at each level. Straight lever raises count as full, bent ones as half lay.

## Charts

`TrendChart` and `WeightChart` share `src/client/ui/chart.tsx`: plain SVG, the record or goal as a dashed line (`GoalLine`), touch or arrow keys to pick a day. Lifts show the estimated one-rep max, holds the longest one, the rest reps. A line marks where the plan began.

## Related Documentation

- [Light weeks](light-weeks.md), whose days stay out of the flags
- [Sets per muscle](muscles.md)
- [Targets and records](targets-and-records.md)
- [Progression](progression.md)
- [Body weight](../body-weight/body-weight.md)
