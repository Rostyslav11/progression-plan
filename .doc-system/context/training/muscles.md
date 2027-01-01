---
name: muscles
description: Muscles — sets per muscle for a week, done and planned (muscleSets, plannedMuscleSets, weeklySets, setsOfWeek), BodyMap picture, target muscles on an exercise
tags: [training, volume, calculations, fullstack]
scope: fullstack
last_updated: 31-12-2026
---

# Muscles

Which muscles an exercise trains, and how many hard sets each one gets in a week. It all comes from `muscles` on the [exercise](exercises-and-plan.md): 1 for a main muscle, 0.5 for one that helps. The names are in `src/shared/muscles.ts`.

## On an exercise

`/log`, `/exercise` and `/trend` name the main muscles under the title. The section "Muscles" further down (`TargetMuscles`) lights them on a body from both sides, bright for the main ones and dim for those that help.

## In a week

`/muscles` compares muscles for this week, the last one, or the average of the four before. Today links to it with the sets done out of those planned (`setsOfWeek`). The rules are in `src/shared/volume.ts`.

- A set gives a main muscle one set and a helping one half a set. Warm-ups, skipped and `unsure` entries do not count. A left and a right hold are one set together.
- Planned sets come from the plan's goals for that week, so a light week asks for less, and so do [light days](light-weeks.md). A swap in one workout does not change them.
- Sets from skills are shown apart from lifts, because holds train a muscle in another way.
- The plan page adds up what the plan asks for in the current week, so a change shows there at once.
- Tapping a muscle shows its last six weeks and which exercises the sets came from.

## The picture

`BodyMap` in `src/client/ui/muscle-map.tsx` takes how strongly to light each muscle, from 0 to 1. The shapes in `body-paths.ts` come from react-native-body-highlighter under the MIT license. Keep the notice in that file. Shoulders and traps are one shape for two muscles, cut apart by `CLIPS`. The picture is hidden from screen readers, so the same facts always stand beside it in words.

## Related Documentation

- [Moving figures](moving-figures.md)
- [Progress](progress.md)
- [Exercises, plan, machines and bands](exercises-and-plan.md)
- [Logging a workout](logging.md)
