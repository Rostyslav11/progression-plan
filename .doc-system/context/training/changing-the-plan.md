---
name: changing-the-plan
description: The plan page /plan — weekdays, order, adding and removing exercises, sets and reps for all weeks (withAmounts), moving a day, undo, days with their own list, planned sets per muscle
tags: [training, plan, fullstack]
scope: fullstack
last_updated: 31-12-2026
---

# Changing the plan

`/plan` shows the seven weekdays and the sets each muscle gets this week. It is under More, and "Edit" on a workout leads to its weekday. The screen is `src/client/screens/plan.tsx`, the rules are in `src/shared/plan.ts`.

| Address | Shows |
| --- | --- |
| `/plan` | The week |
| `/plan?weekday=5` | One weekday, 1 is Monday: name, exercises, order, another day |
| `/plan?weekday=5&exercise=…` | Sets, reps or seconds, minutes, sets without a band, note |
| `/plan?weekday=5&add=1` | The list to add from |

## What a change reaches

Workouts are records of their own, so those already done never change. A day without a record is made from the plan each time it is opened, so it follows at once.

A coming day that was changed by itself has a record and keeps its own list. `ownLists` finds those without a logged set, and the weekday says so. "Use the plan that day too" deletes that record.

## Sets and reps

A plan can go up from week to week. The page shows the numbers of the current week, and `withAmounts` moves every other week by the same amount, so the climb stays. No week goes under one set, and a week with 0 stays out. All taps on one visit start from the values at the beginning, so going down and up again gives the same weeks back.

A new exercise starts with `defaultGoal` and half the sets in light weeks.

## Moving a day

`moveDay` puts the workout on another weekday. If that one has a workout, the two change places.

## Undo

Removing an exercise and moving a day can be undone while the screen is open. The plan from before the change comes back whole. `changes` on the plan keeps what was changed and when, one line for the same change on one day.

## Related Documentation

- [Exercises, plan, machines and bands](exercises-and-plan.md)
- [Logging a workout](logging.md)
- [Progression](progression.md)
- [Muscles](muscles.md)
