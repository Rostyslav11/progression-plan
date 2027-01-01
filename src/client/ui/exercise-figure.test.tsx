// @vitest-environment jsdom
import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Exercise } from '@/shared/records';
import { ExerciseFigure } from './exercise-figure';
import { ROUND } from './pose';

const CURLS: Exercise = { id: 'curl', name: 'Hammer curls', measure: 'weight', muscles: { biceps: 1 } };

let frames: FrameRequestCallback[] = [];
let look: (isIntersecting: boolean) => void;
let wantsLess = false;

beforeEach(() => {
  frames = [];
  wantsLess = false;
  vi.stubGlobal('requestAnimationFrame', (draw: FrameRequestCallback) => frames.push(draw));
  vi.stubGlobal('matchMedia', () => ({ matches: wantsLess }));
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(tell: (entries: { isIntersecting: boolean }[]) => void) {
        look = (isIntersecting) => act(() => tell([{ isIntersecting }]));
      }
      observe() {}
      disconnect() {}
    },
  );
});

afterEach(() => vi.unstubAllGlobals());

/** Lets the shared clock show the picture of this moment. */
const showAt = (ms: number) => frames.splice(0).forEach((draw) => draw(ms));
const arms = (box: HTMLElement) => box.querySelector('.move-arms')!.getAttribute('d');

describe('the figure of an exercise', () => {
  it('moves while it is on screen, and stands still when it is not', () => {
    const { container, unmount } = render(<ExerciseFigure exercise={CURLS} />);
    const still = arms(container);
    look(true);
    showAt(1000);
    showAt(1000 + 2500);
    const later = arms(container);
    expect(later).not.toBe(still);
    look(false);
    showAt(5000);
    expect(arms(container)).toBe(later);
    expect(frames).toHaveLength(0);
    unmount();
  });

  it('rests at the end of the movement after its rounds, until it comes into view again', () => {
    const { container, unmount } = render(<ExerciseFigure exercise={CURLS} rounds={2} />);
    const still = arms(container);
    look(true);
    showAt(20_000);
    showAt(20_000 + ROUND + 2500);
    expect(arms(container)).not.toBe(still);
    showAt(20_000 + 2 * ROUND);
    expect(arms(container)).toBe(still);
    showAt(60_000);
    expect(frames).toHaveLength(0);
    look(true);
    showAt(70_000);
    showAt(72_500);
    expect(arms(container)).not.toBe(still);
    unmount();
  });

  it('does not move for people who asked for less motion', () => {
    wantsLess = true;
    render(<ExerciseFigure exercise={CURLS} />);
    expect(frames).toHaveLength(0);
  });

  it('shows a hold at its level, a handstand, and a dumbbell for the unknown', () => {
    const outline = (exercise: Exercise, level?: 'tuck' | 'full') => {
      const { container } = render(<ExerciseFigure exercise={exercise} level={level} />);
      return container.innerHTML;
    };
    const hold: Exercise = { id: 'planche', name: 'Planche hold', measure: 'hold', skill: 'planche', levels: true };
    expect(outline(hold, 'tuck')).not.toBe(outline(hold, 'full'));
    expect(outline(hold)).toContain('mini-figure');
    expect(outline({ id: 'handstand', name: 'Handstand', measure: 'hold', skill: 'handstand' })).toContain('mini-figure');
    expect(outline({ id: 'walk', name: 'Farmer walk', measure: 'weight' })).not.toMatch(/mini-figure|moving-figure/);
  });

  it('puts a bar on the back behind the body', () => {
    const { container } = render(<ExerciseFigure exercise={{ id: 'squat', name: 'Squat', measure: 'weight' }} />);
    const parts = [...container.querySelectorAll('path')].map((path) => path.getAttribute('class'));
    expect(parts.indexOf('move-weights')).toBeLessThan(parts.indexOf('move-body'));
  });
});
