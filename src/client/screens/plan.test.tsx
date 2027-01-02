// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { addDays, localDay } from '@/shared/dates';
import type { Plan } from '@/shared/records';
import { weekdayOf } from '@/shared/workout';
import { here, renderScreen, renderTrained } from '@/test/render';
import { planFrom } from '@/test/sample';
import type { Store } from '../store';
import { PlanScreen } from './plan';

const today = localDay();
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const tap = (name: string | RegExp) => userEvent.click(button(name));
const planIn = (store: Store) => store.get('plan', 'app')!;
const dayIn = (store: Store, weekday: number) => planIn(store).days.find((day) => day.weekday === weekday);
const names = (store: Store, weekday: number) => dayIn(store, weekday)?.items.map((item) => item.exercise);
const itemIn = (store: Store, weekday: number, exercise: string) => dayIn(store, weekday)?.items.find((item) => item.exercise === exercise);

/** Mondays and Fridays only. The hold gets longer, with a light last week. */
const twoDays = async (store: Store) => {
  const plan = planFrom(today);
  const items = plan.days[0]!.items.map((item) => (item.exercise === 'planche-hold' ? { ...item, sets: [3, 4, 4, 2], from: [6], to: [6] } : { ...item, sets: [2, 2, 2, 1] }));
  const days: Plan['days'] = [
    { weekday: 1, title: 'Push', items },
    { weekday: 5, title: 'Legs', items: items.slice(3) },
  ];
  await store.save('plan', 'app', { ...plan, days });
};
const open = (query = '', prepare: (store: Store) => Promise<void> = twoDays) => renderTrained(<PlanScreen />, `/plan${query}`, prepare);

beforeEach(() => vi.stubGlobal('scrollTo', vi.fn()));

describe('the week', () => {
  it('lists the seven days and the sets each muscle gets', async () => {
    await open();
    const days = screen.getAllByRole('link').map((link) => [link.querySelector('span')?.textContent, link.getAttribute('href')]);
    expect(days).toHaveLength(7);
    expect(days[0]).toEqual(['MondayPush4 exercises, 9 sets', '/plan?weekday=1']);
    expect(days[1]).toEqual(['TuesdayRest', '/plan?weekday=2']);
    const muscles = within(screen.getByRole('region', { name: 'Sets per muscle in week 1' })).getAllByRole('listitem');
    expect(muscles.slice(0, 2).map((row) => row.textContent)).toEqual(['Front delts 4', 'Quads 4']);
  });

  it('can start without a plan', async () => {
    const { store } = await renderScreen(<PlanScreen />, async () => window.history.replaceState(null, '', '/plan'));
    await tap('Start with an empty week');
    expect(await screen.findAllByText('Rest')).toHaveLength(7);
    expect(planIn(store)).toMatchObject({ days: [], weeks: 8 });
  });
});

describe('one weekday', () => {
  it('takes an exercise off and puts it back', async () => {
    const { store } = await open('?weekday=1');
    await tap('Remove Bench press');
    expect(await screen.findByText('Bench press is off every Monday')).toBeTruthy();
    expect(names(store, 1)).toEqual(['planche-hold', 'lever-raises', 'leg-press']);
    await tap('Undo');
    await waitFor(() => expect(names(store, 1)).toEqual(['planche-hold', 'lever-raises', 'bench-press', 'leg-press']));
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
  });

  it('changes the order and the name', async () => {
    const { store } = await open('?weekday=1');
    button('Move Planche hold').focus();
    await userEvent.keyboard('{ArrowDown}');
    await waitFor(() => expect(names(store, 1)?.slice(0, 2)).toEqual(['lever-raises', 'planche-hold']));
    const name = screen.getByRole('textbox', { name: 'Name of the workout' });
    await userEvent.clear(name);
    expect(dayIn(store, 1)?.title).toBe('Push');
    await userEvent.type(name, 'Both skills');
    await waitFor(() => expect(dayIn(store, 1)?.title).toBe('Both skills'));
  });

  it('moves to another day, which can be undone', async () => {
    const { store } = await open('?weekday=1');
    await tap('Friday');
    expect(await screen.findByText('Monday moved to Friday, and Friday to Monday')).toBeTruthy();
    expect(here()).toBe('/plan?weekday=5');
    expect([dayIn(store, 1)?.title, dayIn(store, 5)?.title]).toEqual(['Legs', 'Push']);
    await tap('Undo');
    await waitFor(() => expect(here()).toBe('/plan?weekday=1'));
    expect(dayIn(store, 1)?.title).toBe('Push');
    await tap('Monday');
    expect(planIn(store).changes).toBeUndefined();
  });

  it('gets an exercise from the list, also on a rest day', async () => {
    const { store } = await open('?weekday=2&add=1');
    await userEvent.type(screen.getByRole('searchbox'), 'pull');
    await tap(/^Pull-ups/);
    await tap('Add it');
    await waitFor(() => expect(here()).toBe('/plan?weekday=2&exercise=pull-ups'));
    expect(itemIn(store, 2, 'pull-ups')).toMatchObject({ sets: [2, 2, 2, 1] });
  });

  it('starts from common exercises, which become the person’s own once they are used', async () => {
    window.history.replaceState(null, '', '/plan');
    const { store } = await renderScreen(<PlanScreen />);
    await tap('Start with an empty week');
    await userEvent.click(await screen.findByRole('link', { name: /^Monday/ }));
    await userEvent.click(screen.getByRole('link', { name: /Add an exercise/ }));
    await userEvent.type(screen.getByRole('searchbox'), 'glutes');
    expect(screen.queryByRole('button', { name: /^Bench press/ })).toBeNull();
    await tap(/^Hip thrust/);
    expect(store.list('exercise')).toEqual([]);
    await tap('Add it');
    await waitFor(() => expect(here()).toBe('/plan?weekday=1&exercise=hip-thrust'));
    expect(store.get('exercise', 'hip-thrust')).toMatchObject({ name: 'Hip thrust', muscles: { glutes: 1 } });
    expect(itemIn(store, 1, 'hip-thrust')).toBeTruthy();
  });

  it('does not add the same exercise twice', async () => {
    await open('?weekday=1&add=1');
    await tap(/^Bench press/);
    expect(button('Already on this day')).toHaveProperty('disabled', true);
  });

  it('says so on a rest day', async () => {
    await open('?weekday=2');
    expect(screen.getByText('A rest day. Add an exercise to train on it.')).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'Weekday' })).toBeNull();
  });

  it('offers the plan to a coming day that was changed by itself', async () => {
    const day = addDays(today, 7);
    const { store } = await open(`?weekday=${weekdayOf(day)}`, async (store) => {
      await store.save('session', day, { id: day, day, title: 'Mine', entries: [{ id: 'bench-press', exercise: 'bench-press', sets: [] }] });
    });
    expect(screen.getByText(/has its own list/)).toBeTruthy();
    await tap('Use the plan that day too');
    await waitFor(() => expect(screen.queryByText(/has its own list/)).toBeNull());
    expect(store.get('session', day)).toBeNull();
  });

  it('says so when the phone cannot store it', async () => {
    const { store } = await open('?weekday=1');
    vi.spyOn(store, 'update').mockRejectedValueOnce(new Error('full'));
    await tap('Remove Bench press');
    expect((await screen.findByRole('alert')).textContent).toContain('could not store it');
  });
});

