// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { addDays, formatLong, localDay } from '@/shared/dates';
import type { Store } from '../store';
import { renderScreen } from '@/test/render';
import { ProgressScreen } from './progress';

const today = localDay();
const box = () => screen.getByRole('textbox', { name: 'Weight in kilograms' }) as HTMLInputElement;
const log = (weights: [daysAgo: number, kg: number][]) => async (store: Store) => {
  for (const [ago, kg] of weights) {
    const day = addDays(today, -ago);
    await store.save('bodyweight', day, { day, kg });
  }
};
const everyDay = (days: number, kg: (daysAgo: number) => number) => log(Array.from({ length: days }, (_, ago) => [ago, kg(ago)]));

beforeEach(() => vi.stubGlobal('scrollTo', vi.fn()));

describe('weighing in', () => {
  it('asks for the first weight and stores it for today', async () => {
    const { store } = await renderScreen(<ProgressScreen />);
    expect(screen.getByRole('button', { name: '0.1 kg more' })).toHaveProperty('disabled', true);
    await userEvent.type(box(), '71,2{Enter}');
    expect(await screen.findByText(`Saved for ${formatLong(today)}`)).toBeTruthy();
    expect(store.get('bodyweight', today)).toEqual({ day: today, kg: 71.2 });
    expect(screen.getByRole('button', { name: 'Saved' })).toHaveProperty('disabled', true);
  });

  it('starts at the last weight and nudges by 100 grams', async () => {
    const { store } = await renderScreen(<ProgressScreen />, log([[5, 69], [1, 70]]));
    expect(box().value).toBe('70.0');
    await userEvent.click(screen.getByRole('button', { name: '0.1 kg less' }));
    await userEvent.click(screen.getByRole('button', { name: '0.1 kg less' }));
    await userEvent.click(screen.getByRole('button', { name: '0.1 kg more' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save weight' }));
    await waitFor(() => expect(store.get('bodyweight', today)?.kg).toBe(69.9));
  });

  it('explains a number it cannot use, and keeps what was typed', async () => {
    const { store } = await renderScreen(<ProgressScreen />);
    await userEvent.type(box(), '7{Enter}');
    expect(screen.getByRole('status').textContent).toContain('between 30 and 250');
    expect(box().value).toBe('7');
    expect(store.list('bodyweight')).toEqual([]);
  });

  it('says so when the phone cannot store it', async () => {
    const { store } = await renderScreen(<ProgressScreen />, log([[1, 70]]));
    vi.spyOn(store, 'save').mockRejectedValue(new Error('full'));
    await userEvent.click(screen.getByRole('button', { name: 'Save weight' }));
    expect(await screen.findByText(/could not store it/)).toBeTruthy();
  });

  it('corrects another day, from the date picker or the list', async () => {
    const { store } = await renderScreen(<ProgressScreen />, log([[3, 69], [1, 70]]));
    const past = addDays(today, -3);
    fireEvent.change(screen.getByLabelText('Day'), { target: { value: past } });
    expect(box().value).toBe('69.0');
    await userEvent.click(screen.getByRole('button', { name: '0.1 kg more' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save change' }));
    await waitFor(() => expect(store.get('bodyweight', past)?.kg).toBe(69.1));

    fireEvent.change(screen.getByLabelText('Day'), { target: { value: addDays(today, 1) } });
    expect(screen.getByLabelText<HTMLInputElement>('Day').value).toBe(past);

    await userEvent.click(within(screen.getByRole('list')).getByRole('button', { name: /70\.0 kg/ }));
    expect(screen.getByLabelText<HTMLInputElement>('Day').value).toBe(addDays(today, -1));
  });

  it('names the day when an empty past day is filled in', async () => {
    const { store } = await renderScreen(<ProgressScreen />, log([[5, 69], [1, 70]]));
    const past = addDays(today, -2);
    fireEvent.change(screen.getByLabelText('Day'), { target: { value: past } });
    expect(box().value).toBe('69.0');
    await userEvent.click(screen.getByRole('button', { name: `Save weight for ${formatLong(past)}` }));
    await waitFor(() => expect(store.get('bodyweight', past)?.kg).toBe(69));
  });

  it('deletes an entry and lets a slip be undone by saving again', async () => {
    const { store } = await renderScreen(<ProgressScreen />, log([[1, 65], [0, 70]]));
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(store.get('bodyweight', today)).toBeNull());
    expect(box().value).toBe('70.0');
    await userEvent.click(screen.getByRole('button', { name: 'Save weight' }));
    await waitFor(() => expect(store.get('bodyweight', today)?.kg).toBe(70));
  });
});

describe('the chart', () => {
  it('shows the average, warns about a fast drop, and hides an old period', async () => {
    await renderScreen(<ProgressScreen />, everyDay(14, (ago) => (ago < 7 ? 70 : 71)));
    expect(screen.getByText('Average now 70.0 kg')).toBeTruthy();
    expect(screen.getByText(/^Down 1 kg in a week/).className).toContain('warn');
    expect(screen.getByRole('img').getAttribute('aria-label')).toContain('from 71 to 70 kg');
  });

  it('offers a longer period when this one is empty', async () => {
    await renderScreen(<ProgressScreen />, log([[60, 70]]));
    expect(screen.getByText(/Nothing logged in this period/)).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: '3 months' }));
    expect(screen.getByRole('img')).toBeTruthy();
    expect(screen.getByText(/starts after three weigh-ins/)).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'All' }));
    expect(screen.getByRole('img')).toBeTruthy();
  });

  it('reads out single days by touch and by keyboard', async () => {
    await renderScreen(<ProgressScreen />, everyDay(10, (ago) => 70 + ago));
    const chart = screen.getByRole('img');
    vi.spyOn(chart, 'getBoundingClientRect').mockReturnValue({ left: 0, width: 350 } as DOMRect);
    fireEvent.pointerDown(chart, { clientX: 0 });
    expect(screen.getByText(`${formatLong(addDays(today, -9))}: 79 kg`)).toBeTruthy();
    fireEvent.pointerMove(chart, { clientX: 349 });
    expect(screen.getByText(`${formatLong(today)}: 70 kg, average 73.0`)).toBeTruthy();
    fireEvent.pointerLeave(chart);
    expect(screen.getByText('Average now 73.0 kg')).toBeTruthy();

    fireEvent.keyDown(chart, { key: 'ArrowLeft' });
    fireEvent.keyDown(chart, { key: 'ArrowLeft' });
    fireEvent.keyDown(chart, { key: 'Enter' });
    expect(screen.getByText(`${formatLong(addDays(today, -1))}: 71 kg, average 74.0`)).toBeTruthy();
    fireEvent.keyDown(chart, { key: 'ArrowRight' });
    fireEvent.keyDown(chart, { key: 'ArrowRight' });
    expect(screen.getByText(`${formatLong(today)}: 70 kg, average 73.0`)).toBeTruthy();
    fireEvent.blur(chart);
    expect(screen.getByText('Average now 73.0 kg')).toBeTruthy();
  });
});

