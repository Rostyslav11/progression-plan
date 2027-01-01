---
name: exercises-and-plan
description: Exercise, plan, machine and bands records, common exercises to start from — measure, levels, bent, sameGymOnly, step, muscles, weekly values, Technogym list in machines.ts, light to strong bands
tags: [training, plan, machines, shared]
scope: shared
last_updated: 01-01-2027
---

# Exercises, plan, machines and bands

What a person trains is data, not code. It comes in [from a file](files.md) or is made in the app. The schemas in `src/shared/records.ts` explain each field.

- **`exercise`**: `measure` is weight, reps or hold. The other fields switch parts of the logging screen on, for example `levels`, `bent` and `eachSide`. `muscles` holds 1 for a main muscle and 0.5 for a helping one. Swap suggestions and the [sets per muscle](muscles.md) use it. `path` and `pathAt` are [steps of your own](progression.md).
- **Common exercises:** `src/shared/common-exercises.ts` lists what most gyms have, with muscles and weight steps, so that an empty profile has something to pick from. The search shows them below the person's own, and finds them by muscle too. One becomes a record when it is used (`keepExercise`), not when it is tapped. One whose id or name the person already has stays hidden.
- **`plan`** (id `app`): days by weekday. `sets`, `from` and `to` hold one value, or one for each week. The last value covers the weeks after it. 0 sets leaves the exercise out that week, unless it has `minutes`. After the last week the plan starts over. The owner changes it on [the plan page](changing-the-plan.md).
- **`machine`**: only machines the owner has touched are records. `src/shared/machines.ts` lists the Technogym ones to pick from. `mine` means it stands in the current gym, `setup` is the seat and pads.
- **`bands`** (id `app`): one list from light to strong. The order matters: a lighter band for the same hold is progress. Kilograms are optional, because many bands only have a colour. A band that was used cannot be removed.

Levels are fixed in `src/shared/levels.ts`, from tuck to full, for planche and front lever. The figures of the holds are in `src/client/ui/figure-paths.ts`, those of all [movements](moving-figures.md) in `movements.ts`.

## Related Documentation

- [Changing the plan](changing-the-plan.md)
- [Logging a workout](logging.md)
- [Targets and records](targets-and-records.md)
- [Progression](progression.md)
- [Loading and saving a file](files.md)
