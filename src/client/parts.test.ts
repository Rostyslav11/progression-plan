// @vitest-environment jsdom
import { startAuthentication, startRegistration } from '@simplewebauthn/browser';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GROUND } from '@/shared/app';
import { stubMedia } from '@/test/render';
import { api, ApiError } from './api';
import { goToGoogle } from './google';
import { useInstalled } from './install';
import { addPasskey, signIn } from './passkeys';
import { useServices, useToday } from './services';
import { readTheme, setTheme, themeScript } from './theme';
import { startUpdates, useUpdateReady } from './updates';

vi.mock('@simplewebauthn/browser', () => ({ startAuthentication: vi.fn(), startRegistration: vi.fn() }));

describe('api', () => {
  const answer = (body: string, status = 200) => vi.stubGlobal('fetch', vi.fn(async () => new Response(body, { status })));
  const failure = (work: Promise<unknown>) => work.then(() => null, (error: ApiError) => [error.code, error.message]);

  it('sends JSON and reads the answer', async () => {
    answer('{"cursor":3}');
    expect(await api.sync({ person: 'owner', cursor: 2, changes: [] })).toEqual({ cursor: 3 });
    expect(fetch).toHaveBeenCalledWith('/api/sync', expect.objectContaining({ method: 'POST', body: '{"person":"owner","cursor":2,"changes":[]}' }));
    await api.status();
    expect(fetch).toHaveBeenLastCalledWith('/api/auth/status', expect.objectContaining({ method: 'GET', body: undefined }));
  });

  it('turns every failure into a sentence', async () => {
    answer('{"error":"wrong_code","message":"No."}', 403);
    expect(await failure(api.logout())).toEqual(['wrong_code', 'No.']);
    answer('<html>', 502);
    expect((await failure(api.logout()))?.[0]).toBe('server_error');
    answer('<html>', 200);
    expect((await failure(api.logout()))?.[0]).toBe('server_error');
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Load failed')));
    expect((await failure(api.logout()))?.[0]).toBe('offline');
  });
});

describe('passkeys', () => {
  const post = vi.fn(async (path: string) => ({ from: path, person: 'owner' }) as never);
  beforeEach(() => {
    post.mockClear();
    vi.spyOn(api, 'post').mockImplementation(post);
  });

  it('answers the question of the server, both ways', async () => {
    vi.mocked(startRegistration).mockResolvedValue('new key' as never);
    await addPasskey();
    expect(startRegistration).toHaveBeenCalledWith({ optionsJSON: expect.objectContaining({ from: '/api/auth/register/options' }) });
    expect(post.mock.calls).toEqual([['/api/auth/register/options', {}], ['/api/auth/register/verify', 'new key']]);
    post.mockClear();
    vi.mocked(startAuthentication).mockResolvedValue('signature' as never);
    expect(await signIn('owner')).toBe('owner');
    expect(post.mock.calls).toEqual([['/api/auth/login/options', { person: 'owner' }], ['/api/auth/login/verify', 'signature']]);
  });

  it('puts browser errors in plain words', async () => {
    for (const [name, code] of [['InvalidStateError', 'has_passkey'], ['NotAllowedError', 'cancelled'], ['AbortError', 'cancelled'], ['Error', 'passkey_failed']]) {
      vi.mocked(startAuthentication).mockRejectedValueOnce(Object.assign(new Error('x'), { name }));
      await expect(signIn(null)).rejects.toMatchObject({ code });
    }
  });
});

it('leaves for Google on the address the server gives', async () => {
  const post = vi.spyOn(api, 'post').mockResolvedValue({ url: 'https://google.example/auth' });
  const assign = vi.fn();
  vi.stubGlobal('location', { ...window.location, assign });
  await goToGoogle('owner');
  expect(post).toHaveBeenCalledExactlyOnceWith('/api/auth/google/start', { person: 'owner' });
  expect(assign).toHaveBeenCalledExactlyOnceWith('https://google.example/auth');
});

describe('colours', () => {
  const run = () => new Function(themeScript)();
  const bar = () => document.querySelector('meta[name="theme-color"]')?.getAttribute('content');
  beforeEach(() => localStorage.clear());

  it('is dark unless chosen otherwise', () => {
    stubMedia('(prefers-color-scheme: light)');
    run();
    expect([document.documentElement.dataset.theme, bar(), readTheme()]).toEqual(['dark', GROUND.dark, 'dark']);
    setTheme('light');
    expect([document.documentElement.dataset.theme, bar(), readTheme()]).toEqual(['light', GROUND.light, 'light']);
    expect(document.querySelectorAll('meta[name="theme-color"]')).toHaveLength(1);
  });

  it('can follow the phone', () => {
    stubMedia('(prefers-color-scheme: light)');
    setTheme('phone');
    expect(document.documentElement.dataset.theme).toBe('light');
    stubMedia();
    run();
    expect(document.documentElement.dataset.theme).toBe('dark');
  });

  it('still starts when storage is blocked', () => {
    stubMedia();
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    run();
    expect(document.documentElement.dataset.theme).toBe('dark');
  });
});

describe('new versions', () => {
  it('looks once an hour when the app comes back, and tells the screen', () => {
    let clock = 0;
    const postMessage = vi.fn();
    const container = Object.assign(new EventTarget(), {
      register: vi.fn(async () => { throw new Error('no'); }),
      controller: { postMessage },
    }) as unknown as ServiceWorkerContainer;
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { result } = renderHook(useUpdateReady);
    const stop = startUpdates(container, () => clock);
    const comeBack = () => document.dispatchEvent(new Event('visibilitychange'));
    expect(container.register).toHaveBeenCalledWith('/sw.js', { updateViaCache: 'none' });
    comeBack();
    expect(postMessage).not.toHaveBeenCalled();
    clock = 3_600_000;
    comeBack();
    comeBack();
    expect(postMessage).toHaveBeenCalledExactlyOnceWith({ type: 'check-for-update' });

    act(() => void container.dispatchEvent(new MessageEvent('message', { data: { type: 'other' } })));
    expect(result.current).toBe(false);
    act(() => void container.dispatchEvent(new MessageEvent('message', { data: { type: 'update-ready' } })));
    expect(result.current).toBe(true);
    stop();
    clock *= 3;
    comeBack();
    expect(postMessage).toHaveBeenCalledOnce();
  });
});

describe('hooks', () => {
  it('knows when it runs from its own icon', () => {
    stubMedia();
    expect(renderHook(useInstalled).result.current).toBe(false);
    stubMedia('(display-mode: standalone)');
    expect(renderHook(useInstalled).result.current).toBe(true);
  });

  it('moves to the next day while the app stays open', () => {
    vi.useFakeTimers({ now: new Date('2030-01-01T23:59:30') });
    const { result, unmount } = renderHook(useToday);
    expect(result.current).toBe('2030-01-01');
    act(() => vi.advanceTimersByTime(60_000));
    expect(result.current).toBe('2030-01-02');
    unmount();
    vi.useRealTimers();
  });

  it('refuses a screen outside the app', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => renderHook(useServices)).toThrow('ServicesContext');
  });
});
