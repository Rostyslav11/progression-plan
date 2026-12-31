import { useMemo } from 'react';
import { weeklyChange } from '@/shared/bodyweight';
import { routeTo } from '@/shared/paths';
import { overview, type Flag, type Standing } from '@/shared/progress';
import type { Band } from '@/shared/records';
import { fullSetText, shapeText } from '@/shared/words';
import { useToday } from '../services';
import { useTraining } from '../training';
import { ChevronIcon, DownIcon, EqualIcon, PlusIcon, UpIcon } from '../ui/icons';
import { ScreenLink } from '../ui/link';
import { ProgressTabs } from '../ui/tabs';

const GROUPS: { title: string; flags: Flag[]; Icon: typeof UpIcon }[] = [
  { title: 'Up', flags: ['up'], Icon: UpIcon },
  { title: 'Steady', flags: ['steady', 'stalled'], Icon: EqualIcon },
  { title: 'Down', flags: ['down'], Icon: DownIcon },
  { title: 'New', flags: ['new'], Icon: PlusIcon },
];

/** Every exercise, by where it is heading. What goes up is above the bar. */
export function ProgressScreen() {
  const today = useToday();
  const { history, exercises, weights, bands } = useTraining();
  const { now, older } = useMemo(() => overview(history, exercises, weights, today), [history, exercises, weights, today]);
  const isLosingWeight = (weeklyChange([...weights], today) ?? 0) < 0;

  return (
    <main className="screen">
      <h1>Progress</h1>
      <ProgressTabs current="/progress" />
      {now.length + older.length === 0 && <p className="empty">Log an exercise twice, and you see here if it goes up</p>}
      {GROUPS.map(({ title, flags, Icon }) => {
        const list = flags.flatMap((flag) => now.filter((item) => item.flag === flag));
        return (
          <div key={title} className="standings">
            {list.length > 0 && (
              <section aria-label={title}>
                <h2>{title}</h2>
                <Standings {...{ list, bands, Icon }} />
                {title === 'Steady' && isLosingWeight && <p className="note soft">Your weight is going down, so steady counts as good.</p>}
              </section>
            )}
            {title === 'Up' && now.length > 0 && <div aria-hidden="true" className="bar" />}
          </div>
        );
      })}
      {older.length > 0 && (
        <details className="entries">
          <summary>
            Not done for 4 weeks ({older.length})
            <ChevronIcon size={20} />
          </summary>
          <Standings list={older} bands={bands} />
        </details>
      )}
    </main>
  );
}

function Standings({ list, bands, Icon }: { list: Standing[]; bands: readonly Band[]; Icon?: typeof UpIcon }) {
  return (
    <ul>
      {list.map(({ exercise, set, note }) => (
        <li key={exercise.id}>
          <ScreenLink to={routeTo('/trend', { exercise: exercise.id })}>
            {Icon && (
              <i aria-hidden="true">
                <Icon size={18} weight={2.6} />
              </i>
            )}
            <span>
              <b>{[exercise.name, shapeText(set, bands).toLowerCase()].filter(Boolean).join(', ')}</b>
              {Icon && <small>{note}</small>}
            </span>
            <b>{fullSetText(set, exercise)}</b>
          </ScreenLink>
        </li>
      ))}
    </ul>
  );
}
