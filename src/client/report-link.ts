import { LINK_MINUTES, linkPath, type LinkAnswer, type LinkState, type NewLink } from '@/shared/report-link';
import { api } from './api';

/**
 * The live link to a report. The server knows only a hash of it, so the phone keeps the
 * address, for as long as it works: iPhone may close the app while its owner is in Claude.
 */
export type SavedLink = {
  url: string;
  /** What the report covers, in words. */
  period: string;
  /** By this phone's clock, in milliseconds. */
  until: number;
  opensLeft: number;
};

const KEY = 'report-link';

const withState = (link: Pick<SavedLink, 'url' | 'period'>, { secondsLeft, opensLeft }: LinkState): SavedLink => ({
  url: link.url,
  period: link.period,
  until: Date.now() + secondsLeft * 1000,
  opensLeft,
});

function keep(link: SavedLink): SavedLink {
  localStorage.setItem(KEY, JSON.stringify(link));
  return link;
}

export const forgetLink = (): void => localStorage.removeItem(KEY);

/** Null when there is none, or its time is over. */
export function readLink(): SavedLink | null {
  const saved = localStorage.getItem(KEY);
  const link = saved === null ? null : (JSON.parse(saved) as SavedLink);
  if (link && link.until > Date.now() && link.until <= Date.now() + LINK_MINUTES * 60_000) return link;
  forgetLink();
  return null;
}

export async function makeLink(report: NewLink, period: string): Promise<SavedLink> {
  const answer = await api.post<LinkAnswer>('/api/report', report);
  return keep(withState({ url: window.location.origin + linkPath(answer.token), period }, answer));
}

/** How the link is doing by now. Null once it is dead. Without a connection it stays as it was. */
export async function checkLink(link: SavedLink): Promise<SavedLink | null> {
  const answer = await api.reportState().catch(() => null);
  if (!answer) return link;
  if (answer.link) return keep(withState(link, answer.link));
  forgetLink();
  return null;
}

export async function cancelLink(): Promise<void> {
  await api.post('/api/report/cancel', {});
  forgetLink();
}
