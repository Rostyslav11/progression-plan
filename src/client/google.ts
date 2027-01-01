import { api } from './api';

/** Leaves for Google's page. It sends the browser back to '/', or to '/more?problem=…'. */
export async function goToGoogle(person: string | null): Promise<void> {
  const { url } = await api.post<{ url: string }>('/api/auth/google/start', { person });
  window.location.assign(url);
}

const PROBLEMS: Record<string, string> = {
  cancelled: 'You were not signed in. Try again.',
  expired: 'That took too long. Try again.',
  lost: 'Google opened in another window, so the app could not sign you in. Open the app in Safari, sign in there, then add it to your Home Screen again.',
  other_person: 'This phone holds the training of somebody else. Sign out first, then sign in as you.',
  full: 'There is no room for another profile. Whoever runs this app can allow more.',
};

/** What went wrong at Google, in words. The code comes back in the address. */
export const problemText = (code: string): string =>
  Object.hasOwn(PROBLEMS, code) ? PROBLEMS[code]! : 'Google could not sign you in. Try again in a minute.';
