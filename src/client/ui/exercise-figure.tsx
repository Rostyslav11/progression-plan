import { useMemo, useRef } from 'react';
import type { Level } from '@/shared/levels';
import type { Exercise } from '@/shared/records';
import { HandstandFigure, MiniFigure } from './figure';
import { DumbbellIcon } from './icons';
import type { Move } from './movements';
import { useMoving } from './moving';
import { boxOf, drawMove, type Drawing } from './pose';
import { moveOf } from './which-move';

type Props = {
  exercise: Exercise;
  /** How the body is held, for a skill with levels. */
  level?: Level | undefined;
  /** How often it moves before it rests. Left out, it goes on for as long as it can be seen. */
  rounds?: number;
};

/** What an exercise looks like: moving where there is a movement, still for a hold. */
export function ExerciseFigure({ exercise, level = 'full', rounds = Infinity }: Props) {
  const move = useMemo(() => moveOf(exercise, level), [exercise, level]);
  return (
    <span className="exercise-figure" data-skill={exercise.skill} aria-hidden="true">
      {move ? (
        <MovingFigure move={move} rounds={rounds} />
      ) : exercise.skill === 'handstand' ? (
        <HandstandFigure />
      ) : exercise.skill ? (
        <MiniFigure skill={exercise.skill} level={level} />
      ) : (
        <DumbbellIcon size={26} />
      )}
    </span>
  );
}

const PARTS = ['far', 'lines', 'body', 'shorts', 'arms'] as const satisfies readonly (keyof Drawing)[];

function MovingFigure({ move, rounds }: { move: Move; rounds: number }) {
  const svg = useRef<SVGSVGElement>(null);
  const still = useMemo(() => drawMove(move, 1), [move]);
  const [left, top, size] = useMemo(() => boxOf(move), [move]);
  // The pictures in between go straight to the page: thirty a second would be too much for React.
  useMoving(svg, rounds, (at) => {
    const drawing = drawMove(move, at);
    for (const path of svg.current?.querySelectorAll<SVGPathElement>('path[data-part]') ?? []) {
      path.setAttribute('d', drawing[path.dataset['part'] as keyof Drawing]);
    }
  });
  const weights = still.weights && <path key="weights" data-part="weights" className="move-weights" d={still.weights} />;
  // A bar on the back or the hips lies behind the body, one in the hands is in front.
  const isBehind = move.view !== 'front' && (move.load === 'shoulder' || move.load === 'hip');
  return (
    <svg ref={svg} viewBox={`${left} ${top} ${size} ${size}`} className="moving-figure">
      {move.scene && <path className="move-scene" d={move.scene} />}
      {isBehind && weights}
      {PARTS.map((part) => still[part] && <path key={part} data-part={part} className={`move-${part}`} d={still[part]} />)}
      {!isBehind && weights}
    </svg>
  );
}
