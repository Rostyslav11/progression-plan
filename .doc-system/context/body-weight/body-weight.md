---
name: body-weight
description: Body weight — bodyweight and settings records, sevenDayAverage, weeklyChange, 0.6 kg a week warning, goal, WeightForm, WeightChart
tags: [body-weight, charts, fullstack]
scope: fullstack
last_updated: 02-01-2027
---

# Body weight

The Weight part of the Progress tab (`/weight`). One entry a day: the record's id is the day, so weighing in twice corrects the first. The day is the phone's calendar day, never UTC (`src/shared/dates.ts`).

## Logging

`WeightForm` starts at the last known weight, so most days are a nudge and a tap. Buttons move by 0.1 kg. The number can be typed too, with a comma or a point. Past days are reached through the date chip or the list of all weigh-ins. After deleting an entry the number stays in the box, so saving again undoes it.

## The numbers

All in `src/shared/bodyweight.ts`.

- **Average:** the last 7 days, drawn once a week holds three entries. Single days swing with water, so they are only grey dots.
- **Weekly change:** this week's average minus last week's. It needs three entries in both.
- **Warning:** when more than 0.6 kg is lost in a week, because strength suffers. The advice is to stay at 0.5 or less.

## The chart

`WeightChart` is plain SVG and shares its parts with the other [charts](../training/progress.md). The dashed line is the goal, which lives in the `settings` record. Touch or arrow keys read out one day. Averages use all entries, so the line does not start late at the edge of a shorter period.

## Related Documentation

- [Progress](../training/progress.md)
- [Sync](../data-sync/sync.md)
- [Look and Home Screen install](../app-shell/look-and-install.md)
