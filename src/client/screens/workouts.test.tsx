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
