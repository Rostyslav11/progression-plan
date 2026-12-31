// @vitest-environment jsdom
import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { addDays, formatLong, localDay } from '@/shared/dates';
import type { LoggedSet } from '@/shared/records';
import { renderTrained } from '@/test/render';
import type { Store } from '../store';
import { TrendScreen } from './trend';

const today = localDay();
const open = (exercise: string, prepare?: (store: Store) => Promise<void>) => renderTrained(<TrendScreen />, `/trend?exercise=${exercise}`, prepare);
const days = (exercise: string, list: [ago: number, sets: LoggedSet[]][]) => async (store: Store) => {
  for (const [ago, sets] of list) {
    const day = addDays(today, -ago);
    await store.save('session', day, { id: day, day, title: 'Test', entries: [{ id: 'first', exercise: 'pull-ups', sets: [{ kg: 5, reps: 5 }] }, { id: exercise, exercise, sets }] });
  }
};
const chart = () => screen.getByRole('img');
const facts = () => within(screen.getByText('Sets').closest('dl')!).getAllByRole('definition').map((item) => item.textContent);

beforeEach(() => vi.stubGlobal('scrollTo', vi.fn()));

describe('one exercise over time', () => {
  it('shows the latest day, and any other one that is picked', async () => {
    await open('bench-press', days('bench-press', [[2, [{ kg: 42.5, reps: 8 }, { kg: 42.5, reps: 6 }]]]));
    expect(screen.getByText('Up')).toBeTruthy();
    expect(screen.getByText('Was 40 kg × 8')).toBeTruthy();
    expect(screen.getByRole('heading', { name: formatLong(addDays(today, -2)) })).toBeTruthy();
    expect(facts()).toEqual(['8 and 6 at 42.5 kg', '54 kg', 'Pull-ups']);
    fireEvent.keyDown(chart(), { key: 'ArrowLeft' });
    expect(screen.getByRole('heading', { name: formatLong(addDays(today, -7)) })).toBeTruthy();
    expect(facts()).toEqual(['8 and 8 at 40 kg', '51 kg', 'Front lever raises']);
    expect(screen.getByRole('link', { name: 'Open this workout' }).getAttribute('href')).toBe(`/?day=${addDays(today, -7)}`);
  });

  it('looks back further when asked, to a log with guessed dates', async () => {
    await open('bench-press', days('bench-press', [[2, [{ kg: 42.5, reps: 8 }]]]));
    expect(chart().getAttribute('aria-label')).toContain(`from ${formatLong(addDays(today, -7))}`);
    expect(screen.queryByText(/are a guess/)).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'All' }));
    expect(chart().getAttribute('aria-label')).toContain('from Monday 3 March 2025');
    expect(screen.getByText('Dates from your old log are a guess.')).toBeTruthy();
    expect(screen.getByText('New plan')).toBeTruthy();
  });

  it('keeps levels and bands apart', async () => {
    await open('planche-hold');
    expect(screen.getByRole('button', { name: 'Tuck' }).getAttribute('aria-pressed')).toBe('true');
    expect(chart().getAttribute('aria-label')).toContain('record 5 s');
    await userEvent.click(screen.getByRole('button', { name: 'Advanced tuck, green band' }));
    expect(chart().getAttribute('aria-label')).toContain('record 6 s');
    expect(screen.getByText('Record 6 s')).toBeTruthy();
  });

  it('ends with what comes next and the muscles', async () => {
    await open('planche-hold');
    const next = within(screen.getByRole('region', { name: 'What comes next' }));
    expect(next.getByText('Advanced tuck without a band')).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Muscles' })).toBeTruthy();
  });

  it('names the heaviest set when it is not the best one', async () => {
    await open('bench-press', days('bench-press', [[2, [{ kg: 45, reps: 2 }]]]));
    const records = within(screen.getByRole('heading', { name: 'Records' }).parentElement!);
    expect(records.getAllByRole('definition').map((item) => item.textContent)).toEqual(['40 kg × 8', '45 kg × 2']);
  });

  it('asks for the body weight an exercise needs', async () => {
    await open('pull-ups', days('bench-press', [[2, [{ kg: 40, reps: 8 }]]]));
    expect(screen.getByRole('link', { name: 'Log yours' }).getAttribute('href')).toBe('/weight');
  });

  it('counts the body weight once it is known', async () => {
    await open('pull-ups', async (store) => {
      await days('bench-press', [[2, [{ kg: 40, reps: 8 }]]])(store);
      await store.save('bodyweight', today, { day: today, kg: 70 });
    });
    expect(screen.getByText('With your body weight.')).toBeTruthy();
    expect(facts()).toEqual(['5 at 5 kg', '88 kg', 'Nothing, it came first']);
  });
});

it('says so when there is nothing to show', async () => {
  await open('dumbbell-press');
  expect(screen.getByRole('heading', { name: 'Dumbbell press' })).toBeTruthy();
  expect(screen.getByText('There are no sets to show.')).toBeTruthy();
});
