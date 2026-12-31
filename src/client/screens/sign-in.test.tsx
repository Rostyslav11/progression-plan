// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { stubMedia } from '@/test/render';
import { ApiError, type Status } from '../api';
import * as passkeys from '../passkeys';
import { SignInScreen } from './sign-in';

const onSignedIn = vi.fn();
const onRetry = vi.fn();
beforeEach(() => {
  onSignedIn.mockReset();
  onRetry.mockReset();
  stubMedia();
});
const show = (status: Partial<Status> | null) =>
  render(
    <SignInScreen
      status={status && { missing: [], hasPasskey: true, signedIn: false, ...status }}
      onSignedIn={onSignedIn}
      onRetry={onRetry}
    />,
  );

describe('sign in', () => {
  it('takes one tap once a passkey exists', async () => {
    vi.spyOn(passkeys, 'signIn').mockResolvedValue();
    show({});
    await userEvent.click(screen.getByRole('button', { name: 'Sign in with Face ID' }));
    expect(onSignedIn).toHaveBeenCalledOnce();
  });

  it('asks for the setup code the first time', async () => {
    const add = vi.spyOn(passkeys, 'addPasskey').mockResolvedValue();
    show({ hasPasskey: false });
    await userEvent.type(screen.getByLabelText(/Setup code/), 'the-code{Enter}');
    expect(add).toHaveBeenCalledExactlyOnceWith('the-code');
    expect(onSignedIn).toHaveBeenCalledOnce();
  });

  it('lets a new device in with the setup code, and back', async () => {
    show({});
    await userEvent.click(screen.getByRole('button', { name: /new device/ }));
    expect(screen.getByLabelText(/Setup code/)).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Back to sign in' }));
    expect(screen.getByRole('button', { name: 'Sign in with Face ID' })).toBeTruthy();
  });

  it('explains what went wrong and can be tried again', async () => {
    vi.spyOn(passkeys, 'signIn').mockRejectedValueOnce(new ApiError('x', 'Try with your thumb.')).mockRejectedValueOnce(new Error('bug'));
    show({});
    const button = screen.getByRole('button', { name: 'Sign in with Face ID' });
    await userEvent.click(button);
    expect(screen.getByRole('alert').textContent).toBe('Try with your thumb.');
    await userEvent.click(button);
    expect(screen.getByRole('alert').textContent).toContain('Something went wrong');
    expect(onSignedIn).not.toHaveBeenCalled();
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
