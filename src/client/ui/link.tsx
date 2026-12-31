import type { AnchorHTMLAttributes, MouseEvent } from 'react';
import type { AppPath } from '@/shared/paths';
import { navigate } from '../router';

type Props = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href' | 'onClick'> & { to: AppPath };

/** A real link, so long-press and open-in-new-tab still work, that switches screens on a plain tap. */
export function ScreenLink({ to, ...rest }: Props) {
  function onClick(event: MouseEvent) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    navigate(to);
  }
  return <a href={to} onClick={onClick} {...rest} />;
}
