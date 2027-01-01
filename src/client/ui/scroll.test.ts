// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { stubMedia } from '@/test/render';
import { scrollBehavior } from './scroll';

it('slides, and jumps for people who asked for less motion', () => {
  stubMedia();
  expect(scrollBehavior()).toBe('smooth');
  stubMedia('(prefers-reduced-motion: reduce)');
  expect(scrollBehavior()).toBe('auto');
});
