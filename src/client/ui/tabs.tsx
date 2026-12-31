import type { AppPath } from '@/shared/paths';
import { DotsIcon, ProgressIcon, TodayIcon } from './icons';
import { ScreenLink } from './link';

const TABS: { to: AppPath; label: string; Icon: typeof TodayIcon; weight: [number, number] }[] = [
  { to: '/', label: 'Today', Icon: TodayIcon, weight: [1.8, 2.4] },
  { to: '/progress', label: 'Progress', Icon: ProgressIcon, weight: [1.8, 2.4] },
  { to: '/more', label: 'More', Icon: DotsIcon, weight: [3.4, 4] },
];

/** The other screens are one step of a task, with a way back instead. */
export const hasTabs = (path: AppPath): boolean => TABS.some((tab) => tab.to === path);

export function Tabs({ current }: { current: AppPath }) {
  return (
    <nav aria-label="Main" className="tabs">
      {TABS.map(({ to, label, Icon, weight }) => (
        <ScreenLink key={to} to={to} className="tab" aria-current={to === current ? 'page' : undefined}>
          <Icon weight={weight[to === current ? 1 : 0]} />
          {label}
        </ScreenLink>
      ))}
    </nav>
  );
}
