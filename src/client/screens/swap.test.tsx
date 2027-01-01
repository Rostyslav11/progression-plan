// @vitest-environment jsdom
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { addDays, localDay } from '@/shared/dates';
import { navigate } from '../router';
import type { Store } from '../store';
import { here, renderTrained } from '@/test/render';
import { SwapScreen } from './swap';

const today = localDay();
const tap = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }));
const names = (store: Store) => store.get('session', today)?.entries.map((entry) => entry.exercise);
const open = (entry?: string) => renderTrained(<SwapScreen />, `/swap?day=${today}${entry ? `&entry=${entry}` : ''}`);

beforeEach(() => vi.stubGlobal('scrollTo', vi.fn()));

describe('swapping an exercise', () => {
  it('offers what trains the same muscles, for today only', async () => {
    const { store } = await open('bench-press');
    expect(screen.getByText('These train the same muscles.')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Dumbbell press/ }).querySelector('.moving-figure')).toBeTruthy();
    await tap(/Dumbbell press/);
    await tap('Swap for today');
    await waitFor(() => expect(names(store)).toEqual(['planche-hold', 'lever-raises', 'dumbbell-press', 'leg-press']));
    expect(here()).toMatch(/^\/log\?/);
    expect(store.get('plan', 'app')?.changes).toBeUndefined();
  });

  it('changes the plan when asked to', async () => {
    const { store } = await open('bench-press');
    await tap(/Dumbbell press/);
    await tap('From now on');
    await tap('Swap from now on');
    await waitFor(() => expect(names(store)).toContain('dumbbell-press'));
    expect(store.get('plan', 'app')?.changes).toHaveLength(1);
  });

  it('skips one, or puts it off', async () => {
    const { store } = await open('planche-hold');
    await tap('Do it later');
    await waitFor(() => expect(names(store)?.at(-1)).toBe('planche-hold'));
    expect(here()).toBe(`/?day=${today}`);
    act(() => navigate(`/swap?day=${today}&entry=planche-hold`));
    await tap('Skip today');
    await waitFor(() => expect(store.get('session', today)?.entries.at(-1)?.skipped).toBe(true));
  });

  it('says so when the phone cannot store it', async () => {
    const { store } = await open('planche-hold');
    vi.spyOn(store, 'update').mockRejectedValue(new Error('full'));
    await tap('Skip today');
    expect(await screen.findByRole('alert')).toBeTruthy();
  });
});

describe('adding an exercise', () => {
  it('finds one by name', async () => {
    const { store } = await open();
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search exercises' }), 'pull');
    expect(screen.queryByRole('button', { name: /Bench press/ })).toBeNull();
    await tap(/Pull-ups/);
    await tap('Add it');
    await waitFor(() => expect(names(store)?.at(-1)).toBe('pull-ups'));
  });

  it('finds a common one that was never used here, and puts it on the list', async () => {
    const { store } = await open();
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search exercises' }), 'squat');
    expect(screen.queryByRole('heading', { name: 'Not in your list yet' })).toBeNull();
    await tap(/^Goblet squat/);
    // Not on the list yet, so there is nothing to delete from it.
    expect(screen.queryByRole('button', { name: /^Delete/ })).toBeNull();
    await tap('Add it');
    await waitFor(() => expect(names(store)?.at(-1)).toBe('goblet-squat'));
    expect(store.get('exercise', 'goblet-squat')?.name).toBe('Goblet squat');
  });

  it('shows the own exercises first', async () => {
    await open();
    const title = screen.getByRole('heading', { name: 'Not in your list yet' });
    const isBefore = (name: RegExp) => Boolean(title.compareDocumentPosition(screen.getByRole('button', { name })) & Node.DOCUMENT_POSITION_PRECEDING);
    expect([isBefore(/^Pull-ups/), isBefore(/^Push-ups/)]).toEqual([true, false]);
    // Typing the name of a common one does not offer to make it again.
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search exercises' }), 'push-ups');
    expect(screen.queryByRole('button', { name: 'Create it' })).toBeNull();
  });

  it('goes back to the list on a coming day, where there is nothing to log yet', async () => {
    const day = addDays(today, 1);
    const { store } = await renderTrained(<SwapScreen />, `/swap?day=${day}`);
    await tap(/Pull-ups/);
    await tap('Add it to this day');
    await waitFor(() => expect(store.get('session', day)?.entries.at(-1)?.exercise).toBe('pull-ups'));
    expect(here()).toBe(`/?day=${day}`);
  });

  it('deletes one that was made by mistake, but none that was ever used', async () => {
    const { store } = await open();
    await tap(/Bench press/);
    expect(screen.queryByRole('button', { name: /^Delete/ })).toBeNull();
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search exercises' }), 'Tpyo');
    await tap('Create it');
    await userEvent.click(await screen.findByRole('button', { name: 'Delete Tpyo from the list' }));
    await waitFor(() => expect(store.get('exercise', 'tpyo')).toBeNull());
    expect(screen.queryByRole('button', { name: 'Add it' })).toBeNull();
  });

  it('makes a new one that uses the body weight', async () => {
    const { store } = await open('bench-press');
    await tap('Add extra');
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search exercises' }), 'Ring dips');
    await userEvent.click(screen.getByRole('checkbox'));
    await tap('Create it');
    await userEvent.click(await screen.findByRole('button', { name: 'Add it' }));
    await waitFor(() => expect(names(store)?.at(-1)).toBe('ring-dips'));
    expect(store.get('exercise', 'ring-dips')).toEqual({ id: 'ring-dips', name: 'Ring dips', measure: 'weight', bodyweight: true });
  });
});
