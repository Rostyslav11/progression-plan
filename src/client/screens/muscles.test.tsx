// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { addDays, localDay } from '@/shared/dates';
import { lastWeek } from '@/test/sample';
import { renderTrained } from '@/test/render';
import { MusclesScreen } from './muscles';

const today = localDay();
const row = (name: RegExp) => screen.getByRole('button', { name });
/** What is lit on the picture of the body. */
const lit = () => new Set([...document.querySelectorAll<SVGElement>('.body-map path[style]')].map((part) => part.dataset.muscle));

beforeEach(() => vi.stubGlobal('scrollTo', vi.fn()));

it('shows what the plan asks of each muscle this week', async () => {
  await renderTrained(<MusclesScreen />, '/muscles');
  // Three holds and two bench press sets, which count half, on seven days.
  expect(row(/^Front delts/).textContent).toBe('Front delts0 of 28');
  expect(lit().size).toBe(0);
  await userEvent.click(row(/^Front delts/));
  expect(screen.getByText('Planned: Planche hold 21, Bench press 7')).toBeTruthy();
});

it('adds up the hard sets done, and says where they came from', async () => {
  await renderTrained(<MusclesScreen />, '/muscles', async (store) => {
    await store.save('session', today, { ...lastWeek(today), id: today, day: today });
  });
  expect(row(/^Front delts/).textContent).toBe('Front delts4 of 28');
  expect(row(/^Calves/)).toHaveProperty('disabled', true);
  expect(lit()).toEqual(new Set(['front-delts', 'lats', 'chest', 'quads']));
  await userEvent.click(row(/^Front delts/));
  expect(screen.getByText('Planche hold 3, Bench press 1')).toBeTruthy();
  await userEvent.click(row(/^Front delts/));
  expect(screen.queryByText('Planche hold 3, Bench press 1')).toBeNull();
});

it('shows how the sets of a muscle go from week to week', async () => {
  await renderTrained(<MusclesScreen />, '/muscles', async (store) => {
    await store.save('session', today, { ...lastWeek(today), id: today, day: today });
    const before = addDays(today, -14);
    await store.save('session', before, { ...lastWeek(today), id: before, day: before, entries: lastWeek(today).entries.slice(0, 1) });
  });
  await userEvent.click(row(/^Front delts/));
  const weeks = within(screen.getByRole('list', { name: 'Front delts, week by week' })).getAllByRole('listitem');
  expect(weeks.map((week) => week.querySelector('b')!.textContent)).toEqual(['0', '0', '0', '3', '4', '4']);
  expect(weeks.at(-1)!.textContent).toBe('4Now');
});

it('spreads four weeks into an average', async () => {
  await renderTrained(<MusclesScreen />, '/muscles');
  await userEvent.click(screen.getByRole('button', { name: '4 weeks' }));
  expect(screen.getByRole('heading', { name: 'Hard sets a week, on average' })).toBeTruthy();
  expect(row(/^Front delts/).textContent).toBe('Front delts1');
});

it('says when nothing was logged and nothing is planned', async () => {
  await renderTrained(<MusclesScreen />, '/muscles', async (store) => {
    await store.remove('plan', 'app');
  });
  expect(screen.getByText('Nothing logged in this week')).toBeTruthy();
});