describe('one exercise of a weekday', () => {
  it('changes sets and seconds in every week, and comes back to where it was', async () => {
    const { store } = await open('?weekday=1&exercise=planche-hold');
    await tap('Sets: one less');
    await tap('Sets: one less');
    await waitFor(() => expect(itemIn(store, 1, 'planche-hold')?.sets).toEqual([1, 2, 2, 1]));
    await tap('Sets: one more');
    await tap('Sets: one more');
    await tap('Seconds: one more');
    await waitFor(() => expect(itemIn(store, 1, 'planche-hold')).toMatchObject({ sets: [3, 4, 4, 2], from: [7], to: [7] }));
    expect(planIn(store).changes).toEqual([{ day: today, text: 'Planche hold changed' }]);
    const weeks = within(screen.getByRole('list', { name: 'Week by week' })).getAllByRole('listitem');
    expect(weeks[1]!.textContent).toBe('Week 24 × 7 s');
  });

  it('keeps the range of reps in order', async () => {
    const { store } = await open('?weekday=1&exercise=bench-press');
    const from = screen.getByRole('textbox', { name: 'Reps, from' });
    await userEvent.clear(from);
    await userEvent.type(from, '9');
    await waitFor(() => expect(itemIn(store, 1, 'bench-press')).toMatchObject({ from: [9], to: [9] }));
    await tap('Reps, up to: one less');
    await waitFor(() => expect(itemIn(store, 1, 'bench-press')).toMatchObject({ from: [8], to: [8] }));
  });

  it('says how many sets come without a band', async () => {
    const { store } = await open('?weekday=1&exercise=planche-hold');
    await tap('Sets without a band: one less');
    await waitFor(() => expect(itemIn(store, 1, 'planche-hold')?.bandAfter).toBe(1));
  });

  it('counts minutes when there are no sets', async () => {
    const { store } = await open('?weekday=1&exercise=planche-hold', async (store) => {
      const plan = planFrom(today);
      await store.save('plan', 'app', { ...plan, days: [{ weekday: 1, title: 'Balance', items: [{ exercise: 'planche-hold', sets: [0], from: [0], to: [0], minutes: 8 }] }] });
    });
    await tap('Minutes: one more');
    await waitFor(() => expect(itemIn(store, 1, 'planche-hold')).toMatchObject({ minutes: 9, sets: [0] }));
  });

  it('keeps a note', async () => {
    const { store } = await open('?weekday=1&exercise=leg-press');
    await userEvent.type(screen.getByRole('textbox', { name: 'Note' }), 'Slow');
    await waitFor(() => expect(itemIn(store, 1, 'leg-press')?.note).toBe('Slow'));
  });

  it('can be taken off, and leaves other days alone', async () => {
    const { store } = await open('?weekday=1&exercise=leg-press');
    await tap('Remove from every Monday');
    expect(await screen.findByText('Leg press is off every Monday')).toBeTruthy();
    expect(names(store, 1)).not.toContain('leg-press');
    expect(names(store, 5)).toEqual(['leg-press']);
  });
});
