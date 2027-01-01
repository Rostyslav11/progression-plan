---
name: moving-figures
description: Moving figures — ExerciseFigure, movements as two poses (MOVES in movements.ts), matching an exercise by name and muscle (which-move.ts), drawing (pose.ts), shared clock, reduced motion
tags: [training, design, animation, frontend]
scope: frontend
last_updated: 01-01-2027
---

# Moving figures

Every exercise shows how it moves, so that it can be told apart at a glance. `ExerciseFigure` stands before the name on Today, when picking an exercise, in the plan, while logging and on `/trend`, and large on `/exercise`. Holds stay still and show their level. Something nobody can guess shows a dumbbell.

## From an exercise to a picture

1. `which-move.ts` finds the movement by the exercise's name, first rule first. Where a word like "curl" or "pull" is not enough, the main muscle decides. For glutes, legs and core there is no fallback: a name that no rule knows shows the dumbbell, because a wrong picture misleads more than none. Nothing is stored, so exercises from an old file and new ones work alike.
2. `movements.ts` holds each movement as two poses: the direction of every limb in degrees at the start and at the end, plus the bench, bar, cable or weight.
3. `pose.ts` turns a moment between the two into outlines, and finds the square that holds the whole movement.

For a skill with levels, `LEGS` in `which-move.ts` puts the legs where that level has them.

## Adding a movement

Add two poses to `MOVES` and a rule that leads to them. `root` is the joint that stays in place: the hand on a bar, the foot on the floor. Small movements get a `zoom`. `other` is a second leg that does something else, and from the front also a second arm: it then keeps its own angles while `reach` leads the working arm. Seen from the front, `lean` bends the figure over and `lever` is a rigid machine arm on a pivot, which the hand follows in a circle. Before drawing a machine, look at a picture of it: which way its arms turn decides the view. The tests draw every movement and check that it moves and fits. Whether it looks right only a person can tell, so look at it in the app.

## Movement on the screen

- A round takes five seconds: two there, a short stop, two back, a short stop. A figure rests at the end of the movement, because that shows best what it is.
- In lists for picking, and large on `/exercise`, it goes on. On Today, in the plan and while logging it moves three rounds and rests, until it comes into view again (`rounds`).
- `moving.ts` runs one clock for all figures, thirty pictures a second, only for those on screen. It writes the outlines straight to the page, not through React.
- With "Reduce Motion" on in the phone's settings nothing moves.
- `--under` is the colour behind a figure. It also draws the thin edge that keeps an arm visible in front of the body, so it has to match the ground.

## Related Documentation

- [Exercises, plan, machines and bands](exercises-and-plan.md)
- [Muscles](muscles.md)
- [Look and Home Screen install](../app-shell/look-and-install.md)
