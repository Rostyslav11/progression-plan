'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import type { AppPath } from '@/shared/paths';
import { api, type Status } from './api';
import { navigate, onMoved, usePath } from './router';
import { BandsScreen } from './screens/bands';
import { DataScreen } from './screens/data';
import { DoneScreen } from './screens/done';
import { ExerciseScreen } from './screens/exercise';
import { InstallScreen } from './screens/install';
import { SkillsScreen } from './screens/skills';
import { LightScreen } from './screens/light';
import { LogScreen } from './screens/log';
import { MachinesScreen } from './screens/machines';
import { MoreScreen } from './screens/more';
import { MusclesScreen } from './screens/muscles';
import { PlanScreen } from './screens/plan';
import { ProgressScreen } from './screens/progress';
import { ReportScreen } from './screens/report';
import { SignInScreen } from './screens/sign-in';
import { SwapScreen } from './screens/swap';
import { TodayScreen } from './screens/today';
import { TrendScreen } from './screens/trend';
import { WeightScreen } from './screens/weight';
import { WorkoutsScreen } from './screens/workouts';
import { ServicesContext, useSyncState, type Services } from './services';
import { Store } from './store';
import { Syncer } from './syncer';
import { ScreenLink } from './ui/link';
import { hasTabs, Tabs } from './ui/tabs';
import { startUpdates, useUpdateReady } from './updates';

type Phase =
  | { at: 'loading' }
  | { at: 'no-storage' }
  | { at: 'sign-in'; services: Services; status: Status | null }
  | { at: 'open'; services: Services };

let opening: Promise<Services> | undefined;

/** One store for the life of the page, even when React mounts twice in development. */
function openServices(): Promise<Services> {
  opening ??= (async () => {
    const store = new Store();
    await store.open();
    return { store, syncer: new Syncer(store, api.sync) };
  })();
  return opening;
}

/**
 * A phone that has signed in before opens straight away with what it has, connection or
 * not. Only a new phone has to ask the server first.
 */
export async function findPhase(services: Services): Promise<Phase> {
  if (services.store.opened) return { at: 'open', services };
  const status = await api.status().catch(() => null);
  if (!status?.person) return { at: 'sign-in', services, status };
  await services.store.markOpened(status.person);
  return { at: 'open', services };
}

export function App() {
  const path = usePath();
  const [phase, setPhase] = useState<Phase>({ at: 'loading' });

  const boot = useCallback(() => {
    openServices()
      .then(findPhase)
      .then(setPhase, (error) => {
        console.error('The phone database did not open', error);
        setPhase({ at: 'no-storage' });
      });
  }, []);

  useEffect(boot, [boot]);

  // On an iPhone, Google may finish in a window over the app. Then nothing tells this page.
  const isSigningIn = phase.at === 'sign-in';
  useEffect(() => {
    if (!isSigningIn) return;
    const back = () => {
      if (document.visibilityState === 'visible') void api.status().then((status) => status.person && boot(), () => {});
    };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, [isSigningIn, boot]);

  useEffect(() => {
    if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) return startUpdates(navigator.serviceWorker);
  }, []);

  if (phase.at === 'loading') return <main className="screen" aria-busy="true" />;
  if (path === '/install') return <InstallScreen />;
  if (phase.at === 'no-storage') {
    return (
      <main className="screen tall">
        <h1>This browser cannot keep data</h1>
        <p>The app stores your training on the phone. Private windows block that. Open it in a normal window.</p>
      </main>
    );
  }
  if (phase.at === 'sign-in') {
    const onSignedIn = () => {
      navigate('/', { replace: true });
      boot();
    };
    return <SignInScreen status={phase.status} onSignedIn={onSignedIn} onRetry={boot} />;
  }
  return (
    <ServicesContext value={phase.services}>
      <Opened services={phase.services} />
    </ServicesContext>
  );
}

const SCREENS: Record<Exclude<AppPath, '/install'>, () => ReactNode> = {
  '/': TodayScreen,
  '/log': LogScreen,
  '/exercise': ExerciseScreen,
  '/swap': SwapScreen,
  '/machines': MachinesScreen,
  '/bands': BandsScreen,
  '/done': DoneScreen,
  '/workouts': WorkoutsScreen,
  '/plan': PlanScreen,
  '/light': LightScreen,
  '/progress': ProgressScreen,
  '/trend': TrendScreen,
  '/skills': SkillsScreen,
  '/muscles': MusclesScreen,
  '/weight': WeightScreen,
  '/more': MoreScreen,
  '/data': DataScreen,
  '/report': ReportScreen,
};

/**
 * After a new screen opened, screen readers start at its title. The link that was tapped is gone by
 * then, and they would stay where it was. A control that is still there keeps its place.
 */
function readFromTop() {
  if (document.activeElement !== document.body) return;
  const title = document.querySelector<HTMLElement>('main h1');
  title?.setAttribute('tabindex', '-1');
  title?.focus({ preventScroll: true });
}

function Opened({ services }: { services: Services }) {
  const path = usePath();
  const Screen = SCREENS[path === '/install' ? '/' : path];
  const updateReady = useUpdateReady();
  const { problem } = useSyncState();

  useEffect(() => services.syncer.start(), [services]);
  useEffect(() => {
    // Asks the browser not to clear the phone's copy when space runs low.
    void navigator.storage?.persist?.();
  }, []);

  useEffect(() => onMoved(() => requestAnimationFrame(readFromTop)), []);

  return (
    <>
      {updateReady && (
        <button type="button" className="banner" onClick={() => window.location.reload()}>
          <b>New version ready</b> Tap to open it
        </button>
      )}
      {problem === 'signed_out' && path !== '/more' && (
        <ScreenLink to="/more" className="banner">
          <b>You are signed out</b> You can keep logging. Sign in to sync
        </ScreenLink>
      )}
      <Screen />
      {hasTabs(path) && <Tabs current={path} />}
    </>
  );
}
