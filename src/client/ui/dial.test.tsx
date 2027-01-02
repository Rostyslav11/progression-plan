// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { arc, Dial, oneLess, oneMore } from './dial';

const setup = (over: Partial<Parameters<typeof Dial>[0]> = {}) => {
  const props = { onLess: vi.fn(), onMore: vi.fn(), onChange: vi.fn() };
  const { container } = render(
    <Dial label="Reps" unit="reps" value={5} goal={8} lessLabel="One rep less" moreLabel="One rep more" title="Target 8" sets={{ done: 1, planned: 3 }} {...props} {...over} />,
  );
  return { ...props, container };
};
const filled = (container: HTMLElement) => container.querySelector<SVGPathElement>('.dial-fill')!;

it('fills up to the target and no further', () => {
  const offset = (value: number) => Number(filled(setup({ value }).container).style.strokeDashoffset);
  expect(offset(4)).toBe(50);
  expect(offset(8)).toBe(0);
  expect(offset(12)).toBe(0);
});

it('stays empty when there is nothing to reach', () => {
  const { container } = setup({ goal: 0 });
  expect(filled(container).getAttribute('data-empty')).toBe('true');
  expect(container.querySelector('.dial')?.getAttribute('data-reached')).toBe('false');
});

it('shows every set of today around the number, extra ones too', () => {
  const marks = (sets: { done: number; planned: number }) => [...setup({ sets }).container.querySelectorAll('.dial-set')].map((mark) => mark.getAttribute('data-done'));
  expect(marks({ done: 1, planned: 3 })).toEqual(['true', 'false', 'false']);
  expect(marks({ done: 4, planned: 3 })).toHaveLength(4);
});

it('goes up and down with its round buttons, and says what the number means', async () => {
  const { onLess, onMore } = setup({ detail: 'Record 40 kg × 8' });
  await userEvent.click(screen.getByRole('button', { name: 'One rep less' }));
  await userEvent.click(screen.getByRole('button', { name: 'One rep more' }));
  expect([onLess, onMore].map((fn) => fn.mock.calls.length)).toEqual([1, 1]);
  expect(screen.getByRole('status').textContent).toBe('Target 8Record 40 kg × 8');
});

it('steps in whole reps, also from part of a rep', () => {
  expect([oneLess(5), oneLess(5.5), oneLess(0), oneMore(5), oneMore(5.5)]).toEqual([4, 5, 0, 6, 6]);
});

it('draws the long way round only when the piece is more than half a circle', () => {
  expect(arc(118, 0, 1)).toContain(' 0 1 1 ');
  expect(arc(138, 0, 0.3)).toContain(' 0 0 1 ');
});
