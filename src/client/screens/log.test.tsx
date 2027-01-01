// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { localDay } from '@/shared/dates';
import type { Session } from '@/shared/records';
import { here, renderTrained } from '@/test/render';
import { navigate } from '../router';
import type { Store } from '../store';
import { LogScreen } from './log';

const today = localDay();
const open = (exercise: string, day = today, prepare?: (store: Store) => Promise<void>) =>
  renderTrained(<LogScreen />, `/log?day=${day}&entry=${exercise}`, prepare);

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const tap = (name: string | RegExp) => userEvent.click(button(name));
const number = (name: string) => screen.getByRole('textbox', { name }) as HTMLInputElement;
const setsOf = (store: Store, exercise: string, day = today) =>
  (store.get('session', day) as Session | null)?.entries.find((entry) => entry.id === exercise)?.sets;
/** Lets the clock run as it would, a tick at a time. */
const pass = (seconds: number) => {
  for (let tick = 0; tick < seconds * 10; tick += 1) act(() => void vi.advanceTimersByTime(100));
};
/** Sets are never saved closer together than a double tap. */
const pause = () => new Promise((done) => setTimeout(done, 420));

beforeEach(() => {
  vi.stubGlobal('scrollTo', vi.fn());
  localStorage.clear();
});
afterEach(() => vi.useRealTimers());

describe('logging a lift', () => {
  it('takes one tap when the set went as proposed', async () => {
    const { store } = await open('bench-press');
    // Last week both sets reached 8 at 40 kg, so the weight goes up and the reps start low.
    expect(number('Weight in kilograms').value).toBe('42.5');
    expect(number('Reps').value).toBe('5');
    expect(screen.getByText('8 and 8 at 40 kg')).toBeTruthy();
    expect(screen.getByText('42.5 × 8')).toBeTruthy();
    await tap('Save set 1');
    expect(await screen.findByRole('button', { name: 'Save set 2' })).toBeTruthy();
    expect(setsOf(store, 'bench-press')).toEqual([{ kg: 42.5, reps: 5 }]);
    expect(screen.getByRole('timer').textContent).toMatch(/Rest (2:00|1:59)/);
  });

  it('says when the number clears the bar', async () => {
    await open('bench-press');
    const note = within(screen.getByRole('main')).getByRole('status');
    expect(note.textContent).toContain('8 clears the bar');
    await tap('One rep more');
    expect(note.textContent).toContain('New record');
    expect(note.textContent).toContain('Was 40 kg × 8');
    await tap('2.5 kg less');
    await tap('2.5 kg less');
    for (let reps = 6; reps < 8; reps += 1) await tap('One rep more');
    expect(note.textContent).toContain('Over the bar');
  });

  it('keeps a rep that got part of the way', async () => {
    const { store } = await open('bench-press');
    fireEvent.change(screen.getByRole('slider', { name: 'How far the last rep got' }), { target: { value: '6' } });
    expect(screen.getByText('60% of the way')).toBeTruthy();
    await tap('Save set 1');
    await waitFor(() => expect(setsOf(store, 'bench-press')).toEqual([{ kg: 42.5, reps: 5.6 }]));
    fireEvent.change(number('Reps'), { target: { value: '7,6' } });
    await tap('One rep less');
    expect(number('Reps').value).toBe('7');
  });

  it('does not count a warm-up', async () => {
    const { store } = await open('bench-press');
    await tap('Warm-up');
    fireEvent.change(number('Weight in kilograms'), { target: { value: '20' } });
    await tap('Save warm-up');
    await waitFor(() => expect(setsOf(store, 'bench-press')).toEqual([{ kg: 20, reps: 5, warmup: true }]));
    expect(button('Save set 1')).toBeTruthy();
    expect(number('Weight in kilograms').value).toBe('42.5');
  });

  it('takes a double tap for one set', async () => {
    const { store } = await open('bench-press');
    await userEvent.dblClick(button('Save set 1'));
    await screen.findByRole('button', { name: 'Save set 2' });
    expect(setsOf(store, 'bench-press')).toHaveLength(1);
  });

  it('corrects and deletes a saved set', async () => {
    const { store } = await open('bench-press');
    await tap('Save set 1');
    await userEvent.click(await within(screen.getByRole('list', { name: 'Saved sets' })).findByRole('button'));
    expect(screen.getByText('Correct set 1')).toBeTruthy();
    await tap('One rep more');
    await pause();
    await tap('Save change');
    await waitFor(() => expect(setsOf(store, 'bench-press')).toEqual([{ kg: 42.5, reps: 6 }]));
    await userEvent.click(within(screen.getByRole('list', { name: 'Saved sets' })).getByRole('button'));
    await tap('Delete this set');
    await waitFor(() => expect(setsOf(store, 'bench-press')).toEqual([]));
    expect(screen.queryByRole('list', { name: 'Saved sets' })).toBeNull();
  });

  it('says what comes next after the last planned set, and goes there', async () => {
    const { store } = await open('bench-press');
    await tap('Save set 1');
    await pause();
    await tap('Save set 2');
    expect(await screen.findByText('42.5 × 5, 42.5 × 5. Stay at 42.5 kg')).toBeTruthy();
    await pause();
    await tap('Next: Leg press');
    expect(here()).toBe(`/log?day=${today}&entry=leg-press`);
    // Leg press has its own machine with its own record.
    expect(screen.getByRole('link', { name: /Leg Press.*Seat 4/ })).toBeTruthy();
    expect(screen.getByText('9 reps')).toBeTruthy();
    expect(setsOf(store, 'bench-press')).toHaveLength(2);
  });

  it('can stop early or go on longer than planned', async () => {
    const { store } = await open('bench-press');
    await tap('Save set 1');
    await userEvent.click(await screen.findByRole('button', { name: 'Enough of this one' }));
    expect(await screen.findByRole('button', { name: /^Next:/ })).toBeTruthy();
    await pause();
    await tap('Log another set');
    await tap('Save set 2');
    await waitFor(() => expect(setsOf(store, 'bench-press')).toHaveLength(2));
  });

  it('asks for a weight before it saves one of an unknown lift', async () => {
    const { store } = await open('new', today, async (store) => {
      await store.save('session', today, { id: today, day: today, title: 'Free', entries: [{ id: 'new', exercise: 'dumbbell-press', sets: [] }] });
    });
    expect(screen.getByText('Not logged')).toBeTruthy();
    await tap('Save set 1');
    expect(screen.getByRole('alert').textContent).toBe('Set the weight first.');
    await tap('2 kg more');
    await tap('Save set 1');
    await waitFor(() => expect(setsOf(store, 'new')).toMatchObject([{ kg: 2 }]));
  });

  it('says so when the phone cannot store the set', async () => {
    const { store } = await open('bench-press');
    vi.spyOn(store, 'update').mockRejectedValue(new Error('full'));
    await tap('Save set 1');
    expect((await screen.findByRole('alert')).textContent).toMatch(/could not store/);
    expect(button('Save set 1')).toBeTruthy();
  });
});

