---
name: light-weeks
description: Light weeks (deloads) — the light record and its answers, areas legs/upper/skills, half the sets (goalsOn, lighter, refit), when one is offered (lightReasons), /light screen, light entries left out of flags and targets
tags: [training, plan, recovery, fullstack]
scope: fullstack
last_updated: 31-12-2026
---

# Light weeks

A light day has the same weights with half the sets, and a skill goes one level easier without a band. The app offers, the person decides. The rules are in `src/shared/light.ts`.

## Parts

Legs, upper body and skills tire at different speeds, so each can be light by itself. `areaOf` in `areas.ts` sorts an exercise: a skill is a skill, the rest goes by its muscles.

## What is stored

One `light` record for each answer, with a first day, a number of days and the parts:

| `answer` | Meaning |
| --- | --- |
| `light` | These days are light |
| `usual` | The plan keeps this week light, but it is trained in full, with the numbers of the week before |
| `later` | "Not now": no offer for these parts on these days |

A week with at most 65% of the plan's fullest one is light by itself (`isLightWeek`). It keeps the plan's own numbers and is not halved again.

## From an answer to a workout

- `goalsOn` gives a line of the plan its goal for a day. `newSession` uses it, so a workout that is not saved yet follows every answer by itself.
- A workout that is saved already is changed by `answerLight` through `refit`: only exercises with nothing logged. Taking the answer back restores them.
- A light exercise carries `light: true` in the session. It adds no weight, is never called down, and is left out of flags and charts unless it was the best ever. Targets follow the last full day (`settingOf`).
- Planned sets on Today and `/muscles` count light days as light.

## When one is offered

`lightReasons` looks at each part, on Today and before the first set. The first reason that fits is shown:

1. Skills: the same joint hurt in the last two workouts, both of them.
2. Two exercises of the part went down.
3. Five hard weeks in a row. Weeks whose dates are a guess do not count, and it stays quiet when the plan has a light week within two weeks.

There is no offer while a light week is on or chosen, for two weeks after one, or for a week after "Not now".

## Related Documentation

- [Changing the plan](changing-the-plan.md)
- [Targets and records](targets-and-records.md)
- [Progress](progress.md)
- [Logging a workout](logging.md)
