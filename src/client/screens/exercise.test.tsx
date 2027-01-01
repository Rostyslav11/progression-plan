// @vitest-environment jsdom
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { addDays, localDay } from '@/shared/dates';
import { here, renderTrained } from '@/test/render';
import { EXERCISES, planFrom } from '@/test/sample';
import type { Store } from '../store';
import { ExerciseScreen } from './exercise';

const today = localDay();
const tomorrow = addDays(today, 1);
const open = (entry: string, prepare?: (store: Store) => Promise<void>) =>
  renderTrained(<ExerciseScreen />, `/exercise?day=${tomorrow}&entry=${entry}`, prepare);

/** A plan in which the hold gets longer, with a light third week. */
const climbing = async (store: Store) => {
  const plan = planFrom(today);
  const days = plan.days.map((day) => ({
    ...day,
    items: day.items.map((item) => (item.exercise === 'planche-hold' ? { ...item, sets: [3, 3, 2, 3], from: [5, 6, 5, 7], to: [5, 6, 5, 7] } : { ...item, sets: [2, 2, 1, 2] })),
  }));
  await store.save('plan', 'app', { ...plan, days });
};

beforeEach(() => vi.stubGlobal('scrollTo', vi.fn()));

describe('an exercise on a coming day', () => {
  it('shows every week, the one it is in, and what moves it up', async () => {
    await open('planche-hold', climbing);
    const weeks = within(screen.getByRole('list', { name: 'Week by week' })).getAllByRole('listitem');
    expect(weeks.map((week) => week.textContent)).toEqual([
      expect.stringMatching(/^Week 1.*3 × 5 s$/),
      expect.stringMatching(/^Week 2.*3 × 6 s$/),
      'Week 3, deload if you want2 × 5 s',
      'Week 43 × 7 s',
    ]);
    expect(weeks.filter((week) => week.getAttribute('aria-current') === 'step')).toHaveLength(1);
    expect(screen.getByText('When both sets reach 7 s without a band')).toBeTruthy();
    expect(screen.getByText('Advanced tuck without a band')).toBeTruthy();
    expect(screen.getByText('When the set reaches 7 s with the band')).toBeTruthy();
    expect(screen.getByText('A lighter band, then none')).toBeTruthy();
  });

  it('shows the movement, or the hold at the level it is at', async () => {
    await open('bench-press');
    expect(document.querySelector('.demo .moving-figure')).toBeTruthy();
    cleanup();
    await open('planche-hold');
    expect(document.querySelector('.demo .mini-figure')).toBeTruthy();
  });

  it('says which muscles it is for', async () => {
    await open('bench-press');
    expect(screen.getByRole('heading', { name: 'Bench press' }).nextSibling?.textContent).toBe('Chest');
    const muscles = within(screen.getByRole('region', { name: 'Muscles' }));
    expect(muscles.getByText('Works most').nextSibling?.textContent).toBe('Chest');
    expect(muscles.getByText('Helping').nextSibling?.textContent).toBe('Front delts');
  });

  it('leaves the weeks out when they all ask for the same', async () => {
    await open('bench-press');
    expect(screen.getByText('That day, +2.5 kg')).toBeTruthy();
    expect(screen.queryByRole('list', { name: 'Week by week' })).toBeNull();
    expect(screen.getByText('When both sets reach 8 reps at 42.5 kg')).toBeTruthy();
    expect(screen.getByText('45 kg')).toBeTruthy();
  });

  it('keeps the place on a path of your own', async () => {
    const path = ['With both hands', 'With five fingertips', 'With one hand'];
    const { store } = await open('lever-raises', (store) => store.save('exercise', 'lever-raises', { ...EXERCISES[1]!, path }));
    expect(screen.getByText('When the set reaches 4 reps').nextSibling?.textContent).toBe('With five fingertips');
    await userEvent.click(within(screen.getByRole('group', { name: 'Steps' })).getByRole('button', { name: /five fingertips/ }));
    await waitFor(() => expect(store.get('exercise', 'lever-raises')?.pathAt).toBe(1));
    expect(screen.getByText('When the set reaches 4 reps').nextSibling?.textContent).toBe('With one hand');
  });

  it('can be taken out right here', async () => {
    const { store } = await open('leg-press');
    await userEvent.click(screen.getByRole('button', { name: 'Remove from this workout' }));
    await waitFor(() => expect(here()).toBe(`/?day=${tomorrow}`));
    expect(store.get('session', tomorrow)?.entries.map((entry) => entry.exercise)).toEqual(['planche-hold', 'lever-raises', 'bench-press']);
    expect(screen.getByText('This exercise is not part of the workout.')).toBeTruthy();
  });
});