describe('the goal', () => {
  it('can be set, refused when it makes no sense, and taken away', async () => {
    const { store } = await renderScreen(<ProgressScreen />, log([[0, 70]]));
    expect(screen.getByText('Not set')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Set a goal' }));
    await userEvent.type(screen.getByRole('textbox', { name: /Goal in kg/ }), '5{Enter}');
    expect(screen.getByRole('alert').textContent).toContain('between 30 and 250');
    await userEvent.clear(screen.getByRole('textbox', { name: /Goal in kg/ }));
    await userEvent.type(screen.getByRole('textbox', { name: /Goal in kg/ }), '65,5{Enter}');
    expect(await screen.findByText('65.5 kg')).toBeTruthy();
    expect(screen.getByText('Goal 65.5 kg')).toBeTruthy();

    await userEvent.click(screen.getByRole('button', { name: 'Change' }));
    await userEvent.clear(screen.getByRole('textbox', { name: /Goal in kg/ }));
    vi.spyOn(store, 'save').mockRejectedValueOnce(new Error('full'));
    await userEvent.keyboard('{Enter}');
    expect(await screen.findByText(/could not store it/)).toBeTruthy();
    await userEvent.keyboard('{Enter}');
    expect(await screen.findByText('Not set')).toBeTruthy();
    expect(store.get('settings', 'app')).toEqual({ goalKg: null });
  });
});
