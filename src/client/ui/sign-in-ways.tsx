import { useState } from 'react';
import { ApiError, type Status } from '../api';
import { goToGoogle, problemText } from '../google';
import { signIn } from '../passkeys';
import { useQuery } from '../router';
import { GoogleIcon } from './icons';

type Props = {
  status: Status;
  /** Whose training this phone holds, or null on a new one. */
  person: string | null;
  onSignedIn: () => void;
};

/** The buttons to sign in with, and what went wrong the last time. */
export function SignInWays({ status, person, onSignedIn }: Props) {
  const code = useQuery('problem');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const shown = problem ?? (code && problemText(code));

  async function run(work: () => Promise<unknown>, done: () => void) {
    setBusy(true);
    setProblem(null);
    try {
      await work();
      done();
    } catch (error) {
      setProblem(error instanceof ApiError ? error.message : 'Something went wrong. Try again.');
    }
    // Also after leaving for Google: somebody who closes that page comes back to this one.
    setBusy(false);
  }

  return (
    <div className="sign-in-ways">
      {status.google && (
        <button type="button" className="button google" disabled={busy} onClick={() => void run(() => goToGoogle(person), () => {})}>
          <GoogleIcon />
          Continue with Google
        </button>
      )}
      {status.hasPasskey && (
        <button type="button" className={status.google ? 'button quiet' : 'button'} disabled={busy} onClick={() => void run(() => signIn(person), onSignedIn)}>
          Sign in with Face ID
        </button>
      )}
      {shown && (
        <p className="warn" role="alert">
          {shown}
        </p>
      )}
    </div>
  );
}
