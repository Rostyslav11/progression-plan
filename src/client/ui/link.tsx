import type { AnchorHTMLAttributes, MouseEvent } from 'react';
import type { Route } from '@/shared/paths';
import { navigate } from '../router';

type Props = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href' | 'onClick'> & {
  to: Route;
  /** Takes the place of the current screen, so "back" skips it. */
  replace?: boolean;
};

/** A real link, so long-press and open-in-new-tab still work, that switches screens on a plain tap. */
export function ScreenLink({ to, replace = false, ...rest }: Props) {
  function onClick(event: MouseEvent) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    navigate(to, { replace });
  }
  return <a href={to} onClick={onClick} {...rest} />;
}
