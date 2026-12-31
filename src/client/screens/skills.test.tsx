// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { renderTrained } from '@/test/render';
import { SkillsScreen } from './skills';

beforeEach(() => vi.stubGlobal('scrollTo', vi.fn()));

const levels = () => within(screen.getByRole('list', { name: 'Levels' })).getAllByRole('listitem').map((item) => item.textContent);

it('says for every skill where it is now and what comes next', async () => {
  await renderTrained(<SkillsScreen />, '/skills', async (store) => {
    await store.update('exercise', 'lever-raises', (exercise) => ({ ...exercise!, path: ['With a band', 'Alone', 'With ankle weights'], pathAt: 1 }));
  });
  const cards = within(screen.getByRole('region', { name: 'Now and next' }))
    .getAllByRole('listitem')
    .map((item) => within(item));
  expect(cards).toHaveLength(2);
  expect(cards[0]!.getByRole('link', { name: /^Planche hold ?5 s, tuck/ }).getAttribute('href')).toBe('/trend?exercise=planche-hold');
  expect(cards[0]!.getByText('When both sets reach 6 s without a band').nextSibling?.textContent).toBe('Advanced tuck without a band');
  expect(cards[1]!.getByRole('link', { name: /^Front lever raises ?3 \+ 1 reps ?Alone$/ })).toBeTruthy();
  expect(cards[1]!.getByText('With ankle weights')).toBeTruthy();
});

it('goes from full down to tuck, with what was reached', async () => {
  await renderTrained(<SkillsScreen />, '/skills');
  expect(levels()).toEqual([
    'FullNot logged',
    'Half layNot logged',
    'StraddleNot logged',
    'Super advanced tuckNot logged',
    'Advanced tuckPlanche hold 6 s, green band',
    'TuckPlanche hold 5 sNow',
  ]);
  await userEvent.click(screen.getByRole('button', { name: 'Front lever' }));
  expect(levels().slice(0, 2)).toEqual(['FullFront lever raises 3 reps', 'Half layFront lever raises 1 rep']);
});
