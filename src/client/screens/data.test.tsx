// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { localDay } from '@/shared/dates';
import { readFile, toFile } from '@/shared/transfer';
import { renderScreen, renderTrained } from '@/test/render';
import { sampleItems } from '@/test/sample';
import { DataScreen } from './data';

const today = localDay();
const choose = (text: string) => userEvent.upload(screen.getByLabelText('Choose a file'), new File([text], 'training.json', { type: 'application/json' }));

beforeEach(() => vi.stubGlobal('scrollTo', vi.fn()));

describe('loading a file', () => {
  it('shows what is in it first, then loads it', async () => {
    const { store } = await renderScreen(<DataScreen />);
    await choose(toFile(sampleItems(today), today));
    expect(await screen.findByText('2 workouts, 6 exercises, 1 machine, 1 plan, settings')).toBeTruthy();
    expect(store.all()).toEqual([]);
    await userEvent.click(screen.getByRole('button', { name: 'Load it' }));
    expect(await screen.findByText(/It is all in/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'See today' })).toBeTruthy();
    expect(store.all()).toHaveLength(sampleItems(today).length);
  });

  it('adds nothing twice and names what it would replace', async () => {
    await renderTrained(<DataScreen />);
    await choose(toFile(sampleItems(today), today));
    expect(await screen.findByText('Everything in this file is already here.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Load it' })).toBeNull();
    await choose(toFile([{ kind: 'machine', id: 'leg-press', data: { id: 'leg-press', name: 'Other', mine: false } }], today));
    expect(await screen.findByText('Replaces what is here:')).toBeTruthy();
  });

  it('refuses other files and names broken parts', async () => {
    await renderScreen(<DataScreen />);
    await choose('{"hello":1}');
    expect((await screen.findByRole('status')).textContent).toBe('This file is not from this app.');
    await choose(toFile([{ kind: 'bodyweight', id: today, data: { day: today, kg: -1 } }], today));
    expect(await screen.findByText(/^1 part of the file cannot be read/)).toBeTruthy();
  });

  it('changes nothing when the phone is full', async () => {
    const { store } = await renderScreen(<DataScreen />);
    vi.spyOn(store, 'saveMany').mockRejectedValue(new Error('full'));
    await choose(toFile(sampleItems(today), today));
    await userEvent.click(await screen.findByRole('button', { name: 'Load it' }));
    expect(await screen.findByText(/Nothing was changed/)).toBeTruthy();
  });
});

describe('saving a copy', () => {
  it('hands everything to the share sheet', async () => {
    const share = vi.fn<(data: { files: File[] }) => Promise<void>>().mockResolvedValue();
    vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { canShare: () => true, share }));
    await renderTrained(<DataScreen />);
    await userEvent.click(screen.getByRole('button', { name: 'Save a copy' }));
    await waitFor(() => expect(share).toHaveBeenCalled());
    const [file] = share.mock.calls[0]![0].files;
    expect(file?.name).toBe(`progression-${today}.json`);
    expect(readFile(await file!.text())?.items).toHaveLength(sampleItems(today).length);
    expect(await screen.findByText(/^Keep the file somewhere private/)).toBeTruthy();
  });

  it('says nothing when the share sheet was closed', async () => {
    const share = vi.fn().mockRejectedValue(new DOMException('closed', 'AbortError'));
    vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { canShare: () => true, share }));
    await renderTrained(<DataScreen />);
    await userEvent.click(screen.getByRole('button', { name: 'Save a copy' }));
    await waitFor(() => expect(share).toHaveBeenCalled());
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('downloads the file where nothing can be shared', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:copy', revokeObjectURL: () => {} }));
    await renderTrained(<DataScreen />);
    await userEvent.click(screen.getByRole('button', { name: 'Save a copy' }));
    await waitFor(() => expect(click).toHaveBeenCalled());
  });
});
