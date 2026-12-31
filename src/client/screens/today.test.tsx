// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { addDays, formatLong, localDay } from '@/shared/dates';
import { here, renderScreen, renderTrained, stubMedia } from '@/test/render';
import { BANDS, EXERCISES, lastWeek, oldDay, planFrom } from '@/test/sample';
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
    expect(link(/Bench press/).textContent).toBe('42.5kgBench pressLast time 8 and 8 at 40 kg2 × 5–8');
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

  it('offers to load a file when there is nothing yet, or to start empty', async () => {
    window.history.replaceState(null, '', '/');
    const { store } = await renderScreen(<TodayScreen />);
    expect(link(/Load your training/).getAttribute('href')).toBe('/data');
    await userEvent.click(screen.getByRole('button', { name: 'Start an empty workout' }));
    await waitFor(() => expect(here()).toBe(`/swap?day=${today}`));
    expect(store.get('session', today)).toMatchObject({ title: 'Workout', entries: [] });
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
    expect(screen.queryByRole('link', { name: /Bench press/ })).toBeNull();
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

it('still lists an exercise that is no longer known', async () => {
  await renderScreen(<TodayScreen />, async (store) => {
    window.history.replaceState(null, '', '/');
    await store.save('exercise', 'bench-press', EXERCISES[2]!);
    await store.save('bands', 'app', BANDS);
    await store.save('session', today, { id: today, day: today, title: 'Free', entries: [{ id: 'gone', exercise: 'old-one', sets: [] }] });
  });
  expect(screen.getByText('old one')).toBeTruthy();
});
