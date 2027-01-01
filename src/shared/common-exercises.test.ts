import { describe, expect, it } from 'vitest';
import { moveNameOf } from '@/client/ui/which-move';
import { COMMON_EXERCISES, commonBesides, musclesText } from './common-exercises';
import { RECORD_SCHEMAS, type Exercise } from './records';

describe('the common exercises', () => {
  it('can each be saved as they are, under an id of their own', () => {
    for (const exercise of COMMON_EXERCISES) expect(RECORD_SCHEMAS.exercise.parse(exercise)).toEqual(exercise);
    expect(new Set(COMMON_EXERCISES.map(({ id }) => id)).size).toBe(COMMON_EXERCISES.length);
  });

  it('each show how they are done, except the ones held still', () => {
    expect(COMMON_EXERCISES.filter((exercise) => !moveNameOf(exercise)).map(({ name }) => name)).toEqual(['Plank', 'Side plank']);
  });

  it('each say what they are for', () => {
    expect(COMMON_EXERCISES.filter((exercise) => !musclesText(exercise))).toEqual([]);
    expect(musclesText({ muscles: { quads: 1, glutes: 1, adductors: 0.5 } })).toBe('Quads and glutes');
    expect(musclesText({})).toBe('');
  });

  it('leave out what somebody has already, also under another id', () => {
    const own: Exercise[] = [
      { id: 'squat', name: 'My squat', measure: 'weight' },
      { id: 'bw-dips', name: 'DIPS', measure: 'weight' },
    ];
    const left = commonBesides(own).map(({ id }) => id);
    expect(left).toHaveLength(COMMON_EXERCISES.length - 2);
    expect(left).not.toContain('squat');
    expect(left).not.toContain('dips');
  });
});
