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
  /** One round button across from the way back. */
  children?: ReactNode;
};

export function ScreenHead({ title, detail, fallback, children }: Props) {
  return (
    <header className="head">
      <button type="button" className="icon-button" aria-label="Back" onClick={() => goBack(fallback)}>
        <BackIcon />
      </button>
      <div>
        <h1>{title}</h1>
        {detail && <small>{detail}</small>}
      </div>
      {children}
    </header>
  );
}
