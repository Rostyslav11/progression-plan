// @vitest-environment jsdom
import { render } from '@testing-library/react';
import { expect, it } from 'vitest';
import { Ring } from './ring';

it('fills by the share, and draws nothing for none', () => {
  const circles = (share: number) => [...render(<Ring share={share} />).container.querySelectorAll('circle')];
  expect(circles(0)).toHaveLength(1);
  expect(circles(0.25)[1]!.getAttribute('stroke-dasharray')).toBe('25 100');
});
