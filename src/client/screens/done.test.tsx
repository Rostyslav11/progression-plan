// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { localDay } from '@/shared/dates';
import type { Session } from '@/shared/records';
import { here, renderTrained } from '@/test/render';
import { DoneScreen } from './done';

const today = localDay();
const session: Session = {
  id: today,
  day: today,
  title: 'Whole body',
  gym: 'one',
  entries: [
    { id: 'a', exercise: 'bench-press', sets: [{ kg: 42.5, reps: 8 }, { kg: 42.5, reps: 8 }], goal: { sets: 2, from: 5, to: 8 } },
    { id: 'b', exercise: 'lever-raises', sets: [{ reps: 2 }], closed: true },
    { id: 'c', exercise: 'leg-press', sets: [] },
  ],
};

beforeEach(() => vi.stubGlobal('scrollTo', vi.fn()));

it('sums up the workout, asks about pain and finishes it', async () => {
  const { store } = await renderTrained(<DoneScreen />, `/done?day=${today}`, (store) => store.save('session', today, session));
  const [up, down] = within(screen.getByRole('region', { name: 'Results' })).getAllByRole('list');
  expect(up?.textContent).toContain('Bench pressNew record, was 40 kg × 8');
  expect(down?.textContent).toContain('Front lever raises');
  expect(screen.getByRole('heading', { name: 'Next time' })).toBeTruthy();
  await userEvent.click(within(screen.getByRole('group', { name: 'Elbows' })).getByRole('button', { name: 'Bad' }));
  await waitFor(() => expect(store.get('session', today)?.pain).toEqual({ elbows: 2, wrists: 0, shoulders: 0 }));
  await userEvent.click(screen.getByRole('button', { name: 'Finish without the rest' }));
  await waitFor(() => expect(here()).toBe(`/?day=${today}`));
  expect(store.get('session', today)?.finished).toBe(true);
});

it('says when a skill is ready for its next step', async () => {
  const sets = [{ seconds: 6, level: 'tuck' as const }, { seconds: 7, level: 'tuck' as const }];
  const entries = [{ id: 'a', exercise: 'planche-hold', sets, goal: { sets: 3, from: 6, to: 6, bandAfter: 2, levelUp: 1 } }];
  await renderTrained(<DoneScreen />, `/done?day=${today}`, (store) => store.save('session', today, { ...session, entries }));
  expect(screen.getByText('Planche hold, next step: Advanced tuck without a band')).toBeTruthy();
});

it('does not ask about pain for a day of the old log', async () => {
  await renderTrained(<DoneScreen />, '/done?day=2025-03-03');
  expect(screen.queryByRole('heading', { name: 'Any pain today?' })).toBeNull();
  expect(screen.getByText(/^Nothing above last time/)).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy();
});

it('has nothing to sum up without sets', async () => {
  await renderTrained(<DoneScreen />, '/done');
  expect(screen.getByText('No sets logged yet.')).toBeTruthy();
});
