import { LEVEL_ORDER, LEVELS, type Level } from '@/shared/levels';
import type { Band, Exercise } from '@/shared/records';
import { Figure, MiniFigure } from './figure';
import { PlusIcon } from './icons';
import { ScreenLink } from './link';

type Props = {
  skill: NonNullable<Exercise['skill']>;
  level: Level;
  band: string | undefined;
  bands: readonly Band[];
  onLevel: (level: Level) => void;
  onBand: (band: string | undefined) => void;
};

/** The chosen level as a card, with the levels and bands to choose from. */
export function SkillPanel({ skill, level, band, bands, onLevel, onBand }: Props) {
  const used = bands.find((item) => item.id === band);
  return (
    <>
      <div className="level-card" data-skill={skill}>
        <p>
          <b>{LEVELS[level]}</b>
          <span>
            Level {LEVEL_ORDER.indexOf(level) + 1} of {LEVEL_ORDER.length}
          </span>
        </p>
        <Figure skill={skill} level={level} bandColor={used?.color} />
      </div>
      <div role="group" aria-label="Level" className="levels" data-skill={skill}>
        {LEVEL_ORDER.map((item) => (
          <button key={item} type="button" aria-label={LEVELS[item]} aria-pressed={item === level} onClick={() => onLevel(item)}>
            <MiniFigure skill={skill} level={item} />
          </button>
        ))}
      </div>
      <div role="group" aria-label="Band" className="bands">
        <button type="button" className="chip" aria-pressed={band === undefined} onClick={() => onBand(undefined)}>
          No band
        </button>
        {bands.map((item) => (
          <button key={item.id} type="button" className="chip" aria-pressed={item.id === band} onClick={() => onBand(item.id)}>
            <i aria-hidden="true" style={{ background: item.color }} />
            {item.name}
          </button>
        ))}
        <ScreenLink to="/bands" className="round small" aria-label="Your bands">
          <PlusIcon size={22} />
        </ScreenLink>
      </div>
    </>
  );
}
