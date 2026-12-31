import { useEffect, useRef, type RefObject } from 'react';
import { momentAt, ROUND } from './pose';

/** Thirty pictures a second look smooth at this pace, and cost half as much as sixty. */
const FRAME_MS = 1000 / 30 - 2;
/** Where a round begins: at the end of the movement, which shows best what it is. */
export const REST_AT = 2000;

type Figure = { since: number | null; rounds: number; draw: (at: number) => void };

const running = new Set<Figure>();
let frame = 0;
let drawnAt = 0;

function tick(now: number) {
  frame = running.size > 0 ? requestAnimationFrame(tick) : 0;
  if (now - drawnAt < FRAME_MS) return;
  drawnAt = now;
  for (const figure of running) {
    figure.since ??= now;
    const passed = now - figure.since;
    if (passed >= figure.rounds * ROUND) {
      running.delete(figure);
      figure.draw(momentAt(REST_AT));
    } else {
      figure.draw(momentAt(passed + REST_AT));
    }
  }
}

function start(figure: Figure) {
  figure.since = null;
  running.add(figure);
  if (!frame) frame = requestAnimationFrame(tick);
}

/**
 * Calls `draw` while the element is on screen, for so many rounds each time it comes into view.
 * All figures share one clock. Nobody who asked their phone for less motion sees any.
 */
export function useMoving(element: RefObject<Element | null>, rounds: number, draw: (at: number) => void) {
  const latest = useRef(draw);
  useEffect(() => {
    latest.current = draw;
  });
  useEffect(() => {
    const target = element.current;
    if (!target || typeof IntersectionObserver === 'undefined' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const figure: Figure = { since: null, rounds, draw: (at) => latest.current(at) };
    const observer = new IntersectionObserver((entries) => {
      if (entries.at(-1)?.isIntersecting) start(figure);
      else running.delete(figure);
    });
    observer.observe(target);
    return () => {
      observer.disconnect();
      running.delete(figure);
    };
  }, [element, rounds]);
}
