import type { FrontMove, Move, Place, SideMove, Turn } from './movements';

/**
 * Turns a movement from movements.ts into outlines for one moment of it. `at` goes from 0,
 * the start, to 1, the end. Everything is seen from the root of the figure, with y down.
 */
type Point = [x: number, y: number];

const LONG = { torso: 52, upper: 32, fore: 30, thigh: 42, shin: 44, foot: 13, hand: 12, neck: 20 };
const SHOULDERS = 14;
const HIPS = 7;

const between = (turn: Turn, at: number) => (typeof turn === 'number' ? turn : turn[0] + (turn[1] - turn[0]) * at);

const along = ([x, y]: Point, degrees: number, distance: number): Point => {
  const turn = (degrees * Math.PI) / 180;
  return [x + Math.cos(turn) * distance, y - Math.sin(turn) * distance];
};

const less = ([x, y]: Point, [dx, dy]: Point): Point => [x - dx, y - dy];

/** The leg from this hip to a foot that stays where it is, with the knee in front. */
function standing(hip: Point, foot: Point, toes = -160): readonly [knee: Point, foot: Point, toe: Point] {
  const [dx, dy] = less(foot, hip);
  const far = Math.min(Math.hypot(dx, dy), LONG.thigh + LONG.shin - 0.1);
  const way = (Math.atan2(-dy, dx) * 180) / Math.PI;
  const bend = (Math.acos((LONG.thigh ** 2 + far ** 2 - LONG.shin ** 2) / (2 * LONG.thigh * far)) * 180) / Math.PI;
  return [along(hip, way + bend, LONG.thigh), foot, along(foot, toes, LONG.foot)];
}

type Joints = Record<'hip' | 'shoulder' | 'elbow' | 'hand' | 'knuckle' | 'knee' | 'foot' | 'toe' | 'head' | 'knee2' | 'foot2' | 'toe2', Point>;

function sideJoints(move: SideMove, at: number): Joints {
  const turn = (part: Turn) => between(part, at);
  const hip: Point = [0, 0];
  const shoulder = along(hip, turn(move.torso), LONG.torso);
  const elbow = along(shoulder, turn(move.upper), LONG.upper);
  const hand = along(elbow, turn(move.fore), LONG.fore);
  const leg = ({ thigh, shin }: { thigh: Turn; shin: Turn }, foot?: Turn) => {
    const knee = along(hip, turn(thigh), LONG.thigh);
    const ankle = along(knee, turn(shin), LONG.shin);
    return [knee, ankle, along(ankle, foot === undefined ? turn(shin) + 84 : turn(foot), LONG.foot)] as const;
  };
  const [knee, foot, toe] = leg(move, move.foot);
  const { other } = move;
  const start = { hip, shoulder, hand, foot, toe }[move.root];
  const [knee2, foot2, toe2] = !other ? [knee, foot, toe] : 'foot' in other ? standing(hip, [other.foot[0] + start[0], other.foot[1] + start[1]], other.toes) : leg(other);
  const joints: Joints = {
    hip,
    shoulder,
    elbow,
    hand,
    knuckle: along(hand, turn(move.wrist ?? move.fore), move.wrist ? LONG.hand : 0),
    knee,
    foot,
    toe,
    head: along(shoulder, turn(move.head ?? move.torso), LONG.neck),
    knee2,
    foot2,
    toe2,
  };
  const root = joints[move.root];
  return Object.fromEntries(Object.entries(joints).map(([name, point]) => [name, less(point, root)])) as Joints;
}

type Side = Record<'shoulder' | 'elbow' | 'hand' | 'hip' | 'knee' | 'foot', Point>;

const pivotOf = ([x, y]: Place, isLeft: boolean): Point => [isLeft ? -x : x, y];

