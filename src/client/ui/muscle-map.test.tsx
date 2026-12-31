// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { MUSCLES } from '@/shared/muscles';
import type { Exercise } from '@/shared/records';
import { BODY } from './body-paths';
import { TargetMuscles, targetText } from './muscle-map';

const dips: Exercise = { id: 'dips', name: 'Dips', measure: 'weight', muscles: { triceps: 1, chest: 1, 'front-delts': 0.5 } };
const lit = () => new Set([...document.querySelectorAll<SVGElement>('.body-map path[style]')].map((part) => part.dataset.muscle));

it('names the muscles that work most apart from those that help', () => {
  render(<TargetMuscles exercise={dips} />);
  expect(screen.getByText('Works most').nextSibling?.textContent).toBe('Chest and triceps');
  expect(screen.getByText('Helping').nextSibling?.textContent).toBe('Front delts');
  expect(lit()).toEqual(new Set(['triceps', 'chest', 'front-delts']));
});

it('names what helps when nothing works most', () => {
  expect(targetText(dips)).toBe('Chest and triceps');
  expect(targetText({ ...dips, muscles: { forearms: 0.5, biceps: 0.5, core: 0.5 } })).toBe('Biceps, forearms and core');
});

it('leaves the section out when the muscles are not known', () => {
  const { container } = render(<TargetMuscles exercise={{ id: 'walk', name: 'Walk', measure: 'reps' }} />);
  expect(container.textContent).toBe('');
});

it('has every muscle somewhere on the body', () => {
  const drawn = new Set([...BODY.front, ...BODY.back].map((part) => part.muscle).filter(Boolean));
  expect([...drawn].sort()).toEqual(Object.keys(MUSCLES).sort());
});
