---
name: light-weeks
description: Light weeks and deload days — the button on a day (setDeload, remark, isDeload), the light record and its answers, areas legs/upper/skills, half the sets (goalsOn, lighter, refit), the reminder after 4 and 6 weeks (deloadReminder), plan weeks only suggest one, /light screen, light entries left out of flags and targets
tags: [training, plan, recovery, fullstack]
scope: fullstack
last_updated: 01-01-2027
---

# Light weeks and deload days

The code says light, the screens say deload, which is the word the owner uses. A light day has the same weights with half the sets, and a skill goes one level easier without a band. The person decides, also in the middle of a workout. The app only reminds. The rules are in `src/shared/light.ts`.

## Parts

Legs, upper body and skills tire at different speeds, so each can be light by itself. `areaOf` in `areas.ts` sorts an exercise: a skill is a skill, the rest goes by its muscles.

## What is stored

One `light` record for each answer, with a first day, a number of days and the parts:

| `answer` | Meaning |
| --- | --- |
| `light` | These days are light |
| `usual` | One day in full inside a longer light time |
| `later` | The reminder is closed for these days |

The answer for the shortest time wins (`modeOn`), so one day can differ from its week.

A week with at most 65% of the sets of the plan's fullest one is a suggestion, never light by itself (`isLightWeek`). Until it is chosen it has the numbers of the last full week (`fullWeek`). Once chosen it has the plan's own numbers, which are not halved again.

## From an answer to a workout

- `goalsOn` gives a line of the plan its goal for a day. `newSession` uses it, so a workout that is not saved yet follows every answer by itself.
- A workout that is saved already is changed by `answerLight` through `refit`: only exercises with nothing logged. Taking the answer back restores them.
- A light exercise carries `light: true` in the session. It adds no weight, is never called down, and is left out of flags and charts unless it was the best ever. Targets follow the last full day (`settingOf`).
- Planned sets on Today and `/muscles` count light days as light.

## One day, from the day itself

The switch "Deload day" stands under the title of every workout on Today: a coming one, one that is running, and one that is over, because some only turn out to be a deload. `setDeload` saves a `light` answer for that one day and all parts (`deloadOf`), then marks the saved workout with `remark`. Unlike `refit`, that also marks exercises that were logged or skipped, and finished workouts. What was logged and its goal stay.

- Less weight is fine too. The app fills in the usual weight, and nothing that is logged on a light day counts as a drop.
- A second tap takes it back. In a longer light time that saves a `usual` answer for that one day.
- `isDeload` is true when all that was done was light. It shows in the week, in the summary, under Past workouts and in the report.
- An exercise added or swapped on such a day is light too.

## The reminder

`deloadReminder` counts the full weeks in a row before this one and shows a card on Today, before the first set. It changes nothing by itself.

| Kind | When | Closed until |
| --- | --- | --- |
| `gentle` | 4 or 5 weeks | It becomes strong |
| `strong` | 6 weeks or more | A week later |
| `plan` | The plan suggests a light week now | The end of that week |

A week counts as a deload when at least half of its workouts were one. A week without training ends the count too, and so does one whose dates are a guess. There is no reminder in a week that is a deload so far, or once a light week is chosen.

## Related Documentation

- [Changing the plan](changing-the-plan.md)
- [Targets and records](targets-and-records.md)
- [Progress](progress.md)
- [Logging a workout](logging.md)
