// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { PartialRep } from './partial-rep';

it('adds part of a rep to the whole ones, and takes it off again', () => {
  const onReps = vi.fn();
  const { rerender, container } = render(<PartialRep reps={7} onReps={onReps} />);
  const slider = screen.getByRole('slider', { name: 'How far the last rep got' });
  expect(slider.getAttribute('aria-valuetext')).toBe('Full reps only');
  fireEvent.change(slider, { target: { value: '4' } });
  expect(onReps).toHaveBeenLastCalledWith(7.4);

  rerender(<PartialRep reps={7.4} onReps={onReps} />);
  expect(screen.getByText('40% of the way')).toBeTruthy();
  expect(container.querySelectorAll('[data-on="true"]')).toHaveLength(4);
  fireEvent.change(slider, { target: { value: '0' } });
  expect(onReps).toHaveBeenLastCalledWith(7);
});
