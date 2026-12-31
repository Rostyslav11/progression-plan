import { GROUND } from '@/shared/app';

export type Theme = 'dark' | 'light' | 'phone';
export const THEMES: { value: Theme; label: string }[] = [
  { value: 'dark', label: 'Dark' },
  { value: 'light', label: 'Light' },
  { value: 'phone', label: 'Automatic' },
];

const KEY = 'theme';

export function readTheme(): Theme {
  const saved = localStorage.getItem(KEY);
  return saved === 'light' || saved === 'phone' ? saved : 'dark';
}

/** Runs before the first paint, so it stands alone: nothing from this module may be used inside. */
export function applyTheme(key: string, ground: { dark: string; light: string }): void {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(key);
  } catch {
    // Storage can be blocked. Dark it is.
  }
  const phoneIsLight = window.matchMedia('(prefers-color-scheme: light)').matches;
  const mode = saved === 'light' || (saved === 'phone' && phoneIsLight) ? 'light' : 'dark';
  document.documentElement.dataset.theme = mode;
  let meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.setAttribute('name', 'theme-color');
    document.head.append(meta);
  }
  meta.setAttribute('content', ground[mode]);
}

export const themeScript = `(${applyTheme.toString()})(${JSON.stringify(KEY)},${JSON.stringify(GROUND)})`;

export function setTheme(theme: Theme): void {
  localStorage.setItem(KEY, theme);
  applyTheme(KEY, GROUND);
}
