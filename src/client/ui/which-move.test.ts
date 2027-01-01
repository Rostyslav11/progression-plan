import { describe, expect, it } from 'vitest';
import type { Exercise } from '@/shared/records';
import { MOVES } from './movements';
import { drawMove } from './pose';
import { moveNameOf, moveOf } from './which-move';

const named = (name: string, muscles?: Exercise['muscles'], skill?: Exercise['skill']) => moveNameOf({ name, muscles, skill });

describe('which movement an exercise is', () => {
  it.each([
    ['Bench press', 'bench-press'],
    ['Smith incline press', 'incline-press'],
    ['Push-ups', 'push-up'],
    ['Weighted chin-ups', 'pull-up'],
    ['Weighted dips', 'dip'],
    ['Cable chest flies', 'cable-fly'],
    ['Pec fly machine', 'chest-fly'],
    ['Multifly machine chest flies', 'multi-fly'],
    ['Standing multi fly', 'multi-fly'],
    ['Rear delt fly', 'rear-fly'],
    ['Rear delt cable pull', 'rear-fly'],
    ['Rear delt archer pull', 'archer-pull'],
    ['Cable archer row', 'archer-pull'],
    ['Archer push-ups', 'push-up'],
    ['Archer pull-ups', 'pull-up'],
    ['Bulgarian split squat', 'split-squat'],
    ['Front squat', 'squat'],
    ['One-leg press', 'one-leg-press'],
    ['Leg press', 'leg-press'],
    ['Calf raises', 'calf-raise'],
    ['Calf press (leg press)', 'calf-press'],
    ['Seated leg curls', 'seated-leg-curl'],
    ['Lying leg curls', 'lying-leg-curl'],
    ['Hip abduction', 'abduction'],
    ['Abs curl machine', 'crunch'],
    ['Dragon flag', 'dragon-flag'],
    ['Glute step-downs', 'step-down'],
    ['Step-ups', 'step-up'],
    ['Walking lunges', 'lunge'],
    ['One-leg RDL at the wall', 'wall-deadlift'],
    ['Rdl one leg wall', 'wall-deadlift'],
    ['One-leg RDL', 'one-leg-deadlift'],
    ['Romanian deadlift', 'romanian-deadlift'],
    ['Deadlift', 'deadlift'],
    ['Goblet squat', 'goblet-squat'],
    ['Glute bridge', 'glute-bridge'],
    ['Leg raises on the bench', 'bench-leg-raise'],
    ['Hanging leg raises', 'leg-raise'],
    ['Crunches', 'floor-crunch'],
    ['Cable crunch', 'cable-crunch'],
    ['Cable face pulls', 'face-pull'],
    ['Dumbbell flies', 'dumbbell-fly'],
    ['Kelso shrugs', 'kelso-shrug'],
  ])('%s, by its name', (name, move) => {
    expect(named(name)).toBe(move);
  });

  it('reads the same word by the muscle it is for', () => {
    expect(named('Cross curl', { hamstrings: 1 })).toBe('lying-leg-curl');
    expect(named('Cross curl', { biceps: 1, forearms: 0.5 })).toBe('curl');
    expect(named('Low pull', { lats: 1 })).toBe('pulldown');
    expect(named('Low pull', { 'upper-back': 1, lats: 0.5 })).toBe('row');
  });

  it('shows a kickback for the muscle it is for, and no wrong picture for what it does not know', () => {
    expect(named('Cable kickbacks', { glutes: 1 })).toBe('cable-kickback');
    expect(named('Dumbbell kickbacks', { triceps: 1 })).toBe('kickback');
    expect(named('Frog pumps', { glutes: 1 })).toBeNull();
    expect(named('Nordics', { hamstrings: 1 })).toBeNull();
    expect(named('Russian twist', { core: 1 })).toBeNull();
  });

  it('goes by words when a new exercise names no muscle', () => {
    expect(named('Hammer curls')).toBe('curl');
    expect(named('Rope push-down')).toBe('pushdown');
    expect(named('Machine row')).toBe('row');
    expect(named('Farmer walk')).toBeNull();
  });

  it('knows the skills, and leaves holds still', () => {
    expect(named('Tuck planche push-ups', undefined, 'planche')).toBe('planche-push-up');
    expect(named('Planche hold', { 'front-delts': 1 }, 'planche')).toBeNull();
    expect(named('Front lever pull-ups', undefined, 'front-lever')).toBe('lever-pull-up');
    expect(named('Front lever hold', undefined, 'front-lever')).toBeNull();
    expect(named('Side plank', { core: 1 })).toBeNull();
    expect(named('One-arm handstand', undefined, 'handstand')).toBe('one-arm-handstand');
  });
});

describe('how it is drawn', () => {
  const pullUps: Exercise = { id: 'lever-pull-up', name: 'Front lever pull-ups', measure: 'reps', skill: 'front-lever', levels: true };

  it('holds the legs as the level asks', () => {
    const at = (level: Parameters<typeof moveOf>[1]) => drawMove(moveOf(pullUps, level)!, 0);
    expect(at('tuck').body).not.toBe(at('full').body);
    expect(at('full').far).toBe('');
    // One leg to each side, so the far one shows.
    expect(at('straddle').far).not.toBe('');
  });

  it('gives a dumbbell press dumbbells, and hangs a weight on the belt only when one is logged', () => {
    expect(moveOf({ name: 'Dumbbell press', measure: 'weight' })?.holds).toBe('dumbbell');
    expect(moveOf({ name: 'Bench press', measure: 'weight' })?.holds).toBe('plate');
    expect(moveOf({ name: 'Pull-ups', measure: 'weight' })).toBe(MOVES['pull-up']);
    expect(drawMove(moveOf({ name: 'Pull-ups', measure: 'reps' })!, 0).weights).toBe('');
    expect(drawMove(moveOf({ name: 'Glute bridge', measure: 'reps' })!, 0).weights).toBe('');
    expect(drawMove(moveOf({ name: 'Glute bridge', measure: 'weight' })!, 0).weights).not.toBe('');
    expect(drawMove(moveOf({ name: 'Hip thrust', measure: 'weight' })!, 0).weights).not.toBe('');
  });

  it('has no picture for what it does not know', () => {
    expect(moveOf({ name: 'Farmer walk', measure: 'weight' })).toBeNull();
  });
});