function frontJoints(move: FrontMove, at: number): { right: Side; left: Side; head: Point; chest: Point; middle: Point } {
  const turn = (part: Turn) => between(part, at);
  const torso = turn(move.torso);
  const upright = torso > 0;
  const middle: Point = [0, 0];
  const lean = move.lean ?? 1;
  const chest = along(middle, torso, LONG.torso * lean);
  const lift = (move.lift ?? 0) * at;
  const side = (isLeft: boolean): Side => {
    const own = isLeft ? move.other : undefined;
    const mirrored = (degrees: number) => (isLeft ? 180 - degrees : degrees);
    const part = (name: 'upper' | 'fore' | 'thigh' | 'shin') => (own?.[name] === undefined ? mirrored(turn(move[name])) : turn(own[name]));
    // Hanging upside down, the right of the picture is still the right of the picture.
    const across = torso + (isLeft === upright ? 90 : -90);
    const shoulder = along(along(chest, across, SHOULDERS), torso, lift);
    const reached = ([from, to]: readonly [Place, Place]): Point => [
      shoulder[0] + (isLeft ? -1 : 1) * between([from[0], to[0]], at),
      shoulder[1] + between([from[1], to[1]], at),
    ];
    const reach = own?.upper === undefined ? move.reach : undefined;
    const elbow = reach ? reached(reach.elbow) : along(shoulder, part('upper'), LONG.upper);
    const { lever } = move;
    const hand = lever ? along(pivotOf(lever.pivot, isLeft), mirrored(turn(lever.turn)), lever.long) : reach?.hand ? reached(reach.hand) : along(elbow, part('fore'), LONG.fore);
    const hip = along(middle, across, HIPS);
    const knee = along(hip, part('thigh'), LONG.thigh);
    return { shoulder, elbow, hand, hip, knee, foot: along(knee, part('shin'), LONG.shin) };
  };
  const right = side(false);
  const left = side(true);
  const root = move.root === 'hand' ? right.hand : middle;
  const moved = (joints: Side) => Object.fromEntries(Object.entries(joints).map(([name, point]) => [name, less(point, root)])) as Side;
  return { right: moved(right), left: moved(left), head: less(along(chest, torso, LONG.neck * (2 * lean - 1)), root), chest: less(chest, root), middle: less(middle, root) };
}

