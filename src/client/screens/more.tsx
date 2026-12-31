import { useState } from 'react';
import { api, ApiError } from '../api';
import { signIn } from '../passkeys';
import { useServices, useSummary, useSyncState } from '../services';
import type { StoreSummary } from '../store';
import type { SyncState } from '../syncer';
import { readTheme, setTheme, THEMES, type Theme } from '../theme';
import { Choice } from '../ui/choice';
import { ChevronIcon, CloudIcon, PhoneIcon } from '../ui/icons';
import { ScreenLink } from '../ui/link';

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
  const [theme, choose] = useState<Theme>(readTheme);
  const [problem, setProblem] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  async function signInAgain() {
    try {
      await signIn();
      setProblem(null);
      await syncer.sync();
    } catch (error) {
      setProblem(error instanceof ApiError ? error.message : 'Something went wrong. Try again.');
    }
  }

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
      window.location.replace('/');
    } catch (error) {
      setProblem(error instanceof ApiError ? error.message : 'Something went wrong. Try again.');
    }
  }

  return (
    <main className="screen">
      <h1>More</h1>
      <section className="list">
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
          {state.problem === 'signed_out' ? (
            <button type="button" className="chip" onClick={() => void signInAgain()}>
              Sign in
            </button>
          ) : (
            <button type="button" className="chip" disabled={state.busy} onClick={() => void syncer.sync()}>
              Sync now
            </button>
          )}
        </div>
        <ScreenLink to="/install" className="row link-row">
          <PhoneIcon />
          <span>
            <b>Add to Home Screen</b>
            <small>How to get the icon on your iPhone</small>
          </span>
          <ChevronIcon size={20} />
        </ScreenLink>
      </section>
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
