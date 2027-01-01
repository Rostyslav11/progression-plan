// @vitest-environment jsdom
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { formatLong, localDay } from '@/shared/dates';
import { statusOf, stubMedia } from '@/test/render';
import { ApiError, api } from './api';
import { Store } from './store';

vi.mock('@simplewebauthn/browser', () => ({ startAuthentication: vi.fn(async () => 'signature'), startRegistration: vi.fn() }));

/** Each test opens the app as a fresh page would, with none of the last one's memory. */
async function openApp(path = '/') {
  window.history.replaceState(null, '', path);
  vi.resetModules();
  vi.doMock('./api', () => ({ api, ApiError }));
  const { App } = await import('./app');
  return render(<App />);
}

async function signedInBefore() {
  const store = new Store();
  await store.open();
  await store.markOpened({ id: 'owner', email: null });
  store.close();
}

const today = localDay();
const SAM = statusOf({ signedIn: true, person: { id: 'sam', email: 'sam@example.com', passkey: false } });

beforeEach(async () => {
  stubMedia();
  vi.stubGlobal('scrollTo', vi.fn());
  const store = new Store();
  await store.open();
  await store.clear();
  store.close();
  vi.spyOn(api, 'status').mockResolvedValue(statusOf({ hasPasskey: true }));
  vi.spyOn(api, 'sync').mockResolvedValue({ cursor: 1, changes: [], more: false, rejected: [] });
});

describe('opening the app', () => {
  it('asks a new phone to sign in', async () => {
    await openApp();
    expect(await screen.findByRole('button', { name: 'Sign in with Face ID' })).toBeTruthy();
    expect(screen.queryByRole('navigation')).toBeNull();
    expect(api.sync).not.toHaveBeenCalled();
  });

  it('goes straight in when this browser is still signed in', async () => {
    vi.spyOn(api, 'status').mockResolvedValue(SAM);
    await openApp();
    expect(await screen.findByRole('navigation', { name: 'Main' })).toBeTruthy();
    await waitFor(() => expect(api.sync).toHaveBeenCalledWith(expect.objectContaining({ person: 'sam' })));
  });

  it('goes in when Google finished in a window over the app', async () => {
    const status = vi.spyOn(api, 'status').mockResolvedValue(statusOf());
    await openApp('/more?problem=cancelled');
    expect((await screen.findByRole('alert')).textContent).toContain('You were not signed in');
    // On a busy machine the message shows a moment before the app listens, so come back until it does.
    await waitFor(() => {
      document.dispatchEvent(new Event('visibilitychange'));
      expect(status.mock.calls.length).toBeGreaterThan(1);
    });
    expect(screen.getByRole('button', { name: 'Continue with Google' })).toBeTruthy();
    status.mockResolvedValue(SAM);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(await screen.findByRole('navigation', { name: 'Main' })).toBeTruthy();
  });

  it('starts on today after signing in with Face ID', async () => {
    await openApp('/more?problem=expired');
    const button = await screen.findByRole('button', { name: 'Sign in with Face ID' });
    vi.spyOn(api, 'status').mockResolvedValue(SAM);
    vi.spyOn(api, 'post').mockResolvedValue({ person: 'sam' });
    await userEvent.click(button);
    expect(await screen.findByRole('heading', { name: formatLong(today).split(' ')[0] })).toBeTruthy();
    expect(window.location.pathname + window.location.search).toBe('/');
  });

  it('opens without a connection on a phone that signed in before', async () => {
    await signedInBefore();
    vi.spyOn(api, 'status').mockRejectedValue(new ApiError('offline', ''));
    vi.spyOn(api, 'sync').mockRejectedValue(new ApiError('offline', ''));
    await openApp();
    expect(await screen.findByRole('heading', { name: formatLong(today).split(' ')[0] })).toBeTruthy();
    expect(api.status).not.toHaveBeenCalled();
  });

  it('shows the install steps even before signing in', async () => {
    await openApp('/install');
    expect(await screen.findByText('3. Tap Add to Home Screen')).toBeTruthy();
    await userEvent.click(screen.getByRole('link', { name: 'Got it' }));
    expect(await screen.findByRole('button', { name: 'Sign in with Face ID' })).toBeTruthy();
  });

  it('says so when the browser cannot keep data', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal('indexedDB', { open: () => { throw new Error('blocked'); } });
    await openApp();
    expect(await screen.findByText(/cannot keep data/)).toBeTruthy();
  });
});

describe('moving around', () => {
  it('switches screens from the tabs and with the back button', async () => {
    await signedInBefore();
    await openApp();
    await userEvent.click(await screen.findByRole('link', { name: 'Progress' }));
    expect(screen.getByRole('heading', { name: 'Progress' })).toBeTruthy();
    await userEvent.click(screen.getByRole('link', { name: 'Weight' }));
    expect(screen.getByRole('textbox', { name: 'Weight in kilograms' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Progress' }).getAttribute('aria-current')).toBe('page');
    await userEvent.click(screen.getByRole('link', { name: 'More' }));
    expect(window.location.pathname).toBe('/more');
    act(() => window.history.back());
    expect(await screen.findByRole('textbox', { name: 'Weight in kilograms' })).toBeTruthy();
  });

  it('has a screen reader start at the title of the screen that opened', async () => {
    await signedInBefore();
    await openApp();
    await userEvent.click(await screen.findByRole('link', { name: 'Weigh in' }));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Progress' })));
    // The tab bar stays, and so does whoever is on it.
    await userEvent.click(screen.getByRole('link', { name: 'More' }));
    await new Promise((resolve) => requestAnimationFrame(resolve));
    expect(document.activeElement).toBe(screen.getByRole('link', { name: 'More' }));
  });

  it('leaves a click with a modifier key to the browser', async () => {
    await signedInBefore();
    await openApp();
    const link = await screen.findByRole('link', { name: 'More' });
    const click = new MouseEvent('click', { bubbles: true, cancelable: true, metaKey: true });
    // jsdom cannot open tabs, so stop the event once React has seen it.
    window.addEventListener('click', (event) => { expect(event.defaultPrevented).toBe(false); event.preventDefault(); }, { once: true });
    link.dispatchEvent(click);
    expect(screen.queryByRole('heading', { name: 'More' })).toBeNull();
  });

  it("shows today's weight on the first screen", async () => {
    await signedInBefore();
    const store = new Store();
    await store.open();
    await store.save('bodyweight', today, { day: today, kg: 70.4 });
    store.close();
    await openApp();
    expect(await screen.findByRole('link', { name: '70.4 kg' })).toBeTruthy();
    expect(screen.getByText('Put it on your Home Screen')).toBeTruthy();
  });

  it('keeps working when signed out, and says so', async () => {
    await signedInBefore();
    vi.spyOn(api, 'sync').mockRejectedValue(new ApiError('signed_out', ''));
    await openApp();
    await userEvent.click(await screen.findByRole('link', { name: /You are signed out/ }));
    expect(await screen.findByRole('button', { name: 'Continue with Google' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: /You are signed out/ })).toBeNull();
  });
});
