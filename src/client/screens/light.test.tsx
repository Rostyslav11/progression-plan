// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { addDays, localDay } from '@/shared/dates';
import { renderTrained } from '@/test/render';
import { planFrom } from '@/test/sample';
import type { Store } from '../store';
import { LightScreen } from './light';

const today = localDay();
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const tap = (name: string | RegExp) => userEvent.click(button(name));
const answers = (store: Store) => [...store.list('light')];
const pressed = (group: string) =>
  within(screen.getByRole('group', { name: group }))
    .getAllByRole('button', { pressed: true })
    .map((item) => item.textContent);

/** This week and the next two in full, then a light one. */
const lightLast = async (store: Store) => {
  const plan = planFrom(today);
  const days = plan.days.map((day) => ({ ...day, items: day.items.map((item) => ({ ...item, sets: [3, 3, 3, 1] })) }));
  await store.save('plan', 'app', { ...plan, days });
};

beforeEach(() => vi.stubGlobal('scrollTo', vi.fn()));

describe('light weeks', () => {
  it('starts with what was asked for, and says what it comes to', async () => {
    const { store } = await renderTrained(<LightScreen />, '/light?areas=legs,skills');
    expect(pressed('What')).toEqual(['Legs', 'Skills']);
    await tap('One day');
    // Three holds, one set of raises and one leg press.
    expect(screen.getByRole('status').textContent).toContain('4 sets in place of 5');
    await tap('Make this day a deload');
    await waitFor(() => expect(answers(store)).toEqual([{ from: today, days: 1, areas: ['legs', 'skills'], answer: 'light' }]));
    expect(screen.getByText('These days are a deload already.')).toBeTruthy();
    expect(button('Make this day a deload')).toHaveProperty('disabled', true);
  });

  it('can be taken back', async () => {
    const { store } = await renderTrained(<LightScreen />, '/light');
    await tap('Tomorrow');
    await tap('Make these days a deload');
    const list = await screen.findByRole('list', { name: 'Deload days' });
    expect(list.textContent).toContain('Everything');
    await userEvent.click(within(list).getByRole('button', { name: /^Take back/ }));
    await waitFor(() => expect(answers(store)).toEqual([]));
    expect(screen.queryByRole('list', { name: 'Deload days' })).toBeNull();
  });

  it('takes any day from today on, and any part', async () => {
    const { store } = await renderTrained(<LightScreen />, '/light');
    const date = screen.getByLabelText('Or from another day');
    const far = addDays(today, 20);
    fireEvent.change(date, { target: { value: addDays(today, -1) } });
    expect(date).toHaveProperty('value', today);
    fireEvent.change(date, { target: { value: far } });
    for (const area of ['Legs', 'Upper body', 'Skills']) await tap(area);
    expect(screen.getByRole('status').textContent).toContain('Choose what to go easy on');
    expect(button('Make these days a deload')).toHaveProperty('disabled', true);
    await tap('Upper body');
    await tap('Make these days a deload');
    await waitFor(() => expect(answers(store)).toEqual([{ from: far, days: 7, areas: ['upper'], answer: 'light' }]));
  });

  it('changes a workout that was already touched, and gives it back', async () => {
    const goal = { sets: 2, from: 5, to: 8 };
    const { store } = await renderTrained(<LightScreen />, '/light', (inside) =>
      inside.save('session', today, {
        id: today,
        day: today,
        title: 'Whole body',
        entries: [
          { id: 'bench-press', exercise: 'bench-press', goal, sets: [] },
          { id: 'leg-press', exercise: 'leg-press', goal, sets: [{ kg: 80, reps: 8 }] },
        ],
      }),
    );
    const entries = () => store.get('session', today)!.entries;
    await tap('Make these days a deload');
    await waitFor(() => expect(entries()[0]).toMatchObject({ goal: { sets: 1, from: 5, to: 8 }, light: true }));
    expect(entries()[1]!.light).toBeUndefined();
    await tap(/^Take back/);
    await waitFor(() => expect(entries()[0]).toMatchObject({ goal: { sets: 2 } }));
    expect(entries()[0]!.light).toBeUndefined();
  });

  it('shows the light week of the plan as a suggestion to take', async () => {
    const { store } = await renderTrained(<LightScreen />, '/light', lightLast);
    expect(screen.getByText('Week 4 of your plan')).toBeTruthy();
    await tap('Make it a deload');
    await waitFor(() => expect(answers(store)).toMatchObject([{ answer: 'light', days: 7, from: addDays(planFrom(today).start, 21) }]));
    expect(screen.queryByText('Week 4 of your plan')).toBeNull();
    await tap(/^Take back/);
    await waitFor(() => expect(answers(store)).toEqual([]));
  });

  it('says so when the phone cannot store it', async () => {
    const { store } = await renderTrained(<LightScreen />, '/light');
    vi.spyOn(store, 'save').mockRejectedValue(new Error('full'));
    await tap('Make these days a deload');
    expect((await screen.findByRole('alert')).textContent).toContain('could not store it');
  });
});
