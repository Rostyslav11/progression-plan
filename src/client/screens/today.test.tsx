// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { addDays, formatLong, localDay } from '@/shared/dates';
import { here, renderScreen, renderTrained, stubMedia } from '@/test/render';
import { BANDS, EXERCISES, lastWeek, oldDay, planFrom } from '@/test/sample';
import { navigate } from '../router';
import type { Store } from '../store';
import { TodayScreen } from './today';

const today = localDay();
const link = (name: string | RegExp) => screen.getByRole('link', { name });
const restDays = async (store: Store) => {
  await store.save('plan', 'app', { ...planFrom(today), days: [{ weekday: 1, title: 'Push', items: planFrom(today).days[0]!.items }] });
};
/** Any day of this week that is not a Monday. */
const notMonday = () => (planFrom(today).start === today ? addDays(today, 1) : today);

beforeEach(() => {
  vi.stubGlobal('scrollTo', vi.fn());
  stubMedia();
});

describe('today', () => {
  it('puts the next exercise first, with its target and last time', async () => {
    await renderTrained(<TodayScreen />);
    const next = link(/Planche hold/);
    expect(next.textContent).toContain('2 × 6 s tuck');
    expect(next.textContent).toContain('then 1 × 6 s with a band');
    expect(next.textContent).toContain('Start');
    expect(link(/Bench press/).textContent).toBe('Bench pressLast time 8 and 8 at 40 kg42.5 kg2 × 5–8');
    expect(link(/Leg press/).textContent).toContain('Leg Press. Last time 9 reps');
    expect(screen.queryByRole('link', { name: 'Finish workout' })).toBeNull();
  });

  it('shows what was logged and moves on to the next one', async () => {
    await renderTrained(<TodayScreen />, '/', async (store) => {
      const { entries } = lastWeek(today);
      await store.save('session', today, {
        id: today,
        day: today,
        title: 'Whole body',
        entries: [
          { ...entries[0]!, closed: true },
          { ...entries[2]!, skipped: true, sets: [] },
          { id: 'press', exercise: 'dumbbell-press', sets: [], goal: { sets: 2, from: 5, to: 8 } },
        ],
      });
    });
    expect(link(/Planche hold/).textContent).toContain('5, 4, 6 s');
    expect(link(/Bench press/).textContent).toContain('Skipped');
    expect(link(/Dumbbell press/).textContent).toContain('First time');
    expect(link(/Dumbbell press/).className).toBe('next-up');
    expect(link('Finish workout').getAttribute('href')).toBe(`/done?day=${today}`);
  });

  it('shows the weight of the day', async () => {
    await renderTrained(<TodayScreen />, '/', (store) => store.save('bodyweight', today, { day: today, kg: 71 }));
    expect(link('71.0 kg')).toBeTruthy();
  });

  it('offers to make a plan when there is nothing yet, to load a file, or to start empty', async () => {
    window.history.replaceState(null, '', '/');
    const { store } = await renderScreen(<TodayScreen />);
    expect(link(/Make your plan/).getAttribute('href')).toBe('/plan');
    expect(link(/Load your training/).getAttribute('href')).toBe('/data');
    await userEvent.click(screen.getByRole('button', { name: 'Start an empty workout' }));
    await waitFor(() => expect(here()).toBe(`/swap?day=${today}`));
    expect(store.get('session', today)).toMatchObject({ title: 'Workout', entries: [] });
  });

  it('counts the sets of this week and leads to the muscles', async () => {
    await renderTrained(<TodayScreen />, '/', async (store) => {
      await store.save('session', today, { ...lastWeek(today), id: today, day: today });
    });
    const link = screen.getByRole('link', { name: /Sets per muscle this week/ });
    expect(link.textContent).toContain('7 of 49 sets done');
    expect(link.getAttribute('href')).toBe('/muscles');
  });

  it('leaves out the install hint once installed', async () => {
    stubMedia('(display-mode: standalone)');
    await renderTrained(<TodayScreen />);
    expect(screen.queryByText('Put it on your Home Screen')).toBeNull();
  });
});

