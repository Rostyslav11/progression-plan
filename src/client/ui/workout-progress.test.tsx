// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import type { Entry, Session } from '@/shared/records';
import { WorkoutProgress } from './workout-progress';

const goal = { sets: 1, from: 5, to: 8 };
const open: Entry = { id: 'a', exercise: 'a', sets: [], goal };
const done: Entry = { ...open, id: 'b', sets: [{ reps: 5 }] };
const skipped: Entry = { ...open, id: 'c', skipped: true };
const session = (...entries: Entry[]): Session => ({ id: '2030-01-01', day: '2030-01-01', title: 'Test', entries });

afterEach(cleanup);

it('says how many exercises are done', () => {
  render(<WorkoutProgress session={session(done, open, open)} />);
  expect(screen.getByText('1 of 3 done')).toBeTruthy();
});

it('does not hold a skipped exercise against the workout', () => {
  render(<WorkoutProgress session={session(done, skipped, open)} />);
  expect(screen.getByText('1 of 2 done, 1 skipped')).toBeTruthy();
});
