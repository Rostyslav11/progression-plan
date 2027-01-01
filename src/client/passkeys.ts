import {
  startAuthentication,
  startRegistration,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
} from '@simplewebauthn/browser';
import { api, ApiError } from './api';

/** Lets the person who is signed in come back with Face ID. */
export async function addPasskey(): Promise<void> {
  const optionsJSON = await api.post<PublicKeyCredentialCreationOptionsJSON>('/api/auth/register/options', {});
  const response = await startRegistration({ optionsJSON }).catch(explain);
  await api.post('/api/auth/register/verify', response);
}

/** `person` is whose training this phone holds, if any: nobody else may sign in then. Returns who did. */
export async function signIn(person: string | null): Promise<string> {
  const optionsJSON = await api.post<PublicKeyCredentialRequestOptionsJSON>('/api/auth/login/options', { person });
  const response = await startAuthentication({ optionsJSON }).catch(explain);
  return (await api.post<{ person: string }>('/api/auth/login/verify', response)).person;
}

/** Browsers say "NotAllowedError" for almost everything, so say what the person can do. */
function explain(error: unknown): never {
  const name = error instanceof Error ? error.name : '';
  if (name === 'InvalidStateError') {
    throw new ApiError('has_passkey', 'This device already has a passkey. Sign in with it instead.');
  }
  if (name === 'NotAllowedError' || name === 'AbortError') {
    throw new ApiError('cancelled', 'Face ID was cancelled or ran out of time. Try again.');
  }
  throw new ApiError('passkey_failed', 'This browser could not use a passkey. Open the app in Safari or Chrome.');
}
