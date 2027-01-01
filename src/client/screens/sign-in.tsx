import { APP_DESCRIPTION, APP_NAME } from '@/shared/app';
import type { Status } from '../api';
import { useInstalled } from '../install';
import { ScreenLink } from '../ui/link';
import { SignInWays } from '../ui/sign-in-ways';

type Props = {
  /** Null when the server could not be asked. */
  status: Status | null;
  onSignedIn: () => void;
  onRetry: () => void;
};

export function SignInScreen({ status, onSignedIn, onRetry }: Props) {
  const installed = useInstalled();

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
  } else {
    content = (
      <>
        <SignInWays status={status} person={null} onSignedIn={onSignedIn} />
        {status.google && <p className="soft">New here? You get a profile of your own.</p>}
      </>
    );
  }

  return (
    <main className="screen tall sign-in">
      <div className="home-icon">
        {/* eslint-disable-next-line @next/next/no-img-element -- a small fixed icon, needed offline */}
        <img src="/icons/icon-192.png" alt="" width={84} height={84} />
      </div>
      <div>
        <h1>{APP_NAME}</h1>
        <p className="soft">{APP_DESCRIPTION}</p>
      </div>
      {content}
      {!installed && (
        <ScreenLink to="/install" className="text-button push-down">
          On an iPhone? Put it on your Home Screen first
        </ScreenLink>
      )}
    </main>
  );
}
