import type { SyncRequest, SyncResponse } from '@/shared/records';
import type { LinkState } from '@/shared/report-link';

export class ApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

async function call<T>(path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store',
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new ApiError('offline', 'No connection. Check your signal and try again.');
  }
  const value = await response.json().catch(() => null);
  if (!response.ok || value === null) {
    throw new ApiError(value?.error ?? 'server_error', value?.message ?? 'The server did not answer properly. Try again.');
  }
  return value as T;
}

/** Who is signed in. The address is empty until they have come in with Google. */
export type Person = { id: string; email: string | null };

export type Status = {
  /** What the server still needs before anybody can sign in. */
  missing: string[];
  google: boolean;
  /** Whether anybody has a passkey here. */
  hasPasskey: boolean;
  signedIn: boolean;
  /** `passkey`: whether this person has one. */
  person: (Person & { passkey: boolean }) | null;
};

export const api = {
  status: () => call<Status>('/api/auth/status'),
  sync: (request: SyncRequest) => call<SyncResponse>('/api/sync', request),
  logout: () => call<{ ok: true }>('/api/auth/logout', {}),
  reportState: () => call<{ link: LinkState | null }>('/api/report'),
  post: call,
};