const short = (value: number) => String(Math.round(value * 10) / 10);
const dot = ([x, y]: Point, r: number) => `M${short(x - r)} ${short(y)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;

/** A limb: round at both ends, and as thick there as the joints are. */
function limb(from: Point, to: Point, thick: number, thin: number): string {
  const [dx, dy] = less(to, from);
  const distance = Math.hypot(dx, dy) || 1;
  const [nx, ny] = [-dy / distance, dx / distance];
  const edge = ([x, y]: Point, r: number) => `${short(x + nx * r)} ${short(y + ny * r)}`;
  // Drawn the same way round as the joints, so that shapes over each other never cut a hole.
  return `M${edge(from, thick)}L${edge(to, thin)}L${edge(to, -thin)}L${edge(from, -thick)}Z${dot(from, thick)}${dot(to, thin)}`;
}

const line = (from: Point | Place, to: Point) => `M${short(from[0])} ${short(from[1])}L${short(to[0])} ${short(to[1])}`;
const part = (from: Point, to: Point, share: number): Point => [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share];

export type Drawing = {
  /** The limbs on the other side of the body. */
  far: string;
  body: string;
  shorts: string;
  /** Drawn over the body with an edge, so that an arm in front of it can be seen. */
  arms: string;
  /** Cables, straps and the platform of a leg press, as lines. */
  lines: string;
  weights: string;
};

const HELD = { dumbbell: 8, plate: 15, handle: 4.5 } as const;

function drawSide(move: SideMove, at: number): Drawing {
  const j = sideJoints(move, at);
  const legs = (knee: Point, foot: Point, toe: Point) => limb(j.hip, knee, 7.4, 5.4) + limb(knee, foot, 5.4, 3.4) + limb(foot, toe, 3.4, 2.6);
  const held = move.wrist ? j.knuckle : j.hand;
  const loads = { shoulder: [j.shoulder[0] - 7, j.shoulder[1] - 3] as Point, hip: [j.hip[0], j.hip[1] - 12] as Point, belt: [j.hip[0], j.hip[1] + 30] as Point, ankle: j.foot, sled: j.foot };
  const lines = [];
  if (move.cable) lines.push(line(move.cable, move.load === 'ankle' ? j.foot : held));
  if (move.load === 'belt') lines.push(line(j.hip, loads.belt));
  if (move.load === 'sled') {
    const way = between(move.foot ?? 90, at);
    lines.push(line(along(along(j.foot, way, 26), way - 90, 6), along(along(j.foot, way, -18), way - 90, 6)));
  }
  const loaded = { shoulder: 15, hip: 15, belt: 10, ankle: 6, sled: 0 } as const;
  return {
    far: move.other ? legs(j.knee2, j.foot2, j.toe2) : '',
    body:
      limb(j.shoulder, j.hip, 8.6, 7) + legs(j.knee, j.foot, j.toe) + dot(j.head, 9),
    arms: limb(j.shoulder, j.elbow, 6, 4.4) + limb(j.elbow, j.hand, 4.4, 3.4) + (move.wrist ? limb(j.hand, j.knuckle, 3.4, 3.4) : ''),
    shorts: limb(j.hip, part(j.hip, j.knee, 0.55), 8.2, 7),
    lines: lines.join(''),
    weights: (move.holds ? dot(held, HELD[move.holds]) : '') + (move.load && loaded[move.load] ? dot(loads[move.load], loaded[move.load]) : ''),
  };
}

function drawFront(move: FrontMove, at: number): Drawing {
  const { right, left, head, chest, middle } = frontJoints(move, at);
  const half = (side: Side) =>
    limb(side.shoulder, side.hip, 6, 7) + limb(side.hip, side.knee, 7, 5.2) + limb(side.knee, side.foot, 5.2, 3.4);
  const arm = (side: Side) => limb(side.shoulder, side.elbow, 5.6, 4.4) + limb(side.elbow, side.hand, 4.4, 3.4);
  const thighs = (side: Side) => limb(side.hip, part(side.hip, side.knee, 0.5), 7.8, 6.8);
  const hands = move.cable ? [right.hand] : [right.hand, left.hand];
  return {
    far: '',
    body: half(right) + half(left) + limb(chest, middle, 11, 8) + limb(right.shoulder, left.shoulder, 6, 6) + (move.lean ? '' : dot(head, 9)),
    shorts: thighs(right) + thighs(left),
    arms: (move.lean ? dot(head, 9) : '') + arm(right) + arm(left),
    lines: (move.cable ? line(move.cable, right.hand) : '') + (move.lever ? line(pivotOf(move.lever.pivot, false), right.hand) + line(pivotOf(move.lever.pivot, true), left.hand) : ''),
    weights: move.holds ? hands.map((hand) => dot(hand, HELD[move.holds!])).join('') : '',
  };
}

export const drawMove = (move: Move, at: number): Drawing => (move.view === 'front' ? drawFront(move, at) : drawSide(move, at));

export type Box = readonly [left: number, top: number, size: number];

/** The square that holds the whole movement, from start to end. */
export function boxOf(move: Move): Box {
  if (move.zoom) return move.zoom;
  const xs: number[] = [];
  const ys: number[] = [];
  for (const at of [0, 0.25, 0.5, 0.75, 1]) {
    const joints = move.view === 'front' ? frontJoints(move, at) : null;
    const points = joints ? [...Object.values(joints.right), ...Object.values(joints.left), joints.head] : Object.values(sideJoints(move as SideMove, at));
    for (const [x, y] of points) {
      xs.push(x);
      ys.push(y);
    }
  }
  const [left, right] = [Math.min(...xs), Math.max(...xs)];
  const [top, bottom] = [Math.min(...ys), Math.max(...ys)];
  const size = Math.max(right - left, bottom - top) + 26;
  return [(left + right - size) / 2, (top + bottom - size) / 2, size];
}

/** The rhythm: two seconds there, a short stop, two seconds back, a short stop. */
export const ROUND = 5000;

export function momentAt(ms: number): number {
  const at = (ms % ROUND) / 1000;
  const ease = (share: number) => (1 - Math.cos(Math.PI * share)) / 2;
  if (at < 2) return ease(at / 2);
  if (at < 2.5) return 1;
  if (at < 4.5) return 1 - ease((at - 2.5) / 2);
  return 0;
}
