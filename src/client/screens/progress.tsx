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
import { Ring } from '../ui/ring';
import { scrollBehavior } from '../ui/scroll';
import { ProgressTabs } from '../ui/tabs';

const GROUPS: { title: string; flags: Flag[]; Icon: typeof UpIcon }[] = [
  { title: 'Up', flags: ['up'], Icon: UpIcon },
  { title: 'Steady', flags: ['steady', 'stalled'], Icon: EqualIcon },
  { title: 'Down', flags: ['down'], Icon: DownIcon },
  { title: 'New', flags: ['new'], Icon: PlusIcon },
];

/** Every exercise, by where it is heading. What goes up comes first. */
export function ProgressScreen() {
  const today = useToday();
  const { history, exercises, weights, bands } = useTraining();
  const { now, older } = useMemo(() => overview(history, exercises, weights, today), [history, exercises, weights, today]);
  const groups = GROUPS.map((group) => ({ ...group, list: group.flags.flatMap((flag) => now.filter((item) => item.flag === flag)) }));
  const isLosingWeight = (weeklyChange([...weights], today) ?? 0) < 0;

  return (
    <main className="screen">
      <h1>Progress</h1>
      <ProgressTabs current="/progress" />
      {now.length + older.length === 0 && <p className="empty">Log an exercise twice, and you see here if it goes up</p>}
      {now.length > 0 && (
        <div role="group" aria-label="Summary" className="tally">
          {groups.map(({ title, list }) => (
            <button key={title} type="button" aria-label={`${list.length} ${title}`} disabled={list.length === 0} onClick={() => document.getElementById(title)?.scrollIntoView({ behavior: scrollBehavior() })}>
              <span>
                {title}
                <b>{list.length}</b>
              </span>
              <Ring share={list.length / now.length} />
            </button>
          ))}
        </div>
      )}
      {groups.map(({ title, list, Icon }) => {
        return (
          <div key={title} id={title} className="standings" data-group={title}>
            {list.length > 0 && (
              <section aria-label={title}>
                <h2>{title}</h2>
                <Standings {...{ list, bands, Icon }} />
                {title === 'Steady' && isLosingWeight && <p className="note soft">Your weight is going down, so steady counts as good.</p>}
              </section>
            )}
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
