import { describe, expect, it } from 'vitest';
import type { Exercise } from './records';
import { toSlug, freeSlug, matches, formatNumber, parseAmount } from './text';
import { aimText, clock, daySetsText, fullSetText, goalText, setsText, setText, shapeText } from './words';
import { allMachines, MACHINE_LIST } from './machines';
import { harder } from './levels';

const press: Exercise = { id: 'press', name: 'Press', measure: 'weight' };
const pullUp: Exercise = { ...press, bodyweight: true };
const hold: Exercise = { id: 'hold', name: 'Hold', measure: 'hold' };
const raises: Exercise = { id: 'raises', name: 'Raises', measure: 'reps', bent: true };

describe('one set in words', () => {
  it.each([
    [press, { kg: 62.5, reps: 7.6 }, '62.5 kg × 7.6'],
    [press, { kg: 11.25, reps: 8, other: 7 }, '11.25 kg × 8/7'],
    [press, { stack: 9, reps: 8 }, 'pin 9 × 8'],
    [press, { kg: 40 }, '40 kg × ?'],
    [pullUp, { reps: 9 }, '9 reps'],
    [pullUp, { kg: 0, reps: 9 }, '9 reps'],
    [hold, { seconds: 6 }, '6 s'],
    [hold, { note: '4 tries' }, '4 tries'],
    [raises, { reps: 4, bent: 2 }, '4 + 2'],
    [raises, { reps: 5, bent: 0 }, '5'],
  ])('%o %o', (exercise, set, text) => expect(setText(set, exercise)).toBe(text));
});

describe('all sets of a day in words', () => {
  it('names the weight only when it changed', () => {
    expect(setsText([{ kg: 30, reps: 7.6 }, { kg: 30, reps: 6 }], press)).toBe('7.6 and 6');
    expect(setsText([{ kg: 40, reps: 13 }, { kg: 50, reps: 8 }], press)).toBe('40 × 13, 50 × 8');
  });
  it('names the weight when another one is on screen now', () => {
    expect(setsText([{ kg: 30, reps: 8 }, { kg: 30, reps: 8 }], press, 32.5)).toBe('8 and 8 at 30 kg');
    expect(setsText([{ kg: 30, reps: 8 }], press, 30)).toBe('8 reps');
  });
  it('names the seconds once', () => {
    expect(setsText([{ seconds: 6 }, { seconds: 8 }, { seconds: 10 }], hold)).toBe('6, 8, 10 s');
    expect(setsText([{ seconds: 6 }, { note: 'fell' }], hold)).toBe('6 s, fell');
  });
  it('shows both parts of raises', () => {
    expect(setsText([{ reps: 4, bent: 2 }, { reps: 3 }], raises)).toBe('4 + 2, 3');
  });
});

it('says what is planned', () => {
  expect(goalText({ sets: 2, from: 5, to: 8 }, press)).toBe('2 × 5–8');
  expect(goalText({ sets: 3, from: 6, to: 6 }, hold)).toBe('3 × 6 s');
  expect(goalText({ sets: 0, from: 0, to: 0, minutes: 10 }, hold)).toBe('10 min');
  expect(goalText({ sets: 0, from: 0, to: 0 }, hold)).toBe('');
  expect(aimText({ sets: 2, from: 5, to: 8 })).toBe('aim for 5 to 8');
  expect(aimText({ sets: 2, from: 4, to: 4 })).toBe('aim for 4');
});

it('names the level, the side and the band', () => {
  const bands = [{ id: 'thin', name: 'Thin gray', color: '#aaaaaa' }];
  expect(shapeText({ level: 'super-tuck', band: 'thin' }, bands)).toBe('Super advanced tuck, thin gray band');
  expect(shapeText({ level: 'full', band: 'light-pink' }, bands)).toBe('Full, light pink band');
  expect(shapeText({ side: 'right' }, bands)).toBe('Right');
  expect(shapeText({}, bands)).toBe('');
});

it('counts down in minutes and seconds', () => {
  expect([125, 60, 5].map(clock)).toEqual(['2:05', '1:00', '0:05']);
});

describe('names and ids', () => {
  it('makes an id out of a name, and a free one when it is taken', () => {
    expect(toSlug('Dual Abductor / Adductor')).toBe('dual-abductor-adductor');
    expect(toSlug('Жим')).toBe('unnamed');
    expect(freeSlug('row', ['row', 'row-2'])).toBe('row-3');
    expect(freeSlug('row', [])).toBe('row');
  });
  it('finds words in any order', () => {
    expect(matches('Selection 900 Leg Curl', 'curl leg')).toBe(true);
    expect(matches('Selection 900 Leg Curl', 'arm')).toBe(false);
    expect(matches('Anything', '')).toBe(true);
  });
  it('keeps quarter kilos and drops noise', () => {
    expect([11.25, 7.6000001, 30].map(formatNumber)).toEqual(['11.25', '7.6', '30']);
  });
});

it('reads what a person types', () => {
  expect(['7,6', '7.6', ' 8 ', '7.'].map(parseAmount)).toEqual([7.6, 7.6, 8, 7]);
  expect(['', 'x', '1000', '-1', '1.234'].map(parseAmount)).toEqual([null, null, null, null, null]);
});

describe('the machine list', () => {
  it('has a different id for every machine', () => {
    expect(new Set(MACHINE_LIST.map((machine) => machine.id)).size).toBe(MACHINE_LIST.length);
  });
  it('shows the person’s own version of a listed machine once', () => {
    const mine = { id: 'artis-squat', name: 'Squat', line: 'Artis', setup: 'Seat 3', mine: true };
    const all = allMachines([mine]);
    expect(all.filter((machine) => machine.id === 'artis-squat')).toEqual([mine]);
    expect(all).toHaveLength(MACHINE_LIST.length);
  });
});

it('never goes past the hardest level', () => {
  expect(harder('tuck', 1)).toBe('advanced-tuck');
  expect(harder('full', 1)).toBe('full');
});

it('names what the numbers of a set and of a whole day are', () => {
  const press: Exercise = { id: 'press', name: 'Press', measure: 'weight' };
  const pulls: Exercise = { id: 'pulls', name: 'Pull-ups', measure: 'weight', bodyweight: true };
  const raises: Exercise = { id: 'raises', name: 'Raises', measure: 'reps', bent: true };
  const hold: Exercise = { id: 'hold', name: 'Hold', measure: 'hold' };
  expect([fullSetText({ reps: 6.5 }, raises), fullSetText({ reps: 1 }, raises), fullSetText({ kg: 40, reps: 8 }, press), fullSetText({ seconds: 6 }, hold)]).toEqual(['6.5 reps', '1 rep', '40 kg × 8', '6 s']);
  expect(daySetsText([{ kg: 40, reps: 8 }, { kg: 40, reps: 7 }], press)).toBe('8 and 7 at 40 kg');
  expect(daySetsText([{ kg: 40, reps: 8 }, { kg: 45, reps: 5 }], press)).toBe('40 × 8, 45 × 5');
  expect(daySetsText([{ kg: 0, reps: 10 }, { kg: 0, reps: 9 }], pulls)).toBe('10 and 9 reps');
  expect(daySetsText([{ reps: 4, bent: 1 }, { reps: 3 }], raises)).toBe('4 + 1, 3 reps');
  expect(daySetsText([{ seconds: 6 }, { seconds: 5 }], hold)).toBe('6 and 5 s');
});
