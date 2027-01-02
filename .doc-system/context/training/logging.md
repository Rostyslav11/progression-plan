---
name: logging
description: Logging a workout — session record, Today and LogScreen, set forms (Dial, PartialRep, SkillPanel, bent reps), rest and hold timer, swap, skip, reorder, remove and undo, done screen, pain, old unsure lines
tags: [training, logging, fullstack]
scope: fullstack
last_updated: 02-01-2027
---

# Logging a workout

A workout is one `session` record. Its entries are the exercises, each with its goal and its sets. The id of a session logged in the app is the day, so there is one a day.

## From plan to session

`useWorkout(day)` in `src/client/training.ts` returns what was logged, or a session made from the plan (`newSession` in `src/shared/workout.ts`). A planned session is **not saved until the first change**. So [a plan can be changed](changing-the-plan.md) freely, and an untouched day leaves no trace.

Edits are small pure functions in `workout.ts` (`addSet`, `skipEntry`, `doLater`, …), given to `store.update`. It runs them one after another on the latest version, so two quick taps cannot lose a set.

Today is headed by the name of the workout, with its date above. The next exercise stands on an orange card with "Start" and "Skip this one", and the rest follow in the list.

Once a set is logged, `WorkoutProgress` says how many exercises and sets are done, and its round button goes on with the next exercise. Skipped ones do not count against the workout.

## The logging screen

`src/client/screens/log.tsx`, opened as `/log?day=…&entry=…`. The next set is filled in already (`draftSet`), so a normal set is one tap on "Save set". The form depends on the exercise:

| Exercise | Form |
| --- | --- |
| Lift, or plain reps | `Dial`: the arc fills up to the target. `PartialRep` beside the weight sets part of a rep, kept as a decimal, 7.6 |
| `levels` | `SkillPanel`: figure, level, band, then a `Dial` |
| `measure: 'hold'` | `Dial` with seconds, with a timer that gives 5 seconds to get into position |
| `bent` | `Dial` for straight legs, `Stepper` for bent knees |

- The line under the name says which exercise of the workout it is, and its muscles.
- Record, last time and target always belong to the level, band and machine on screen.
- A second tap within 400 ms is the same tap.
- The rest clock (`src/client/rest.ts`) stores when the rest ends, not how much is left, so it is right after the phone was locked. 90 seconds after skills, 2 minutes after lifts, 3 after pull-ups and dips.
- Tapping a saved set corrects or deletes it.
- The dial shrinks with `--free` in `globals.css`, and screens under 720px get tighter cards, so number, weight and "Save set" fit without scrolling, also in Safari with its bars.

## Leaving the plan

`/swap` offers exercises for the same muscles, for today or from now on. "From now on" also changes the `plan` record and notes the change with its date. 

## Skipping

- On Today every exercise without a set has a skip button (on the next one it reads "Skip this one"), which then brings it back. In the log screen "Skip today" stands beside "Save set 1" until the first set is saved, and on `/swap`. The entry stays, marked `skipped`. Opening it again offers "Bring it back".
- "Skip day" among the buttons under the next exercise marks every entry (`skipAll`), on past and coming days too. The session has no flag of its own: it is skipped when every entry is and no set was done (`isSkipped`). "Bring it back" undoes it for all exercises.
- The week, Past workouts and the report show such a day as skipped. It counts for nothing else.
- Once a set is logged, "Finish workout" ends the day early instead.

## Changing the list

"Edit" among the buttons under the next exercise shows a grip and a "Remove" button on every exercise. "Remove from this workout" at the bottom of an exercise does the same. "Add an exercise" and "Edit" also work on past and coming days.

- Dragging a row by its grip changes the order of that day only. "Use this order every Monday" gives it to the plan as well (`orderInPlan`). Exercises that are only in the plan keep their place there.
- `SortList` (`src/client/ui/sort-list.tsx`) is the draggable list: it writes the movement straight to the rows, scrolls the page near the edges, and also takes the arrow keys.
- Removing takes the sets with it, so it offers "Undo" (`src/client/removed.ts`), which puts the exercise back in its old place. The offer goes when another screen opens.
- An exercise that is in the plan can then be taken out of every such weekday (`removeFromPlan`). Undo restores the plan too. "Change every Monday" opens that weekday of the plan.
- An exercise that was never logged and is not in the plan can be deleted from the list in `/swap`. Any other stays, because old workouts point at it.

## After the last set

`/done` lists the exercises as Up, Steady, Down and New (`src/shared/summary.ts`), says what comes next time and asks about pain in elbows, wrists and shoulders: none, mild, bad or stop, saved as 0 to 3. Finishing only sets a flag. The day can still be changed.

## Old lines

An entry from an old log can be `unsure`, with the original text in `raw`. It counts for nothing until the owner confirms, corrects or drops it. They are listed under More, Past workouts, "To check".

## Related Documentation

- [Light weeks](light-weeks.md)
- [Changing the plan](changing-the-plan.md)
- [Progression](progression.md)
- [Targets and records](targets-and-records.md)
- [Exercises, plan, machines and bands](exercises-and-plan.md)
- [Sync](../data-sync/sync.md)
- [Look and Home Screen install](../app-shell/look-and-install.md)