describe('the rest between sets', () => {
  it('can be made longer or skipped', async () => {
    await open('bench-press');
    await tap('Save set 1');
    await screen.findByRole('timer');
    await tap('+30 s');
    expect(screen.getByRole('timer').textContent).toMatch(/2:(30|29)/);
    await tap('Skip');
    expect(screen.queryByRole('timer')).toBeNull();
    expect(screen.getByText(/Set 2 of 2/)).toBeTruthy();
  });
});

describe('logging a skill', () => {
  it('holds without a band first, then one level harder with last time’s band', async () => {
    const { store } = await open('planche-hold');
    expect(button('Tuck').getAttribute('aria-pressed')).toBe('true');
    expect(button('No band').getAttribute('aria-pressed')).toBe('true');
    await tap('Save set 1');
    await pause();
    await tap('Save set 2');
    await waitFor(() => expect(button('Green').getAttribute('aria-pressed')).toBe('true'));
    expect(button('Advanced tuck').getAttribute('aria-pressed')).toBe('true');
    await tap('Gray');
    await tap('Seconds: one less');
    await pause();
    await tap('Save set 3');
    await waitFor(() => expect(setsOf(store, 'planche-hold')).toHaveLength(3));
    expect(setsOf(store, 'planche-hold')?.[2]).toEqual({ seconds: 5, level: 'advanced-tuck', band: 'gray' });
  });

  it('shows the record of the level and band on screen', async () => {
    await open('planche-hold');
    const record = () => screen.getByText('Record').nextElementSibling?.textContent;
    expect(record()).toBe('5 s');
    await tap('Full');
    expect(record()).toBe('None yet');
    await tap('Advanced tuck');
    await tap('Green');
    expect(record()).toBe('6 s');
    await tap('No band');
    expect(record()).toBe('None yet');
  });

  it('times a hold after five seconds to get ready', async () => {
    await open('planche-hold');
    vi.useFakeTimers({ now: Date.now() });
    fireEvent.click(button('Time it'));
    expect(button('Ready in 5')).toBeTruthy();
    expect(button('Save set 1')).toHaveProperty('disabled', true);
    pass(3);
    expect(button('Ready in 2')).toBeTruthy();
    pass(6.3);
    expect(number('Seconds').value).toBe('4');
    pass(3);
    expect(screen.getByText('Target reached')).toBeTruthy();
    fireEvent.click(button('Stop'));
    pass(3);
    expect(number('Seconds').value).toBe('7');
  });

  it('counts lever raises with straight legs and with bent knees', async () => {
    const { store } = await open('lever-raises');
    expect([number('Straight legs').value, number('Knees bent').value]).toEqual(['3', '1']);
    await tap('Straight legs: one more');
    await tap('Knees bent: one less');
    await tap('Save set 1');
    await waitFor(() => expect(setsOf(store, 'lever-raises')).toEqual([{ reps: 4 }]));
  });
});

