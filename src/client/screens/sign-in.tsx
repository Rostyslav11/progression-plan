import { useState } from 'react';
import { APP_NAME } from '@/shared/app';
import { ApiError, type Status } from '../api';
import { useInstalled } from '../install';
import { addPasskey, signIn } from '../passkeys';
import { ScreenLink } from '../ui/link';

type Props = {
  /** Null when the server could not be asked. */
  status: Status | null;
  onSignedIn: () => void;
  onRetry: () => void;
};

export function SignInScreen({ status, onSignedIn, onRetry }: Props) {
  const installed = useInstalled();
  const [adding, setAdding] = useState(status !== null && !status.hasPasskey);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setProblem(null);
    try {
      await work();
      onSignedIn();
    } catch (error) {
      setProblem(error instanceof ApiError ? error.message : 'Something went wrong. Try again.');
      setBusy(false);
    }
  }

  let content;
  if (status === null) {
    content = (
      <>
        <p>The app could not reach its server. You need a connection the first time you sign in.</p>
        <button type="button" className="button" onClick={onRetry}>
          Try again
        </button>
      </>
    );
  } else if (status.missing.length > 0) {
    content = (
      <>
        <p>The app is running, but the server still needs:</p>
        <ul className="missing">
          {status.missing.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <p>Add this in the project settings on Vercel, then deploy again.</p>
        <button type="button" className="button" onClick={onRetry}>
          Check again
        </button>
      </>
    );
  } else if (adding) {
    content = (
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void run(() => addPasskey(code));
        }}
      >
        <p>{status.hasPasskey ? 'Add this device with your setup code.' : 'First time here. Enter your setup code, then confirm with Face ID.'}</p>
        <label className="field">
          <b>Setup code</b>
          <input
            type="password"
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            enterKeyHint="go"
            required
            value={code}
            onChange={(event) => setCode(event.target.value)}
          />
          <small>The one you saved as SETUP_CODE on Vercel</small>
        </label>
        <button type="submit" className="button" disabled={busy}>
          Set up Face ID
        </button>
        {status.hasPasskey && (
          <button type="button" className="text-button" onClick={() => setAdding(false)}>
            Back to sign in
          </button>
        )}
      </form>
    );
  } else {
    content = (
      <>
        <button type="button" className="button" disabled={busy} onClick={() => void run(signIn)}>
          Sign in with Face ID
        </button>
        <button type="button" className="text-button" onClick={() => setAdding(true)}>
          Use the setup code on a new device
        </button>
      </>
    );
  }

  return (
    <main className="screen tall sign-in">
      <div className="home-icon">
        {/* eslint-disable-next-line @next/next/no-img-element -- a small fixed icon, needed offline */}
        <img src="/icons/icon-192.png" alt="" width={84} height={84} />
      </div>
      <h1>{APP_NAME}</h1>
      {content}
      {problem && (
        <p className="warn" role="alert">
          {problem}
        </p>
      )}
      {!installed && (
        <ScreenLink to="/install" className="text-button push-down">
          On an iPhone? Put it on your Home Screen first
        </ScreenLink>
      )}
    </main>
  );
}
