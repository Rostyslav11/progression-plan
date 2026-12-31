import {
  startAuthentication,
  startRegistration,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
} from '@simplewebauthn/browser';
import { api, ApiError } from './api';

/** Adds this device. The setup code proves it is the owner asking. */
export async function addPasskey(setupCode: string | null): Promise<void> {
  const optionsJSON = await api.post<PublicKeyCredentialCreationOptionsJSON>('/api/auth/register/options', { setupCode });
  const response = await startRegistration({ optionsJSON }).catch(explain);
  await api.post('/api/auth/register/verify', response);
}

export async function signIn(): Promise<void> {
  const optionsJSON = await api.post<PublicKeyCredentialRequestOptionsJSON>('/api/auth/login/options', {});
  const response = await startAuthentication({ optionsJSON }).catch(explain);
  await api.post('/api/auth/login/verify', response);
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
