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

it('says how many exercises and sets are done, and leads to the next one', () => {
  render(<WorkoutProgress session={session(done, open, { ...open, goal: { ...goal, sets: 3 } })} next="/log?entry=a" />);
  expect(screen.getByText('1 of 3 exercises done')).toBeTruthy();
  expect(screen.getByText('/5 sets').textContent).toBe('1/5 sets');
  expect(screen.getByRole('link', { name: 'Go on with the workout' }).getAttribute('href')).toBe('/log?entry=a');
});

it('does not hold a skipped exercise against the workout', () => {
  render(<WorkoutProgress session={session(done, skipped)} next={null} />);
  expect(screen.getByText('1 of 1 exercises done')).toBeTruthy();
  expect(screen.getByText('1 skipped')).toBeTruthy();
  expect(screen.getByText('/1 sets').textContent).toBe('1/1 sets');
  expect(screen.queryByRole('link')).toBeNull();
});
