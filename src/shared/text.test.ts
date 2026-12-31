import { expect, it } from 'vitest';
import { listText } from './text';

it('writes a list the way a person would', () => {
  expect(listText([])).toBe('');
  expect(listText(['Chest'])).toBe('Chest');
  expect(listText(['Chest', 'Front delts'])).toBe('Chest and front delts');
  expect(listText(['Chest', 'Front delts', 'Triceps'])).toBe('Chest, front delts and triceps');
});
