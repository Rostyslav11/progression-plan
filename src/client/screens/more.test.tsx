// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderScreen, stubMedia } from '@/test/render';
import { api, ApiError } from '../api';
import * as passkeys from '../passkeys';
import { MoreScreen, syncText } from './more';

const weigh = async (store: Parameters<NonNullable<Parameters<typeof renderScreen>[1]>>[0]) =>
  store.save('bodyweight', '2030-01-01', { day: '2030-01-01', kg: 70 });

beforeEach(() => {
  localStorage.clear();
  stubMedia();
});

describe('syncText', () => {
  const quiet = { busy: false, problem: null };
  const clean = { waiting: 0, refused: 0, lastSynced: null };

  it('says where the entries are, in every state', () => {
    expect(syncText(clean, { busy: true, problem: null })).toBe('Syncing now');
    expect(syncText(clean, quiet)).toBe('Not synced yet');
    expect(syncText({ ...clean, lastSynced: Date.parse('2030-01-01T09:05:00') }, quiet)).toBe('Everything is saved. Last synced 1 Jan, 09:05.');
    expect(syncText({ ...clean, waiting: 2 }, quiet)).toBe('2 entries only on this phone. Syncing in a moment.');
    expect(syncText({ ...clean, waiting: 1 }, { busy: false, problem: 'offline' })).toMatch(/^1 entry only on this phone\. No connection/);
    expect(syncText(clean, { busy: false, problem: 'signed_out' })).toBe('Sign in again to sync.');
    expect(syncText(clean, { busy: false, problem: 'server' })).toContain('server had a problem');
  });
});

describe('More', () => {
  it('syncs on request', async () => {
    const { send } = await renderScreen(<MoreScreen />, weigh);
    await userEvent.click(screen.getByRole('button', { name: 'Sync now' }));
    expect(await screen.findByText(/Everything is saved/)).toBeTruthy();
    expect(send).toHaveBeenCalledOnce();
  });

  it('owns up to an entry the server refused', async () => {
    await renderScreen(<MoreScreen />, async (store) => {
      await weigh(store);
      const [change] = store.waiting();
      await store.applySync([change!], { cursor: 1, changes: [], more: false, rejected: [{ ...change!, reason: 'no' }] });
    });
    expect(screen.getByText(/did not accept 1 entry\. It is still on/)).toBeTruthy();
  });

  it('lets a signed-out phone sign in again without losing anything', async () => {
    const { store, syncer, send } = await renderScreen(<MoreScreen />, weigh);
    send.mockRejectedValueOnce(new ApiError('signed_out', ''));
    await syncer.sync();
    const signIn = vi.spyOn(passkeys, 'signIn').mockRejectedValueOnce(new ApiError('cancelled', 'Face ID was cancelled.'));
    await userEvent.click(await screen.findByRole('button', { name: 'Sign in' }));
    expect(screen.getByRole('alert').textContent).toBe('Face ID was cancelled.');
    signIn.mockResolvedValueOnce();
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText(/Everything is saved/)).toBeTruthy();
    expect(store.list('bodyweight')).toHaveLength(1);
  });

  it('changes the colours and remembers them', async () => {
    await renderScreen(<MoreScreen />);
    expect(screen.getByRole('button', { name: 'Dark' }).getAttribute('aria-pressed')).toBe('true');
    await userEvent.click(screen.getByRole('button', { name: 'Light' }));
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(localStorage.getItem('theme')).toBe('light');
    expect(screen.getByRole('button', { name: 'Light' }).getAttribute('aria-pressed')).toBe('true');
  });
});

describe('signing out', () => {
  const replace = vi.fn();
  beforeEach(() => {
    replace.mockReset();
    vi.stubGlobal('location', { ...window.location, replace });
  });

  it('syncs first, then empties the phone', async () => {
    const logout = vi.spyOn(api, 'logout').mockResolvedValue({ ok: true });
    const { store, send } = await renderScreen(<MoreScreen />, weigh);
    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/'));
    expect(send).toHaveBeenCalledOnce();
    expect(logout).toHaveBeenCalledOnce();
    expect(store.list('bodyweight')).toEqual([]);
  });

  it('asks before it throws away what never reached the server', async () => {
    const logout = vi.spyOn(api, 'logout').mockResolvedValue({ ok: true });
    const { store, send } = await renderScreen(<MoreScreen />, weigh);
    send.mockRejectedValue(new ApiError('server_error', ''));
    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect((await screen.findByRole('alert')).textContent).toContain('1 entry never reached the server');
    expect(logout).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Stay signed in' }));
    expect(store.list('bodyweight')).toHaveLength(1);

    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Sign out and lose it' }));
    await waitFor(() => expect(replace).toHaveBeenCalled());
    expect(store.list('bodyweight')).toEqual([]);
  });

  it('keeps everything when the server cannot be reached', async () => {
    vi.spyOn(api, 'logout').mockRejectedValueOnce(new ApiError('offline', 'No connection.')).mockRejectedValueOnce(new Error('bug'));
    const { store } = await renderScreen(<MoreScreen />, weigh);
    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect((await screen.findByRole('alert')).textContent).toBe('No connection.');
    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Something went wrong'));
    expect(store.list('bodyweight')).toHaveLength(1);
    expect(replace).not.toHaveBeenCalled();
  });
});
