import { describe, expect, it } from 'vitest';
import { MOVES, type Move } from './movements';
import { boxOf, drawMove, momentAt } from './pose';

const moves = Object.entries<Move>(MOVES);
const MOMENTS = [0, 0.25, 0.5, 0.75, 1];

/** Where the lines of an outline start: at the joints, give or take their thickness. */
const startsOf = (outline: string) => [...outline.matchAll(/M(-?[\d.]+) (-?[\d.]+)/g)].map(([, x, y]) => [Number(x), Number(y)] as const);

describe('the movements', () => {
  it.each(moves)('%s moves, and can be drawn at every moment', (_, move) => {
    const pictures = MOMENTS.map((at) => Object.values(drawMove(move, at)).join(''));
    expect(new Set(pictures).size).toBe(MOMENTS.length);
    expect(pictures.join('')).not.toMatch(/NaN|Infinity|undefined/);
  });

  it.each(moves.filter(([, move]) => !move.zoom))('%s stays inside its picture', (_, move) => {
    const [left, top, size] = boxOf(move);
    for (const at of MOMENTS) {
      for (const [x, y] of startsOf(drawMove(move, at).body + drawMove(move, at).arms)) {
        expect(x).toBeGreaterThanOrEqual(left);
        expect(x).toBeLessThanOrEqual(left + size);
        expect(y).toBeGreaterThanOrEqual(top);
        expect(y).toBeLessThanOrEqual(top + size);
      }
    }
  });

  it('keeps the hands on the bar and the back foot on the bench', () => {
    const handAt = (at: number) => startsOf(drawMove(MOVES['pull-up'], at).arms).at(-1);
    expect(handAt(0)).toEqual(handAt(1));
    const footAt = (at: number) => startsOf(drawMove(MOVES['split-squat'], at).far).at(-1);
    expect(footAt(0)).toEqual(footAt(0.5));
    expect(footAt(0.5)).toEqual(footAt(1));
  });

  it('ties the cable of a kickback to the ankle, which it follows', () => {
    const cableAt = (at: number) => drawMove(MOVES['cable-kickback'], at).lines;
    expect(cableAt(0)).not.toBe(cableAt(1));
    const { weights } = drawMove(MOVES['cable-kickback'], 1);
    const end = cableAt(1).split('L')[1]!.split(' ').map(Number);
    expect(startsOf(weights)[0]![0]).toBeCloseTo(end[0]! - 6, 0);
  });

  it('keeps the back foot on the wall while the front knee bends', () => {
    const footAt = (at: number) => startsOf(drawMove(MOVES['wall-deadlift'], at).far).at(-1);
    expect(footAt(0)).toEqual(footAt(1));
    const { shin, thigh } = MOVES['wall-deadlift'];
    expect(shin[1] - thigh[1]).toBeLessThan(shin[0] - thigh[0] - 40);
  });

  it('swings the hands of the multifly around its pivots, from out wide down and together', () => {
    const at = (moment: number) => {
      const [right, left] = drawMove(MOVES['multi-fly'], moment).lines.split('M').slice(1).map((one) => one.split(/[ L]/).map(Number) as [number, number, number, number]);
      return { right: right!, left: left! };
    };
    const arms = MOMENTS.map((moment) => at(moment).right);
    for (const [x, y, handX, handY] of arms) {
      expect([x, y]).toEqual(arms[0]!.slice(0, 2));
      expect(Math.hypot(handX - x, handY - y)).toBeCloseTo(57, 0);
    }
    expect(at(0).right[2] - at(0).left[2]).toBeGreaterThan(120);
    expect(at(1).right[2] - at(1).left[2]).toBeLessThan(20);
    expect(at(1).right[3] - at(0).right[3]).toBeGreaterThan(45);
    expect(at(0.5).left[2]).toBeCloseTo(-at(0.5).right[2]);
  });

  it('draws the archer pull with one arm, back past the chest, while the other stays along the cable', () => {
    const arms = (at: number) => startsOf(drawMove(MOVES['archer-pull'], at).arms);
    const handle = (at: number) => startsOf(drawMove(MOVES['archer-pull'], at).weights);
    expect(handle(0)).toHaveLength(1);
    expect(handle(1)[0]![0] - handle(0)[0]![0]).toBeGreaterThan(45);
    // The forearm of the free arm, drawn last, only moves as far as the body leans.
    expect(Math.abs(arms(1).at(-1)![0] - arms(0).at(-1)![0])).toBeLessThan(15);
  });

  it('draws a leg that cannot reach its place stretched out', () => {
    const picture = drawMove({ ...MOVES['split-squat'], other: { foot: [-400, 0] } }, 0);
    expect(picture.far).not.toContain('NaN');
  });
});

describe('the rhythm', () => {
  it('goes there, stops, comes back, stops, and starts again', () => {
    expect([0, 1000, 2000, 2400, 3500, 4500, 4900, 5000].map((ms) => Math.round(momentAt(ms) * 100) / 100)).toEqual([0, 0.5, 1, 1, 0.5, 0, 0, 0]);
    expect(momentAt(6000)).toBeCloseTo(momentAt(1000));
  });
});
