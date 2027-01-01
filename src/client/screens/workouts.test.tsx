// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { addDays, localDay } from '@/shared/dates';
import { renderScreen, renderTrained } from '@/test/render';
import { WorkoutsScreen } from './workouts';

it('lists past workouts, newest first, and those with a line to check', async () => {
  await renderTrained(<WorkoutsScreen />);
  const links = screen.getAllByRole('link').map((link) => link.getAttribute('href'));
  expect(links).toEqual([`/?day=${addDays(localDay(), -7)}`, '/?day=2025-03-03']);
  expect(screen.getByRole('heading', { name: 'March 2025' })).toBeTruthy();
  await userEvent.click(screen.getByRole('button', { name: 'To check' }));
  expect(screen.getAllByRole('link')).toHaveLength(1);
  expect(screen.getByRole('link', { name: /Push.*About 3 Mar.*1 to check/ })).toBeTruthy();
  expect(screen.getByText(/^1 line needs a look/)).toBeTruthy();
});

it('is empty at first', async () => {
  await renderScreen(<WorkoutsScreen />);
  expect(screen.getByText('Your workouts will show up here')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'To check' })).toBeNull();
});

it('says which workouts were a deload', async () => {
  const day = addDays(localDay(), -1);
  await renderScreen(<WorkoutsScreen />, async (store) => {
    await store.save('session', day, { id: day, day, title: 'Legs', entries: [{ id: 'a', exercise: 'leg-press', sets: [{ kg: 50, reps: 8 }], light: true }] });
  });
  expect(screen.getByRole('link', { name: /Legs.*1 exercises, deload/ })).toBeTruthy();
});

it('lists a skipped day as skipped, but not one that is still to come', async () => {
  const skip = (day: string) => ({ id: day, day, title: 'Legs', entries: [{ id: 'a', exercise: 'leg-press', sets: [], skipped: true as const }] });
  await renderScreen(<WorkoutsScreen />, async (store) => {
    for (const ahead of [-1, 1]) await store.save('session', addDays(localDay(), ahead), skip(addDays(localDay(), ahead)));
  });
  expect(screen.getAllByRole('link', { name: /Legs.*skipped/ })).toHaveLength(1);
});
