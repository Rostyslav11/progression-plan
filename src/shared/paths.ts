/** Every screen address. next.config.ts serves the same page for all of them. */
export const APP_PATHS = ['/', '/progress', '/more', '/install'] as const;

export type AppPath = (typeof APP_PATHS)[number];

export function toAppPath(pathname: string): AppPath {
  const trimmed = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return (APP_PATHS as readonly string[]).includes(trimmed) ? (trimmed as AppPath) : '/';
}
