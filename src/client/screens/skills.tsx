import { useMemo, useState } from 'react';
import { addDays } from '@/shared/dates';
import { LEVELS } from '@/shared/levels';
import { nextLevel } from '@/shared/progression';
import { ACTIVE_DAYS, standingOf } from '@/shared/progress';
import { routeTo } from '@/shared/paths';
import type { Exercise } from '@/shared/records';
import { levelRows, type LevelSkill } from '@/shared/skills';
import { fullSetText, shapeText } from '@/shared/words';
import { useToday } from '../services';
import { useTraining, type Training } from '../training';
import { Choice } from '../ui/choice';
import { ExerciseFigure } from '../ui/exercise-figure';
import { MiniFigure } from '../ui/figure';
import { ChevronIcon } from '../ui/icons';
import { ScreenLink } from '../ui/link';
import { MoveUps, upsNow } from '../ui/progression';
import { ProgressTabs } from '../ui/tabs';

const SKILLS = [
  { value: 'planche', label: 'Planche' },
  { value: 'front-lever', label: 'Front lever' },
] as const;

const ORDER = ['planche', 'front-lever', 'handstand'];

/** Where every skill is now and what comes next, then the way from tuck to full. */
export function SkillsScreen() {
  const training = useTraining();
  const today = useToday();
  const { exercises, history } = training;
  const since = addDays(today, -ACTIVE_DAYS);
  const list = [...exercises.values()]
    .filter((exercise) => exercise.skill && (history.get(exercise.id)?.[0]?.session.day ?? '') > since)
    .sort((a, b) => ORDER.indexOf(a.skill!) - ORDER.indexOf(b.skill!));

  return (
    <main className="screen">
      <h1>Progress</h1>
      <ProgressTabs current="/skills" />
      {list.length > 0 && (
        <section aria-labelledby="now">
          <h2 id="now">Now and next</h2>
          <ul className="skill-cards">
            {list.map((exercise) => (
              <SkillCard key={exercise.id} {...{ training, exercise, today }} />
            ))}
          </ul>
        </section>
      )}
      <Ladder training={training} />
    </main>
  );
}

function SkillCard({ training, exercise, today }: { training: Training; exercise: Exercise; today: string }) {
  const { history, exercises, weights, bands } = training;
  const past = history.get(exercise.id)!;
  const standing = useMemo(() => standingOf(past, exercise, exercises, weights), [past, exercise, exercises, weights]);
  const step = exercise.path?.[exercise.pathAt ?? 0];
  const level = past[0]?.sets[0]?.level ?? (exercise.levels ? 'tuck' : 'full');
  const now = standing && [fullSetText(standing.set, exercise), shapeText(standing.set, bands).toLowerCase()].filter(Boolean).join(', ');
  return (
    <li className="card" data-skill={exercise.skill}>
      <ScreenLink to={routeTo('/trend', { exercise: exercise.id })}>
        <ExerciseFigure exercise={exercise} level={level} rounds={3} />
        <span>
          <b>{exercise.name}</b>
          {now && <small>{standing?.flag === 'new' ? now : `${now}. ${standing?.note}`}</small>}
          {step && <small>{step}</small>}
        </span>
        <ChevronIcon size={20} />
      </ScreenLink>
      <MoveUps ups={upsNow(training, exercise, today)} />
    </li>
  );
}

/** From tuck to full: what was reached at each level. */
function Ladder({ training }: { training: Training }) {
  const [skill, setSkill] = useState<LevelSkill>('planche');
  const rows = levelRows(skill, training.history, training.exercises, training.bands);
  // Where the exercises with levels are now. Raises are always done at full.
  const now = rows.filter((row) => row.now.some((exercise) => exercise.levels)).map((row) => row.level);
  const next = now.length > 0 ? nextLevel(now[0]!) : null;
  return (
    <section aria-labelledby="ladder">
      <h2 id="ladder">From tuck to full</h2>
      <Choice label="Skill" options={SKILLS} value={skill} onChange={setSkill} />
      <ol className="ladder" data-skill={skill} aria-label="Levels">
        {rows.map(({ level, bests }) => {
          const isNow = now.includes(level);
          return (
            <li key={level} aria-current={isNow ? 'step' : undefined} data-reached={bests.length > 0}>
              <MiniFigure skill={skill} level={level} />
              <div>
                <b>{LEVELS[level]}</b>
                {bests.map(({ exercise, text, band }) => (
                  <small key={`${exercise.id}/${band}`}>
                    {exercise.name} {text}
                    {band && `, ${band.toLowerCase()} band`}
                  </small>
                ))}
                {bests.length === 0 && <small>{level === next ? 'Next' : 'Not logged'}</small>}
              </div>
              {isNow && <span className="badge">Now</span>}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
