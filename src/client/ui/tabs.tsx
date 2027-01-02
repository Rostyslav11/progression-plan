import type { AppPath } from '@/shared/paths';
import { DotsIcon, ProgressIcon, TodayIcon } from './icons';
import { ScreenLink } from './link';

const TABS: { to: AppPath; label: string; Icon: typeof TodayIcon; weight: [number, number] }[] = [
  { to: '/', label: 'Today', Icon: TodayIcon, weight: [1.8, 2.4] },
  { to: '/progress', label: 'Progress', Icon: ProgressIcon, weight: [1.8, 2.4] },
  { to: '/more', label: 'More', Icon: DotsIcon, weight: [3.4, 4] },
];

const PROGRESS_TABS: { to: AppPath; label: string }[] = [
  { to: '/progress', label: 'Exercises' },
  { to: '/skills', label: 'Skills' },
  { to: '/muscles', label: 'Muscles' },
  { to: '/weight', label: 'Weight' },
];

/** The tab a screen belongs to. */
const tabOf = (path: AppPath): AppPath => (PROGRESS_TABS.some((tab) => tab.to === path) ? '/progress' : path);

/** The other screens are one step of a task, with a way back instead. */
export const hasTabs = (path: AppPath): boolean => TABS.some((tab) => tab.to === tabOf(path));

/** What to look at under Progress. */
export function ProgressTabs({ current }: { current: AppPath }) {
  return (
    <nav aria-label="Progress" className="choice">
      {PROGRESS_TABS.map(({ to, label }) => (
        <ScreenLink key={to} to={to} aria-current={to === current ? 'page' : undefined}>
          {label}
        </ScreenLink>
      ))}
    </nav>
  );
}

export function Tabs({ current }: { current: AppPath }) {
  return (
    <nav aria-label="Main" className="tabs">
      {TABS.map(({ to, label, Icon, weight }) => (
        <ScreenLink key={to} to={to} className="tab" aria-current={to === tabOf(current) ? 'page' : undefined}>
          <Icon size={22} weight={weight[to === tabOf(current) ? 1 : 0]} />
          {label}
        </ScreenLink>
      ))}
    </nav>
  );
}
