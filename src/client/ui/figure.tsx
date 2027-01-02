import { LEVELS, type Level } from '@/shared/levels';
import type { Exercise } from '@/shared/records';
import { LEVER, PLANCHE } from './figure-paths';

type Skill = NonNullable<Exercise['skill']>;

const pathsOf = (skill: Skill, level: Level) => (skill === 'front-lever' ? LEVER : PLANCHE)[level];

/** The big figure on the floor or under the bar, with the band when there is one. */
export function Figure({ skill, level, bandColor }: { skill: Skill; level: Level; bandColor?: string | undefined }) {
  const { body, shorts, far, band } = pathsOf(skill, level);
  const isHanging = skill === 'front-lever';
  return (
    <svg viewBox={isHanging ? '-122 -12 206 104' : '-122 -94 206 104'} role="img" aria-label={LEVELS[level]} className="figure">
      <path d={isHanging ? 'M-44 -3H84' : 'M-122 4H84'} className="figure-steel" />
      {far && <path d={far} className="figure-far" />}
      <path d={body} className="figure-body" />
      <path d={shorts} className="figure-shorts" />
      {bandColor && <path d={band} fill="none" stroke={bandColor} strokeWidth={4} strokeLinecap="round" />}
    </svg>
  );
}

/** The outline alone, small enough for a button or a list. */
export function MiniFigure({ skill, level }: { skill: Skill; level: Level }) {
  const { body, far, box } = pathsOf(skill, level);
  return (
    <svg viewBox={box} aria-hidden="true" className="mini-figure">
      {far && <path d={far} fill="currentColor" />}
      <path d={body} fill="currentColor" />
    </svg>
  );
}

export function HandstandFigure() {
  return (
    <svg viewBox="-80 -196 160 202" aria-hidden="true" className="mini-figure">
      <g fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
        <path d="M10 0L11 -58" strokeWidth="10" />
        <path d="M8 -62L4 -112" strokeWidth="17" />
        <path d="M4 -112L-32 -146L-66 -176M4 -112L38 -142L74 -166" strokeWidth="11" />
        <path d="M6 -62L-34 -52L-56 -34" strokeWidth="8" />
      </g>
      <circle cx="-8" cy="-42" r="10" fill="currentColor" />
    </svg>
  );
}
