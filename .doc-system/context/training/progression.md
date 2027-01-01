---
name: progression
description: Where an exercise is heading — Progression section, weekGoals, isLightWeek, moveUps, nextLevel, own steps (path, pathAt), ExerciseScreen for coming days
tags: [training, plan, calculations, fullstack]
scope: fullstack
last_updated: 31-12-2026
---

# Progression

Says what comes after today, for one exercise. It stands below the sets on `/log`, on `/exercise` for a coming day, and its finished steps show under "Next time" on `/done`. The Skills part of [Progress](progress.md) shows the next step of every skill together, and `/trend` that of one exercise. The rules are in `src/shared/progression.ts`, the section in `src/client/ui/progression.tsx`.

## What moves an exercise up

`moveUps` returns lines of "when … then …". One is `ready` once every set of the latest workout got there.

| Exercise | When | Then |
| --- | --- | --- |
| Lift | All sets reach the top of the range | One `step` more weight, see [Targets and records](targets-and-records.md) |
| Skill with levels, sets without a band | All of them reach the bar | The next level. Straddle can be logged but is never suggested |
| Skill with levels, sets with a band | All of them reach the bar | A lighter band, then none |
| Has its own steps | All sets reach the bar | The next step |

The bar is the highest target in the plan's weeks, so an early easy week does not send anyone up. Without a plan it is today's goal, or 10 seconds for a hold.

## The plan's weeks

`weekGoals` lists each week's goal for this weekday. The list only shows when the target moves. Two sets of 5 to 8 every week say nothing new. A week counts as light at 65% of the fullest week's sets or less, over the whole plan (`isLightWeek`). What else can be light is in [Light weeks](light-weeks.md).

## Steps of your own

`path` on an exercise lists ways to do it, from easy to hard, in the owner's words. `pathAt` is the one they are at. Tapping a step moves the mark. Nothing moves it alone, because only the owner knows how a set felt. Steps come in [from a file](files.md).

## Related Documentation

- [Progress](progress.md)
- [Logging a workout](logging.md)
- [Targets and records](targets-and-records.md)
- [Exercises, plan, machines and bands](exercises-and-plan.md)
