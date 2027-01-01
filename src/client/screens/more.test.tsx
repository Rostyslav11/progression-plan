// @vitest-environment jsdom
import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderScreen, statusOf, stubMedia } from '@/test/render';
import { api, ApiError } from '../api';
import * as google from '../google';
import * as passkeys from '../passkeys';
import { readLink } from '../report-link';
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

  it('changes the colours and remembers them', async () => {
    await renderScreen(<MoreScreen />);
    expect(screen.getByRole('button', { name: 'Dark' }).getAttribute('aria-pressed')).toBe('true');
    await userEvent.click(screen.getByRole('button', { name: 'Light' }));
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(localStorage.getItem('theme')).toBe('light');
    expect(screen.getByRole('button', { name: 'Light' }).getAttribute('aria-pressed')).toBe('true');
  });
});

describe('finding things', () => {
  it('puts what belongs together under one title', async () => {
    await renderScreen(<MoreScreen />);
    const under = (title: string) =>
      within(screen.getByRole('heading', { name: title }).closest('section')!)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href'));
    expect(under('Training')).toEqual(['/plan', '/workouts', '/light']);
    expect(under('Your gym')).toEqual(['/machines', '/bands']);
    expect(under('Share and keep')).toEqual(['/report', '/data']);
    expect(screen.getByRole('link', { name: /Add to Home Screen/ })).toBeTruthy();
  });

  it('does not explain the Home Screen to somebody who opened the app from there', async () => {
    stubMedia('(display-mode: standalone)');
    await renderScreen(<MoreScreen />);
    expect(screen.queryByRole('link', { name: /Add to Home Screen/ })).toBeNull();
  });
});

describe('whose training it is', () => {
  const OWNER = { id: 'owner', email: 'owner@example.com', passkey: false };
  const answer = (more: Parameters<typeof statusOf>[0]) => vi.spyOn(api, 'status').mockResolvedValue(statusOf(more));
  const signedOut = async () => {
    const shown = await renderScreen(<MoreScreen />, weigh);
    shown.send.mockRejectedValueOnce(new ApiError('signed_out', ''));
    await act(() => shown.syncer.sync());
    return shown;
  };

  it('names the address, and remembers it for when there is no connection', async () => {
    const status = answer({ signedIn: true, person: OWNER });
    const { store } = await renderScreen(<MoreScreen />);
    expect(await screen.findByText('owner@example.com')).toBeTruthy();
    expect(store.email).toBe('owner@example.com');
    status.mockRejectedValue(new ApiError('offline', ''));
    cleanup();
    await renderScreen(<MoreScreen />, (next) => next.markOpened({ id: 'sam', email: 'sam@example.com' }));
    expect(screen.getByText('sam@example.com')).toBeTruthy();
  });

  it('sets up Face ID, once', async () => {
    const status = answer({ signedIn: true, person: OWNER });
    const add = vi.spyOn(passkeys, 'addPasskey').mockRejectedValueOnce(new ApiError('cancelled', 'Face ID was cancelled.')).mockRejectedValueOnce(new Error('bug'));
    await renderScreen(<MoreScreen />);
    const tap = async () => userEvent.click(await screen.findByRole('button', { name: 'Set up Face ID' }));
    await tap();
    expect(screen.getByRole('alert').textContent).toBe('Face ID was cancelled.');
    await tap();
    expect(screen.getByRole('alert').textContent).toContain('Something went wrong');
    add.mockResolvedValueOnce();
    status.mockResolvedValue(statusOf({ signedIn: true, hasPasskey: true, person: { ...OWNER, passkey: true } }));
    await tap();
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Set up Face ID' })).toBeNull());
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('lets only the same person sign in again, without losing anything', async () => {
    answer({ hasPasskey: true });
    const { store } = await signedOut();
    const signIn = vi.spyOn(passkeys, 'signIn').mockRejectedValueOnce(new ApiError('other_person', 'Sign out first.'));
    const button = await screen.findByRole('button', { name: 'Sign in with Face ID' });
    await userEvent.click(button);
    expect(signIn).toHaveBeenCalledWith('owner');
    expect(screen.getByRole('alert').textContent).toBe('Sign out first.');
    signIn.mockResolvedValueOnce('owner');
    await userEvent.click(button);
    expect(await screen.findByText(/Everything is saved/)).toBeTruthy();
    expect(store.list('bodyweight')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Sign in with Face ID' })).toBeNull();
  });

  it('can do that with Google too', async () => {
    answer({});
    const go = vi.spyOn(google, 'goToGoogle').mockResolvedValue();
    await signedOut();
    await userEvent.click(await screen.findByRole('button', { name: 'Continue with Google' }));
    expect(go).toHaveBeenCalledExactlyOnceWith('owner');
  });

  it('offers nothing to a phone that holds the training of somebody else than who is signed in', async () => {
    answer({ signedIn: true, person: { ...OWNER, id: 'sam' } });
    const { store } = await renderScreen(<MoreScreen />);
    await waitFor(() => expect(api.status).toHaveBeenCalled());
    expect(screen.queryByRole('button', { name: 'Set up Face ID' })).toBeNull();
    expect(store.email).toBeNull();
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
    localStorage.setItem('report-link', JSON.stringify({ url: 'https://app.example.com/r/x', period: 'All', until: Date.now() + 60_000, opensLeft: 1 }));
    const { store, send } = await renderScreen(<MoreScreen />, weigh);
    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/'));
    expect(readLink()).toBeNull();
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
