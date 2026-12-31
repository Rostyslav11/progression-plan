// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { renderScreen, renderTrained } from '@/test/render';
import type { Store } from '../store';
import { BandsScreen } from './bands';

const tap = (name: string) => userEvent.click(screen.getByRole('button', { name }));
const names = (store: Store) => store.get('bands', 'app')?.list.map((band) => band.name);

it('adds bands by colour, with kilograms only when they are known', async () => {
  const { store } = await renderScreen(<BandsScreen />);
  await tap('Add light green band');
  await waitFor(() => expect(names(store)).toEqual(['Light green']));
  await tap('Red');
  await userEvent.type(screen.getByRole('textbox'), '7,5');
  await tap('Add red band');
  await tap('Add red band');
  await waitFor(() => expect(names(store)).toEqual(['Light green', 'Red', 'Red 2']));
  expect(store.get('bands', 'app')?.list[1]).toMatchObject({ id: 'red', kg: 7.5 });
  expect(screen.getByText('7.5 kg. Not used yet')).toBeTruthy();
});

it('keeps the bands from light to strong', async () => {
  const { store } = await renderTrained(<BandsScreen />);
  await tap('Green is lighter');
  await waitFor(() => expect(names(store)).toEqual(['Green', 'Gray']));
  await tap('Green is stronger');
  await waitFor(() => expect(names(store)).toEqual(['Gray', 'Green']));
});

it('only removes a band that was never used', async () => {
  const { store } = await renderTrained(<BandsScreen />);
  expect(screen.getByText('Used on 1 day')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Remove Green' })).toBeNull();
  await tap('Remove Gray');
  await waitFor(() => expect(names(store)).toEqual(['Green']));
});
