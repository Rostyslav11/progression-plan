import { useCallback, useEffect, useState } from 'react';
import { api, ApiError, type Status } from '../api';
import { addPasskey } from '../passkeys';
import { navigate } from '../router';
import { useServices, useSummary, useSyncState } from '../services';
import { PersonIcon } from './icons';
import { SignInWays } from './sign-in-ways';

/** Whose training this is, and the ways to sign in again. */
export function Account() {
  const { store, syncer } = useServices();
  const isSignedOut = useSyncState().problem === 'signed_out';
  const [status, setStatus] = useState<Status | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  // The address comes from the store, which tells this screen when it changes.
  useSummary();

  const ask = useCallback(
    () =>
      api.status().then(
        async (next) => {
          setStatus(next);
          if (next.person?.id === store.person && next.person.email !== store.email) await store.markOpened(next.person);
        },
        // Without a connection this only says what the phone knows.
        () => setStatus(null),
      ),
    [store],
  );
  useEffect(() => void ask(), [ask, isSignedOut]);

  async function setUpFaceId() {
    setProblem(null);
    try {
      await addPasskey();
      await ask();
    } catch (error) {
      setProblem(error instanceof ApiError ? error.message : 'Something went wrong. Try again.');
    }
  }

  async function onSignedIn() {
    navigate('/more', { replace: true });
    await syncer.sync();
  }

  const canAdd = !isSignedOut && status?.person?.id === store.person && !status.person.passkey;
  return (
    <>
      <div className="row">
        <PersonIcon />
        <span>
          <b>{isSignedOut ? 'You are signed out' : 'Signed in'}</b>
          <small>{store.email ?? 'With Face ID'}</small>
          {problem && (
            <small className="warn" role="alert">
              {problem}
            </small>
          )}
        </span>
        {canAdd && (
          <button type="button" className="chip" onClick={() => void setUpFaceId()}>
            Set up Face ID
          </button>
        )}
      </div>
      {isSignedOut && status && <SignInWays status={status} person={store.person} onSignedIn={() => void onSignedIn()} />}
    </>
  );
}
