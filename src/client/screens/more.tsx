import { useState } from 'react';
import { api, ApiError } from '../api';
import { useInstalled } from '../install';
import { forgetLink } from '../report-link';
import { useServices, useSummary, useSyncState } from '../services';
import type { StoreSummary } from '../store';
import type { SyncState } from '../syncer';
import { readTheme, setTheme, THEMES, type Theme } from '../theme';
import { Account } from '../ui/account';
import { Choice } from '../ui/choice';
import type { AppPath } from '@/shared/paths';
import { BandIcon, ChevronIcon, CloudIcon, DumbbellIcon, FileIcon, ListIcon, MoonIcon, PhoneIcon, SparkIcon, TodayIcon } from '../ui/icons';
import { ScreenLink } from '../ui/link';

type MoreLink = { to: AppPath; title: string; detail: string; Icon: typeof ListIcon };

const GROUPS: { title: string; links: MoreLink[] }[] = [
  {
    title: 'Training',
    links: [
      { to: '/plan', title: 'Your plan', detail: 'Days, exercises, sets and reps', Icon: TodayIcon },
      { to: '/workouts', title: 'Past workouts', detail: 'Look back and correct', Icon: ListIcon },
      { to: '/light', title: 'Light weeks', detail: 'Half the sets for a while', Icon: MoonIcon },
    ],
  },
  {
    title: 'Your gym',
    links: [
      { to: '/machines', title: 'Your machines', detail: 'What your gym has, with your settings', Icon: DumbbellIcon },
      { to: '/bands', title: 'Your bands', detail: 'From light to strong', Icon: BandIcon },
    ],
  },
  {
    title: 'Share and keep',
    links: [
      { to: '/report', title: 'Report for Claude', detail: 'A link with your training, to ask for advice', Icon: SparkIcon },
      { to: '/data', title: 'Your data', detail: 'Load a file or save a copy', Icon: FileIcon },
    ],
  },
];

const timeFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const entriesText = (count: number) => (count === 1 ? '1 entry' : `${count} entries`);

/** One sentence on whether everything is safely on the server. */
export function syncText({ waiting, lastSynced }: StoreSummary, { busy, problem }: SyncState): string {
  if (busy) return 'Syncing now';
  const unsent = waiting ? `${entriesText(waiting)} only on this phone. ` : '';
  if (problem === 'offline') return `${unsent}No connection. It syncs by itself later.`;
  if (problem === 'signed_out') return `${unsent}Sign in again to sync.`;
  if (problem === 'server') return `${unsent}The server had a problem. It tries again by itself.`;
  if (waiting) return `${unsent}Syncing in a moment.`;
  return lastSynced ? `Everything is saved. Last synced ${timeFormat.format(lastSynced)}.` : 'Not synced yet';
}

export function MoreScreen() {
  const { store, syncer } = useServices();
  const summary = useSummary();
  const state = useSyncState();
  const installed = useInstalled();
  const [theme, choose] = useState<Theme>(readTheme);
  const [problem, setProblem] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  async function signOut(anyway: boolean) {
    setProblem(null);
    if (!anyway) await syncer.sync();
    const { waiting, refused } = store.summary();
    if (!anyway && waiting + refused > 0) {
      setConfirming(true);
      return;
    }
    try {
      await api.logout();
      await store.clear();
      forgetLink();
      window.location.replace('/');
    } catch (error) {
      setProblem(error instanceof ApiError ? error.message : 'Something went wrong. Try again.');
    }
  }

  return (
    <main className="screen">
      <h1>More</h1>
      <section aria-label="Account">
        <div className="group">
          <Account />
          <div className="row">
            <CloudIcon />
            <span role="status">
              <b>Sync</b>
              <small>{syncText(summary, state)}</small>
              {summary.refused > 0 && (
                <small className="warn">
                  The server did not accept {entriesText(summary.refused)}. {summary.refused === 1 ? 'It is' : 'They are'} still on
                  this phone.
                </small>
              )}
            </span>
            {state.problem !== 'signed_out' && (
              <button type="button" className="chip" disabled={state.busy} onClick={() => void syncer.sync()}>
                Sync now
              </button>
            )}
          </div>
        </div>
      </section>
      {GROUPS.map(({ title, links }) => (
        <section key={title}>
          <h2>{title}</h2>
          <div className="group">
            {links.map((link) => (
              <LinkRow key={link.to} {...link} />
            ))}
          </div>
        </section>
      ))}
      {!installed && (
        <div className="group">
          <LinkRow to="/install" title="Add to Home Screen" detail="How to get the icon on your iPhone" Icon={PhoneIcon} />
        </div>
      )}
      <section>
        <h2>Colours</h2>
        <Choice
          label="Colours"
          options={THEMES}
          value={theme}
          onChange={(next) => {
            setTheme(next);
            choose(next);
          }}
        />
      </section>
      <section className="sign-out">
        {confirming ? (
          <>
            <p className="warn" role="alert">
              {entriesText(summary.waiting + summary.refused)} never reached the server. Signing out removes{' '}
              {summary.waiting + summary.refused === 1 ? 'it' : 'them'} for good.
            </p>
            <button type="button" className="button quiet" onClick={() => setConfirming(false)}>
              Stay signed in
            </button>
            <button type="button" className="text-button" onClick={() => void signOut(true)}>
              Sign out and lose {summary.waiting + summary.refused === 1 ? 'it' : 'them'}
            </button>
          </>
        ) : (
          <button type="button" className="text-button" onClick={() => void signOut(false)}>
            Sign out
          </button>
        )}
        {problem && (
          <p className="warn" role="alert">
            {problem}
          </p>
        )}
      </section>
    </main>
  );
}

function LinkRow({ to, title, detail, Icon }: MoreLink) {
  return (
    <ScreenLink to={to} className="row link-row">
      <Icon />
      <span>
        <b>{title}</b>
        <small>{detail}</small>
      </span>
      <ChevronIcon size={20} />
    </ScreenLink>
  );
}
