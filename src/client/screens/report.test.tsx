// @vitest-environment jsdom
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NewLink } from '@/shared/report-link';
import type { Store } from '@/client/store';
import { renderTrained } from '@/test/render';
import { readLink } from '../report-link';
import { ReportScreen } from './report';

const TOKEN = 'k7Qm2xVt9RbN4sHd';

/** The server's side of the link. */
function fakeServer() {
  const server = {
    sent: null as NewLink | null,
    link: null as { secondsLeft: number; opensLeft: number } | null,
    offline: false,
  };
  vi.stubGlobal('fetch', async (path: string, { method, body }: RequestInit) => {
    if (server.offline) throw new TypeError('Failed to fetch');
    if (path === '/api/report/cancel') {
      server.link = null;
      return Response.json({ ok: true });
    }
    if (path !== '/api/report') return Response.json({ error: 'not_found' }, { status: 404 });
    if (method === 'GET') return Response.json({ link: server.link });
    server.sent = JSON.parse(String(body)) as NewLink;
    server.link = { secondsLeft: 1800, opensLeft: server.sent.opens };
    return Response.json({ token: TOKEN, ...server.link });
  });
  return server;
}

let server: ReturnType<typeof fakeServer>;
beforeEach(() => {
  localStorage.clear();
  // New browsers answer with a promise, which an effect must not hand to React.
  vi.stubGlobal('scrollTo', vi.fn().mockResolvedValue(undefined));
  server = fakeServer();
});

const show = (prepare?: (store: Store) => Promise<void>) => renderTrained(<ReportScreen />, '/report', prepare);
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const comeBack = () => act(async () => void document.dispatchEvent(new Event('visibilitychange')));

describe('making a report', () => {
  it('puts the training behind a link and shows how long it works', async () => {
    const user = userEvent.setup();
    await show();
    vi.mocked(window.scrollTo).mockClear();
    await user.click(button('Create link'));
    expect(await screen.findByText(`${window.location.origin}/r/${TOKEN}`)).toBeTruthy();
    // The button was at the bottom of a long screen.
    expect(window.scrollTo).toHaveBeenCalledWith(0, 0);
    expect(screen.getByRole('timer').textContent).toBe('30:00');
    expect(screen.getByText('12 weeks, 3 opens left')).toBeTruthy();
    expect(server.sent).toMatchObject({ opens: 3, text: expect.stringContaining('- Bench press: 40 kg × 8, 8') });
    expect(server.sent!.text).not.toContain('2025-03-03 Mon, Push');

    await user.click(button('Copy link'));
    expect(await navigator.clipboard.readText()).toBe(`${window.location.origin}/r/${TOKEN}`);
    expect(await screen.findByRole('button', { name: 'Copied' })).toBeTruthy();
  });

  it('follows every choice', async () => {
    const user = userEvent.setup();
    await show(async (store) => {
      await store.save('settings', 'app', { goalKg: 70 });
      await store.save('exercise', 'bench-press', { ...store.get('exercise', 'bench-press')!, name: 'Bench' });
    });
    await user.click(button('All'));
    expect(screen.getByText(/Claude may stop before the oldest/)).toBeTruthy();
    await user.click(screen.getByRole('switch', { name: /Body weight/ }));
    await user.click(screen.getByRole('switch', { name: /Your notes/ }));
    expect(screen.getByRole('switch', { name: /Your notes/ }).getAttribute('aria-checked')).toBe('false');
    await user.click(button('1 open'));
    await user.click(button('Create link'));
    expect(await screen.findByText('All your training, 1 open left')).toBeTruthy();
    expect(server.sent!.opens).toBe(1);
    expect(server.sent!.text).toContain('2025-03-03 Mon, Push');
    expect(server.sent!.text).not.toMatch(/70 kg|Pain/);
  });

  it('keeps what Claude should know for the next report', async () => {
    const user = userEvent.setup();
    const { store } = await show((ready) => ready.save('about', 'app', { text: 'Two sets.' }));
    const field = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'What Claude should know' });
    expect(field.value).toBe('Two sets.');
    await user.type(field, ' No dips.');
    expect(store.get('about', 'app')).toEqual({ text: 'Two sets. No dips.' });
    await user.click(button('Create link'));
    await screen.findByRole('timer');
    expect(server.sent!.text).toContain('## Goals and rules\nTwo sets. No dips.');
  });

  it('says so without a connection, and still gives the text itself', async () => {
    const user = userEvent.setup();
    server.offline = true;
    await show();
    await user.click(button('Create link'));
    expect(await screen.findByText(/^No connection/)).toBeTruthy();
    await user.click(button('Copy the text without a link'));
    expect(await screen.findByText(/^Copied/)).toBeTruthy();
    expect(await navigator.clipboard.readText()).toMatch(/^# Training report/);
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new DOMException('no', 'NotAllowedError'));
    await user.click(button('Copy the text without a link'));
    expect(await screen.findByText('This browser does not allow copying.')).toBeTruthy();
  });
});

describe('a live link', () => {
  const live = async (opensLeft = 3) => {
    const user = userEvent.setup();
    server.link = { secondsLeft: 600, opensLeft };
    localStorage.setItem('report-link', JSON.stringify({ url: 'https://x/r/abc', period: '4 weeks', until: Date.now() + 600_000, opensLeft: 3 }));
    await show();
    return user;
  };

  it('is still there after the phone closed the app, and counts the opens', async () => {
    await live(2);
    expect(screen.getByText('https://x/r/abc')).toBeTruthy();
    expect(await screen.findByText('4 weeks, 2 opens left')).toBeTruthy();
    server.link!.opensLeft = 1;
    await comeBack();
    expect(await screen.findByText('4 weeks, 1 open left')).toBeTruthy();
  });

  it('is dead after the last open', async () => {
    const user = await live();
    server.link = null;
    await comeBack();
    expect(await screen.findByRole('heading', { name: 'This link is dead' })).toBeTruthy();
    expect(readLink()).toBeNull();
    await user.click(button('Make a new link'));
    expect(button('Create link')).toBeTruthy();
  });

  it('can be cancelled, and says when that did not work', async () => {
    const user = await live();
    server.offline = true;
    await user.click(button('Cancel this link now'));
    expect((await screen.findByRole('alert')).textContent).toContain('No connection');
    server.offline = false;
    await user.click(button('Cancel this link now'));
    expect(await screen.findByRole('heading', { name: 'This link is dead' })).toBeTruthy();
    expect(server.link).toBeNull();
    expect(readLink()).toBeNull();
  });

  it('dies on the phone when its time is over', async () => {
    localStorage.setItem('report-link', JSON.stringify({ url: 'https://x/r/abc', period: '4 weeks', until: Date.now() + 900, opensLeft: 3 }));
    server.link = { secondsLeft: 1, opensLeft: 3 };
    await show();
    await waitFor(() => expect(screen.getByRole('heading', { name: 'This link is dead' })).toBeTruthy(), { timeout: 3000 });
  });

  it('tells how to copy by hand where the browser blocks it', async () => {
    const user = await live();
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new DOMException('no', 'NotAllowedError'));
    await user.click(button('Copy link'));
    expect((await screen.findByRole('alert')).textContent).toContain('Hold the address');
  });
});

it('does not bring back a link whose time is over', async () => {
  localStorage.setItem('report-link', JSON.stringify({ url: 'https://x/r/abc', period: '4 weeks', until: Date.now() - 1, opensLeft: 3 }));
  await show();
  expect(button('Create link')).toBeTruthy();
  expect(localStorage.getItem('report-link')).toBeNull();
});
