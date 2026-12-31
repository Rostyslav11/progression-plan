// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { localDay } from '@/shared/dates';
import { here, renderScreen, renderTrained } from '@/test/render';
import { MachinesScreen } from './machines';

const today = localDay();
const tap = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }));
const search = () => screen.getByRole('searchbox', { name: 'Search machines' });

beforeEach(() => vi.stubGlobal('scrollTo', vi.fn()));

it('picks another machine for an exercise and remembers it for the gym', async () => {
  const { store } = await renderTrained(<MachinesScreen />, `/machines?day=${today}&entry=leg-press`);
  expect(screen.getByText('In use')).toBeTruthy();
  await tap('All machines');
  await userEvent.type(search(), 'leg curl');
  await userEvent.click(screen.getAllByRole('button', { name: /^Leg Curl/ })[0]!);
  await tap('Use Leg Curl');
  await waitFor(() => expect(here()).toBe(`/log?day=${today}&entry=leg-press`));
  const used = store.get('session', today)?.entries.find((entry) => entry.id === 'leg-press')?.machine;
  expect(store.get('machine', used!)).toMatchObject({ name: 'Leg Curl', mine: true });
});

it('keeps the seat setting', async () => {
  const { store } = await renderTrained(<MachinesScreen />, `/machines?day=${today}&entry=leg-press`);
  const box = screen.getByRole('textbox', { name: 'Your settings on Leg Press' });
  await userEvent.clear(box);
  await userEvent.type(box, 'Seat 6');
  await userEvent.tab();
  await waitFor(() => expect(store.get('machine', 'leg-press')?.setup).toBe('Seat 6'));
  await userEvent.clear(screen.getByRole('textbox', { name: 'Your settings on Leg Press' }));
  await userEvent.tab();
  await waitFor(() => expect(store.get('machine', 'leg-press')).not.toHaveProperty('setup'));
});

it('lists every machine before one is chosen, and adds one that is missing', async () => {
  window.history.replaceState(null, '', '/machines');
  const { store } = await renderScreen(<MachinesScreen />);
  expect(screen.getAllByRole('listitem').length).toBeGreaterThan(50);
  await tap('At my gym');
  expect(screen.getByText('Nothing here yet. Look under All machines.')).toBeTruthy();
  await userEvent.type(search(), 'Old pulley');
  await tap('Add “Old pulley”');
  await waitFor(() => expect(store.get('machine', 'old-pulley')).toEqual({ id: 'old-pulley', name: 'Old pulley', mine: true }));
  await tap('All machines');
  await tap('At my gym: Old pulley');
  await waitFor(() => expect(store.get('machine', 'old-pulley')?.mine).toBe(false));
});
