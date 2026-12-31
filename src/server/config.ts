export type Config = {
  databaseUrl: string | null;
  setupCode: string | null;
  /** Addresses the app may be opened on. The first is the main one. */
  origins: string[];
};

export const MIN_SETUP_CODE = 16;

type Env = Record<string, string | undefined>;

/**
 * Passkeys and the cross-site check both rest on knowing our own address, so it comes from
 * settings and never from a request header, which a caller can write.
 */
export function readConfig(env: Env = process.env): Config {
  const hosts =
    env.VERCEL_ENV === 'production'
      ? [env.VERCEL_PROJECT_PRODUCTION_URL]
      : [env.VERCEL_BRANCH_URL, env.VERCEL_URL];
  const origins = [env.APP_ORIGIN?.replace(/\/+$/, ''), ...hosts.map((host) => host && `https://${host}`)].filter(
    (origin): origin is string => Boolean(origin),
  );
  if (origins.length === 0 && !env.VERCEL_ENV) origins.push('http://localhost:3000');
  const code = env.SETUP_CODE?.trim() ?? '';
  return {
    databaseUrl: env.DATABASE_URL || null,
    setupCode: code.length >= MIN_SETUP_CODE ? code : null,
    origins: [...new Set(origins)],
  };
}

/** What the owner still has to set in Vercel, in words the sign-in screen can show. */
export function missingSettings(config: Config): string[] {
  const missing: string[] = [];
  if (!config.databaseUrl) missing.push('a Postgres database (DATABASE_URL)');
  if (!config.setupCode) missing.push(`a setup code of at least ${MIN_SETUP_CODE} characters (SETUP_CODE)`);
  if (config.origins.length === 0) missing.push('the address of the app (APP_ORIGIN)');
  return missing;
}