describe('below the sets', () => {
  it('goes to where a skill is heading', async () => {
    const scrolled = vi.fn();
    Element.prototype.scrollIntoView = scrolled;
    await open('planche-hold');
    expect(screen.getByText('When both sets reach 6 s without a band')).toBeTruthy();
    await tap('Progression');
    expect(scrolled).toHaveBeenCalledOnce();
    cleanup();
    // Nothing is known about where these are heading.
    await open('lever-raises');
    expect(screen.queryByRole('button', { name: 'Progression' })).toBeNull();
  });

  it('says which muscles it is for', async () => {
    await open('planche-hold');
    expect(screen.getByRole('heading', { name: 'Planche hold' }).nextSibling?.textContent).toBe('1 of 4 · Front delts');
    expect(screen.getByRole('region', { name: 'Muscles' })).toBeTruthy();
  });

  it('says so once every set got there', async () => {
    await open('planche-hold');
    await tap('Save set 1');
    await pause();
    await tap('Save set 2');
    expect((await screen.findByText('You did it. Time for')).nextSibling?.textContent).toBe('Advanced tuck without a band');
  });

  it('takes the exercise out of the workout', async () => {
    const { store } = await open('bench-press');
    await tap('Remove from this workout');
    await waitFor(() => expect(here()).toBe(`/?day=${today}`));
    expect(setsOf(store, 'bench-press')).toBeUndefined();
  });
});

describe('an old line that was hard to read', () => {
  const old = '2025-03-03';

  it('shows what was written and counts it once confirmed', async () => {
    const { store } = await open('dumbbell-press', old);
    expect(screen.getByText('db press 44 or 14 x5')).toBeTruthy();
    expect(screen.getByText('44 kg × 5')).toBeTruthy();
    await tap('That is right, count it');
    await waitFor(() => expect(here()).toBe(`/?day=${old}`));
    expect(store.get('session', 'log-001')?.entries[1]).not.toHaveProperty('unsure');
  });

  it('can be corrected set by set', async () => {
    const { store } = await open('dumbbell-press', old);
    await tap('Correct it');
    await userEvent.click(await within(await screen.findByRole('list', { name: 'Saved sets' })).findByRole('button'));
    fireEvent.change(number('Weight in kilograms'), { target: { value: '14' } });
    await tap('Save change');
    await waitFor(() => expect(store.get('session', 'log-001')?.entries[1]?.sets).toEqual([{ kg: 14, reps: 5 }]));
    expect(localStorage.getItem('rest-until')).toBeNull();
  });

  it('can be dropped', async () => {
    const { store } = await open('dumbbell-press', old);
    await tap('Drop this line');
    await waitFor(() => expect(store.get('session', 'log-001')?.entries).toHaveLength(1));
  });
});

it('says so when the exercise is not in the workout', async () => {
  await open('nothing');
  expect(screen.getByRole('heading', { name: 'Not here any more' })).toBeTruthy();
});

describe('skipping from the log screen', () => {
  it('goes back to the list, and brings it back when opened again', async () => {
    const { store } = await open('bench-press');
    await tap('Skip today');
    await waitFor(() => expect(here()).toBe(`/?day=${today}`));
    const entry = () => store.get('session', today)?.entries.find((item) => item.exercise === 'bench-press');
    expect(entry()?.skipped).toBe(true);
    act(() => navigate(`/log?day=${today}&entry=bench-press`));
    expect(await screen.findByText('Skipped')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Save set/ })).toBeNull();
    await tap('Bring it back');
    expect(await screen.findByRole('button', { name: 'Save set 1' })).toBeTruthy();
    expect(entry()?.skipped).toBeUndefined();
  });

  it('is gone after the first set, and says so when it cannot be stored', async () => {
    const { store } = await open('bench-press');
    const update = vi.spyOn(store, 'update').mockRejectedValueOnce(new Error('full'));
    await tap('Skip today');
    expect((await screen.findByRole('alert')).textContent).toContain('could not store it');
    update.mockRestore();
    await tap('Save set 1');
    await screen.findByRole('button', { name: 'Save set 2' });
    expect(screen.queryByRole('button', { name: 'Skip today' })).toBeNull();
  });
});
