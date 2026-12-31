import type { ReactNode } from 'react';
import { APP_NAME } from '@/shared/app';
import { AddBoxIcon, CheckIcon, DotsIcon, ShareIcon } from '../ui/icons';
import { ScreenLink } from '../ui/link';

const STEPS: { icon: ReactNode; title: string; detail: string }[] = [
  { icon: <DotsIcon size={26} weight={4} />, title: 'Tap the three dots', detail: 'Next to the address bar in Safari' },
  { icon: <ShareIcon size={26} />, title: 'Tap Share', detail: 'If you see the Share button already, start here' },
  { icon: <AddBoxIcon size={26} />, title: 'Tap Add to Home Screen', detail: 'Scroll down the list to find it' },
  { icon: <CheckIcon size={26} weight={2.6} />, title: 'Tap Add', detail: 'Leave Open as Web App switched on' },
];

export function InstallScreen() {
  return (
    <main className="screen tall">
      <header className="install-head">
        <div className="home-icon">
          {/* eslint-disable-next-line @next/next/no-img-element -- a small fixed icon, needed offline */}
          <img src="/icons/icon-192.png" alt="" width={84} height={84} />
          <span>{APP_NAME}</span>
        </div>
        <h1>Put it on your Home Screen</h1>
      </header>
      <p>
        It opens full screen and keeps working without signal. iPhone has no install button for web apps, so it takes four
        taps in Safari.
      </p>
      <ol className="steps">
        {STEPS.map((step, index) => (
          <li key={step.title}>
            <span className="step-icon">{step.icon}</span>
            <span>
              <b>
                {index + 1}. {step.title}
              </b>
              <small>{step.detail}</small>
            </span>
          </li>
        ))}
      </ol>
      <p>Then open it from the new icon and sign in there once. Your iPhone keeps the app apart from Safari.</p>
      <ScreenLink to="/" className="button push-down">
        Got it
      </ScreenLink>
    </main>
  );
}
