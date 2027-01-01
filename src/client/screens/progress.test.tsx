// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { addDays, localDay } from '@/shared/dates';
import type { LoggedSet } from '@/shared/records';
import { here, renderScreen, renderTrained, stubMedia } from '@/test/render';
import type { Store } from '../store';
import { ProgressScreen } from './progress';

const today = localDay();
const on = (ago: number, sets: Record<string, LoggedSet[]>) => async (store: Store) => {
  const day = addDays(today, -ago);
  const entries = Object.entries(sets).map(([exercise, list]) => ({ id: exercise, exercise, sets: list }));
  await store.save('session', day, { id: day, day, title: 'Test', entries });
};
const both = (...steps: ((store: Store) => Promise<void>)[]) => async (store: Store) => {
  for (const step of steps) await step(store);
};
const section = (name: string) => screen.queryByRole('region', { name });
const rows = (name: string) => within(section(name)!).getAllByRole('link').map((row) => row.textContent);

beforeEach(() => vi.stubGlobal('scrollTo', vi.fn()));

it('puts what goes up above the bar, and the rest below it', async () => {
  await renderTrained(
    <ProgressScreen />,
    '/progress',
    both(
      on(1, { 'bench-press': [{ kg: 42.5, reps: 7 }], 'lever-raises': [{ reps: 3 }], 'pull-ups': [{ kg: 5, reps: 5 }], 'leg-press': [{ kg: 90, reps: 5 }] }),
      on(3, { 'leg-press': [{ kg: 90, reps: 5 }] }),
    ),
  );
  expect(rows('Up')).toEqual(['Bench pressWas 40 kg × 842.5 kg × 7']);
  expect(rows('Steady')).toEqual(['Front lever raisesBest 3 + 13 reps']);
  expect(rows('Down')).toEqual(['Leg pressWas 90 kg × 9, 1 week before90 kg × 5']);
  expect(rows('New')).toEqual(['Pull-upsFirst time5 kg × 5', 'Planche hold, tuckFirst time5 s']);
  expect(screen.queryByText(/Your weight is going down/)).toBeNull();
});

it('sums up how many go where, and a tap goes to them', async () => {
  const scrolled = vi.fn();
  Element.prototype.scrollIntoView = function () {
    scrolled(this.id);
  };
  stubMedia();
  await renderTrained(<ProgressScreen />, '/progress', on(1, { 'bench-press': [{ kg: 42.5, reps: 7 }] }));
  const summary = within(screen.getByRole('group', { name: 'Summary' }));
  expect(summary.getByRole('button', { name: '1 Up' })).toBeTruthy();
  expect(summary.getByRole('button', { name: '0 Down' })).toHaveProperty('disabled', true);
  await userEvent.click(summary.getByRole('button', { name: '1 Up' }));
  expect(scrolled).toHaveBeenCalledWith('Up');
});

it('counts steady as good while the body weight drops', async () => {
  const weights = async (store: Store) => {
    for (let ago = 0; ago < 14; ago += 1) await store.save('bodyweight', addDays(today, -ago), { day: addDays(today, -ago), kg: ago < 7 ? 70 : 70.4 });
  };
  await renderTrained(<ProgressScreen />, '/progress', both(on(1, { 'lever-raises': [{ reps: 3 }] }), weights));
  expect(screen.getByText('Your weight is going down, so steady counts as good.')).toBeTruthy();
});

it('keeps what was not done for four weeks out of the way, and opens one exercise', async () => {
  await renderTrained(<ProgressScreen />, '/progress', on(40, { 'pull-ups': [{ kg: 5, reps: 5 }] }));
  const older = screen.getByText('Not done for 4 weeks (1)').closest('details')!;
  expect(within(older).getByText('Pull-ups')).toBeTruthy();
  await userEvent.click(screen.getByRole('link', { name: /Leg press/ }));
  expect(here()).toBe('/trend?exercise=leg-press');
});

it('says what to do before there is anything to show', async () => {
  await renderScreen(<ProgressScreen />);
  expect(screen.getByText(/^Log an exercise twice/)).toBeTruthy();
  expect(screen.queryByRole('link', { name: /Skill levels/ })).toBeNull();
});