describe('other days', () => {
  it('opens a day from the week and from the date', async () => {
    await renderTrained(<TodayScreen />);
    const other = addDays(planFrom(today).start, today === planFrom(today).start ? 1 : 0);
    await userEvent.click(within(screen.getByRole('group', { name: 'Week' })).getByRole('link', { name: new RegExp(formatLong(other)) }));
    expect(here()).toBe(`/?day=${other}`);
    fireEvent.change(screen.getByLabelText('Go to a day'), { target: { value: oldDay.day } });
    expect(screen.getByRole('heading', { name: 'Monday' })).toBeTruthy();
    expect(screen.getByText('3 March 2025, date is a guess')).toBeTruthy();
    expect(link(/Dumbbell press/).textContent).toContain('Not certain, tap to check');
    await userEvent.click(link('Today'));
    expect(here()).toBe('/');
  });

  it('shows a coming day, which can be done today instead', async () => {
    const { store } = await renderTrained(<TodayScreen />, `/?day=${addDays(today, 7)}`);
    expect(link(/Bench press/).getAttribute('href')).toBe(`/exercise?day=${addDays(today, 7)}&entry=bench-press`);
    await userEvent.click(screen.getByRole('button', { name: 'Do this one today' }));
    await waitFor(() => expect(here()).toBe('/'));
    expect(store.get('session', today)?.entries).toHaveLength(4);
  });

  it('lets a rest day be used for another day’s workout', async () => {
    vi.useFakeTimers({ now: new Date(`${notMonday()}T10:00:00`), toFake: ['Date'] });
    const { store } = await renderTrained(<TodayScreen />, '/', restDays);
    expect(screen.getByRole('heading', { name: 'Rest day' })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Do another day’s workout' }));
    await userEvent.click(screen.getByRole('button', { name: /Push.*Monday/ }));
    await waitFor(() => expect(store.get('session', notMonday())?.title).toBe('Push'));
    vi.useRealTimers();
  });

  it('has nothing to show for an empty past day', async () => {
    await renderTrained(<TodayScreen />, '/?day=2024-05-05');
    expect(screen.getByText('Nothing logged on this day')).toBeTruthy();
  });
});

describe('changing the list', () => {
  const button = (name: string | RegExp) => screen.getByRole('button', { name });
  const names = (store: Store, day = today) => store.get('session', day)?.entries.map((entry) => entry.exercise);

  it('puts the exercises in another order for that day, and on request for every week', async () => {
    const weekday = formatLong(today).split(' ')[0]!;
    const { store } = await renderTrained(<TodayScreen />);
    const planned = (day: number) => store.get('plan', 'app')!.days[day]!.items.map((item) => item.exercise);
    const before = planned(0);
    await userEvent.click(button('Edit'));
    expect(screen.queryByRole('button', { name: /^Use this order/ })).toBeNull();
    fireEvent.keyDown(button('Move Bench press'), { key: 'ArrowUp' });
    await waitFor(() => expect(names(store)).toEqual(['planche-hold', 'bench-press', 'lever-raises', 'leg-press']));
    expect(store.get('plan', 'app')!.days.map((_, index) => planned(index))).toEqual(Array(7).fill(before));
    await userEvent.click(button(`Use this order every ${weekday}`));
    expect(await screen.findByText(`Every ${weekday} has this order now.`)).toBeTruthy();
    const orders = store.get('plan', 'app')!.days.map((_, index) => planned(index).join());
    expect(orders.filter((order) => order === 'planche-hold,bench-press,lever-raises,leg-press')).toHaveLength(1);
    await userEvent.click(button('Done'));
    expect(screen.getAllByRole('link', { name: /Planche|Bench|raises|Leg press/ }).map((item) => item.getAttribute('href')?.split('entry=')[1])).toEqual([
      'planche-hold',
      'bench-press',
      'lever-raises',
      'leg-press',
    ]);
  });

  it('leads to that weekday of the plan', async () => {
    await renderTrained(<TodayScreen />, `/?day=${today}`);
    await userEvent.click(button('Edit'));
    const weekday = formatLong(today).split(' ')[0]!;
    expect(link(`Change every ${weekday}`).getAttribute('href')).toMatch(/^\/plan\?weekday=[1-7]$/);
  });

  it('leaves past workouts and the plan as they were', async () => {
    const day = addDays(today, -7);
    const { store } = await renderTrained(<TodayScreen />, `/?day=${day}`);
    await userEvent.click(button('Edit'));
    fireEvent.keyDown(button('Move Leg press'), { key: 'ArrowUp' });
    await waitFor(() => expect(names(store, day)).toEqual(['planche-hold', 'lever-raises', 'leg-press', 'bench-press']));
    expect(store.get('session', day)?.entries[2]?.sets).toEqual([{ kg: 90, reps: 9 }]);
    expect(names(store)).toBeUndefined();
  });

  it('takes out an exercise with its sets, and puts both back', async () => {
    const { store } = await renderTrained(<TodayScreen />, '/', async (store) => {
      await store.save('session', today, { ...lastWeek(today), id: today, day: today });
    });
    await userEvent.click(button('Edit'));
    await userEvent.click(button('Remove Bench press'));
    expect(await screen.findByText('Bench press removed')).toBeTruthy();
    expect(screen.getByText('With 2 sets')).toBeTruthy();
    expect(names(store)).toEqual(['planche-hold', 'lever-raises', 'leg-press']);
    await userEvent.click(button('Undo'));
    await waitFor(() => expect(store.get('session', today)?.entries).toEqual(lastWeek(today).entries));
    expect(screen.queryByText('Bench press removed')).toBeNull();
    await userEvent.click(button('Done'));
    expect(link(/Bench press/)).toBeTruthy();
  });

  it('works on a coming day, and can change every week after it', async () => {
    const day = addDays(today, 7);
    const weekday = formatLong(day).split(' ')[0]!;
    const { store } = await renderTrained(<TodayScreen />, `/?day=${day}`);
    const plan = store.get('plan', 'app');
    const planned = () => store.get('plan', 'app')!.days.map((item) => item.items.length);
    await userEvent.click(button('Edit'));
    await userEvent.click(button('Remove Leg press'));
    await userEvent.click(await screen.findByRole('button', { name: `Remove it from every ${weekday}` }));
    expect(await screen.findByText(`Not on any ${weekday} from now on`)).toBeTruthy();
    expect(planned().filter((count) => count === 3)).toHaveLength(1);
    expect(store.get('plan', 'app')?.changes).toEqual([{ day: today, text: 'Leg press taken out' }]);
    await userEvent.click(button('Undo'));
    // The plan comes back first, then the workout.
    await waitFor(() => expect(names(store, day)).toEqual(['planche-hold', 'lever-raises', 'bench-press', 'leg-press']));
    expect(store.get('plan', 'app')).toEqual(plan);
  });

  it('forgets what was removed once another screen opens', async () => {
    await renderTrained(<TodayScreen />);
    await userEvent.click(button('Edit'));
    await userEvent.click(button('Remove Leg press'));
    expect(await screen.findByText('Leg press removed')).toBeTruthy();
    act(() => navigate('/more'));
    expect(screen.queryByText('Leg press removed')).toBeNull();
  });

  it('keeps the offer when the phone cannot store it', async () => {
    const { store } = await renderTrained(<TodayScreen />);
    await userEvent.click(button('Edit'));
    await userEvent.click(button('Remove Leg press'));
    await screen.findByText('Leg press removed');
    vi.spyOn(store, 'update').mockRejectedValueOnce(new Error('full'));
    await userEvent.click(button('Undo'));
    expect(await screen.findByText('This phone could not store it. Try again.')).toBeTruthy();
    await userEvent.click(button('Undo'));
    await waitFor(() => expect(names(store)?.at(-1)).toBe('leg-press'));
  });

  it('is a rest day again when the last one is gone', async () => {
    await renderTrained(<TodayScreen />, '/', async (store) => {
      await restDays(store);
      await store.save('session', today, { id: today, day: today, title: 'Workout', entries: [{ id: 'bench-press', exercise: 'bench-press', sets: [] }] });
    });
    await userEvent.click(button('Edit'));
    await userEvent.click(button('Remove Bench press'));
    expect(await screen.findByRole('heading', { name: 'Rest day' })).toBeTruthy();
    expect(button('Undo')).toBeTruthy();
  });
});

it('still lists an exercise that is no longer known', async () => {
  await renderScreen(<TodayScreen />, async (store) => {
    window.history.replaceState(null, '', '/');
    await store.save('exercise', 'bench-press', EXERCISES[2]!);
    await store.save('bands', 'app', BANDS);
    await store.save('session', today, { id: today, day: today, title: 'Free', entries: [{ id: 'gone', exercise: 'old-one', sets: [] }] });
  });
  expect(screen.getByText('old one')).toBeTruthy();
});

describe('light days', () => {
  const NO_PAIN = { elbows: 0, wrists: 0, shoulders: 0 };
  /** The elbows hurt yesterday and the day before. */
  const sore = async (store: Store) => {
    for (const ago of [1, 2]) {
      const day = addDays(today, -ago);
      await store.save('session', day, { ...lastWeek(today), id: day, day, pain: { ...NO_PAIN, elbows: 1 } });
    }
  };

  it('are offered when the elbows keep hurting, and stay away after "Not now"', async () => {
    const { store } = await renderTrained(<TodayScreen />, '/', sore);
    const offer = screen.getByRole('region', { name: 'Time for a light week?' });
    expect(offer.textContent).toContain('Elbows hurt in two workouts in a row');
    expect(within(offer).getByRole('link', { name: 'Choose days' }).getAttribute('href')).toBe('/light?areas=skills');
    await userEvent.click(within(offer).getByRole('button', { name: 'Not now' }));
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Time for a light week?' })).toBeNull());
    expect(store.list('light')).toEqual([{ from: today, days: 7, areas: ['skills'], answer: 'later' }]);
  });

  it('ask for half the sets at the same weight, and say so', async () => {
    await renderTrained(<TodayScreen />, '/', (store) => store.save('light', 'light', { from: today, days: 1, areas: ['upper', 'legs'], answer: 'light' }));
    expect(link(/Light for legs and upper body/).getAttribute('href')).toBe('/light');
    // Without it, the last workout would ask for 42.5 kg and two sets.
    expect(link(/Bench press/).textContent).toContain('40 kg1 × 5–8');
    expect(link(/Planche hold/).textContent).toContain('2 × 6 s tuck');
  });

  it('look back without a way to change them', async () => {
    const day = addDays(today, -1);
    await renderTrained(<TodayScreen />, `/?day=${day}`, (store) => store.save('light', 'light', { from: day, days: 1, areas: ['skills', 'upper', 'legs'], answer: 'light' }));
    expect(screen.getByText('Light day')).toBeTruthy();
    expect(screen.queryByRole('link', { name: /Light day/ })).toBeNull();
  });
});
