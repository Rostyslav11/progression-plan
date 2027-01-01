import type { ReactNode } from 'react';
import type { Route } from '@/shared/paths';
import { goBack } from '../router';
import { BackIcon } from './icons';

type Props = {
  title: string;
  /** A few words under the title. */
  detail?: string | undefined;
  /** Where "back" leads when the app was opened right on this screen. */
  fallback: Route;
  /** Stands before the title. */
  figure?: ReactNode;
  children?: ReactNode;
};

export function ScreenHead({ title, detail, fallback, figure, children }: Props) {
  return (
    <header className="head">
      <button type="button" className="icon-button" aria-label="Back" onClick={() => goBack(fallback)}>
        <BackIcon />
      </button>
      {figure}
      <div>
        <h1>{title}</h1>
        {detail && <small>{detail}</small>}
      </div>
      {children}
    </header>
  );
}
