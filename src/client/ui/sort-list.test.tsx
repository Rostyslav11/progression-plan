// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { moved } from '@/shared/workout';
import { heldBack, placeFor, scrollStep, SortList } from './sort-list';

const rows = [
  { top: 0, height: 60 },
  { top: 60, height: 60 },
  { top: 120, height: 100 },
  { top: 220, height: 60 },
];

describe('where a row lands', () => {
  it('takes a place once its edge is past the middle of the row there', () => {
    expect([0, 29, 31, 89, 111, 171].map((shift) => placeFor(rows, 0, shift))).toEqual([0, 0, 1, 1, 2, 2]);
    expect(placeFor(rows, 0, 500)).toBe(3);
    expect([-1, -51, -151, -900].map((shift) => placeFor(rows, 3, shift))).toEqual([3, 2, 1, 0]);
  });

  it('is held back past the ends', () => {
    expect(heldBack(rows, 1, 40)).toBe(40);
    expect(heldBack(rows, 1, -110)).toBe(-70);
    expect(heldBack(rows, 1, 210)).toBe(170);
  });

  it('scrolls the page near the top and the bottom only', () => {
    expect(scrollStep(400, 800)).toBe(0);
    expect(scrollStep(16, 800)).toBeLessThan(scrollStep(80, 800));
    expect(scrollStep(790, 800)).toBeGreaterThan(0);
  });
});

describe('the list', () => {
  let store: (id: string, to: number) => Promise<void>;
  const onMove = vi.fn((id: string, to: number) => store(id, to));

  function Sample() {
    const [items, setItems] = useState(['One', 'Two', 'Three', 'Four']);
    store = async (id, to) => setItems((list) => moved(list, list.indexOf(id), to));
    return <SortList items={items.map((id) => ({ id, name: id, content: <b>{id}</b> }))} onMove={onMove} />;
  }

  const order = () => screen.getAllByRole('listitem').map((item) => item.textContent);
  const grip = (name: string) => screen.getByRole('button', { name: `Move ${name}` });
  const row = (name: string) => grip(name).closest('li')!;

  beforeEach(() => {
    onMove.mockClear();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'] });
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(60);
    vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (this: HTMLElement) {
      return [...(this.parentElement?.children ?? [])].indexOf(this) * 60;
    });
    render(<Sample />);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const press = (name: string, y: number) => fireEvent.pointerDown(grip(name), { button: 0, pointerId: 1, clientY: y });
  const slide = (name: string, y: number) => fireEvent.pointerMove(grip(name), { pointerId: 1, clientY: y });
  const settle = () => act(() => vi.advanceTimersByTimeAsync(200));

  it('follows the finger, makes room, and keeps the new order', async () => {
    press('One', 300);
    slide('One', 400);
    expect(row('One').style.transform).toBe('translateY(100px)');
    expect([row('Two'), row('Three'), row('Four')].map((item) => item.style.transform)).toEqual(['translateY(-60px)', 'translateY(-60px)', '']);
    fireEvent.pointerUp(grip('One'), { pointerId: 1, clientY: 400 });
    expect(row('One').style.transform).toBe('translateY(120px)');
    await settle();
    expect(onMove).toHaveBeenCalledExactlyOnceWith('One', 2);
    expect(order()).toEqual(['Two', 'Three', 'One', 'Four']);
    expect(row('One').style.transform).toBe('');
    expect(screen.getByText('One, 3 of 4')).toBeTruthy();
  });

  it('goes back when the phone takes the touch away, and when nothing moved', async () => {
    press('Three', 300);
    slide('Three', 200);
    fireEvent.pointerCancel(grip('Three'), { pointerId: 1 });
    await settle();
    press('Two', 300);
    fireEvent.pointerUp(grip('Two'), { pointerId: 1, clientY: 303 });
    await settle();
    expect(onMove).not.toHaveBeenCalled();
    expect(order()).toEqual(['One', 'Two', 'Three', 'Four']);
  });

  it('can be taken again before the last row has settled', async () => {
    press('One', 300);
    slide('One', 345);
    fireEvent.pointerUp(grip('One'), { pointerId: 1, clientY: 345 });
    press('Four', 500);
    expect(order()).toEqual(['Two', 'One', 'Three', 'Four']);
    fireEvent.pointerUp(grip('Four'), { pointerId: 1, clientY: 500 });
    await settle();
    expect(onMove).toHaveBeenCalledTimes(1);
  });

  it('scrolls along at the edge of the screen', () => {
    const scrollBy = vi.fn();
    vi.stubGlobal('scrollBy', scrollBy);
    press('One', 300);
    slide('One', window.innerHeight - 10);
    act(() => void vi.advanceTimersByTime(50));
    expect(scrollBy).toHaveBeenCalled();
    fireEvent.pointerUp(grip('One'), { pointerId: 1, clientY: 300 });
  });

  it('works with the arrow keys and stays on the same row', async () => {
    vi.useRealTimers();
    grip('Two').focus();
    fireEvent.keyDown(grip('Two'), { key: 'ArrowDown' });
    await waitFor(() => expect(order()).toEqual(['One', 'Three', 'Two', 'Four']));
    expect(document.activeElement).toBe(grip('Two'));
    fireEvent.keyDown(grip('One'), { key: 'ArrowUp' });
    fireEvent.keyDown(grip('One'), { key: 'Enter' });
    expect(onMove).toHaveBeenCalledTimes(1);
  });

  it('shows the old order and says so when it could not be stored', async () => {
    vi.useRealTimers();
    onMove.mockRejectedValueOnce(new Error('full'));
    fireEvent.keyDown(grip('Two'), { key: 'ArrowDown' });
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(order()).toEqual(['One', 'Two', 'Three', 'Four']);
  });
});
