/** Every screen address. next.config.ts serves the same page for all of them. */
export const APP_PATHS = [
  '/',
  '/log',
  '/exercise',
  '/swap',
  '/machines',
  '/bands',
  '/plan',
  '/light',
  '/done',
  '/workouts',
  '/progress',
  '/trend',
  '/skills',
  '/muscles',
  '/weight',
  '/more',
  '/data',
  '/report',
  '/install',
] as const;

export type AppPath = (typeof APP_PATHS)[number];

/** A screen, with what it should show: '/log?day=2030-01-01&entry=press'. */
export type Route = AppPath | `${AppPath}?${string}`;

export function toAppPath(pathname: string): AppPath {
  const trimmed = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return (APP_PATHS as readonly string[]).includes(trimmed) ? (trimmed as AppPath) : '/';
}

export function routeTo(path: AppPath, query: Record<string, string | undefined>): Route {
  const known = Object.entries(query).filter((item): item is [string, string] => item[1] !== undefined);
  return known.length > 0 ? `${path}?${new URLSearchParams(known).toString()}` : path;
}
