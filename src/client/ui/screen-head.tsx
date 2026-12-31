import type { ReactNode } from 'react';
import type { Route } from '@/shared/paths';
import { goBack } from '../router';
import { BackIcon } from './icons';

type Props = {
  title: string;
  /** Where "back" leads when the app was opened right on this screen. */
  fallback: Route;
  children?: ReactNode;
};

export function ScreenHead({ title, fallback, children }: Props) {
  return (
    <header className="head">
      <button type="button" className="icon-button" aria-label="Back" onClick={() => goBack(fallback)}>
        <BackIcon />
      </button>
      <h1>{title}</h1>
      {children}
    </header>
  );
}
