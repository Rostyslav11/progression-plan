// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { statusOf, stubMedia } from '@/test/render';
import { ApiError, type Status } from '../api';
import * as google from '../google';
import * as passkeys from '../passkeys';
import { SignInScreen } from './sign-in';

const onSignedIn = vi.fn();
const onRetry = vi.fn();
beforeEach(() => {
  onSignedIn.mockReset();
  onRetry.mockReset();
  stubMedia();
  window.history.replaceState(null, '', '/');
});
const show = (status: Partial<Status> | null) =>
  render(<SignInScreen status={status && statusOf(status)} onSignedIn={onSignedIn} onRetry={onRetry} />);
const button = (name: string) => screen.queryByRole('button', { name });

describe('sign in', () => {
  it('leaves for Google on a new phone, which holds nobody’s training', async () => {
    const go = vi.spyOn(google, 'goToGoogle').mockResolvedValue();
    show({});
    expect(button('Sign in with Face ID')).toBeNull();
    await userEvent.click(button('Continue with Google')!);
    expect(go).toHaveBeenCalledExactlyOnceWith(null);
    // Somebody who closes Google's page comes back to this one, so it has to go on working.
    expect((button('Continue with Google') as HTMLButtonElement).disabled).toBe(false);
    expect(onSignedIn).not.toHaveBeenCalled();
  });

  it('offers Face ID once somebody has set it up', async () => {
    const signIn = vi.spyOn(passkeys, 'signIn').mockResolvedValue('owner');
    show({ hasPasskey: true });
    await userEvent.click(button('Sign in with Face ID')!);
    expect(signIn).toHaveBeenCalledExactlyOnceWith(null);
    expect(onSignedIn).toHaveBeenCalledOnce();
  });

  it('works with Face ID alone', () => {
    show({ google: false, hasPasskey: true });
    expect(button('Sign in with Face ID')).toBeTruthy();
    expect(button('Continue with Google')).toBeNull();
  });

  it('explains what went wrong and can be tried again', async () => {
    vi.spyOn(passkeys, 'signIn').mockRejectedValueOnce(new ApiError('x', 'Try with your thumb.')).mockRejectedValueOnce(new Error('bug'));
    show({ hasPasskey: true });
    await userEvent.click(button('Sign in with Face ID')!);
    expect(screen.getByRole('alert').textContent).toBe('Try with your thumb.');
    await userEvent.click(button('Sign in with Face ID')!);
    expect(screen.getByRole('alert').textContent).toContain('Something went wrong');
    expect(onSignedIn).not.toHaveBeenCalled();
  });

  it('says what went wrong at Google', () => {
    for (const [code, words] of [['full', 'no room'], ['lost', 'Open the app in Safari'], ['something-new', 'Try again in a minute']]) {
      window.history.replaceState(null, '', `/more?problem=${code}`);
      const { unmount } = show({});
      expect(screen.getByRole('alert').textContent).toContain(words);
      unmount();
    }
  });

  it('lists what the server still needs', async () => {
    show({ missing: ['a Postgres database (DATABASE_URL)'] });
    expect(screen.getByRole('listitem').textContent).toContain('DATABASE_URL');
    await userEvent.click(screen.getByRole('button', { name: 'Check again' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('says it needs a connection', async () => {
    show(null);
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('points to the Home Screen only from a browser tab', () => {
    show({}).unmount();
    stubMedia('(display-mode: standalone)');
    show({});
    expect(screen.queryByText(/On an iPhone/)).toBeNull();
  });
});
