import { useId } from 'react';
import { MUSCLES, type Muscle } from '@/shared/muscles';
import type { Exercise } from '@/shared/records';
import { listText } from '@/shared/text';
import { BODY, BODY_BOX, CLIPS, type BodySide } from './body-paths';

const SIDES: BodySide[] = ['front', 'back'];

const clipsOf = (side: BodySide) => [...new Set(BODY[side].flatMap((part) => part.clip ?? []))];

/** The body from both sides. `share` is how strongly a muscle is lit, from 0 to 1. */
export function BodyMap({ share }: { share: (muscle: Muscle) => number }) {
  const id = useId();
  return (
    <div className="body-map" aria-hidden="true">
      {SIDES.map((side) => (
        <svg key={side} viewBox={BODY_BOX[side]}>
          <defs>
            {clipsOf(side).map((name) => (
              <clipPath key={name} id={`${id}${side}${name}`}>
                <path d={CLIPS[name]} />
              </clipPath>
            ))}
          </defs>
          {BODY[side].map(({ muscle, clip, path }, index) => (
            <path
              key={index}
              d={path}
              data-muscle={muscle}
              clipPath={clip && `url(#${id}${side}${clip})`}
              style={muscle && share(muscle) > 0 ? { fill: `color-mix(in oklab, var(--lit) ${Math.round(share(muscle) * 100)}%, var(--unlit))` } : undefined}
            />
          ))}
        </svg>
      ))}
    </div>
  );
}

const MAIN = 1;

/** The muscles of an exercise, the main ones apart from those that help. */
export function musclesOf(exercise: Exercise): { main: string[]; helping: string[] } {
  const all = Object.keys(MUSCLES) as Muscle[];
  const share = (muscle: Muscle) => exercise.muscles?.[muscle] ?? 0;
  return {
    main: all.filter((muscle) => share(muscle) >= MAIN).map((muscle) => MUSCLES[muscle]),
    helping: all.filter((muscle) => share(muscle) > 0 && share(muscle) < MAIN).map((muscle) => MUSCLES[muscle]),
  };
}

/** The main muscles, short enough to stand under a name. */
export function targetText(exercise: Exercise): string {
  const { main, helping } = musclesOf(exercise);
  return listText(main.length > 0 ? main : helping);
}

/** Which muscles an exercise is for, on the body and in words. */
export function TargetMuscles({ exercise }: { exercise: Exercise }) {
  const { main, helping } = musclesOf(exercise);
  if (main.length + helping.length === 0) return null;
  return (
    <section className="targets" data-skill={exercise.skill} aria-labelledby="targets">
      <h2 id="targets">Muscles</h2>
      <BodyMap share={(muscle) => ((exercise.muscles?.[muscle] ?? 0) >= MAIN ? 1 : (exercise.muscles?.[muscle] ?? 0) * 0.7)} />
      <dl>
        {main.length > 0 && (
          <div>
            <dt>Works most</dt>
            <dd>{listText(main)}</dd>
          </div>
        )}
        {helping.length > 0 && (
          <div>
            <dt>Helping</dt>
            <dd>{listText(helping)}</dd>
          </div>
        )}
      </dl>
    </section>
  );
}
