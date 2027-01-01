export type GoogleSettings = {
  clientId: string;
  clientSecret: string;
  /** Where the person picks an account, and where the server asks who it was. */
  signInUrl: string;
  tokenUrl: string;
  /** The names Google signs with. */
  issuers: string[];
};

export type Config = {
  databaseUrl: string | null;
  /** Null until all of it is set. */
  google: GoogleSettings | null;
  /** The Google address that opens everything saved before there were profiles. */
  ownerEmail: string;
  /** How many people may have a profile, the owner included. */
  maxProfiles: number;
  /** Addresses the app may be opened on. The first is the main one. */
  origins: string[];
};

/** Anyone with a Google account can start a profile, so there is always a limit. */
const MAX_PROFILES = 10;

type Env = Record<string, string | undefined>;

/** What Google gives out, and the address that is the owner's. */
const GOOGLE_NAMES = ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'OWNER_EMAIL'] as const;

const REAL_GOOGLE = {
  signInUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
  tokenUrl: 'https://oauth2.googleapis.com/token',
  issuers: ['https://accounts.google.com', 'accounts.google.com'],
};

/** A stand-in for Google, for tests on this computer. Never on Vercel, where it could let anyone in. */
const standIn = (url: string) => ({ signInUrl: `${url}/auth`, tokenUrl: `${url}/token`, issuers: [url] });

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
  const [clientId = '', clientSecret = '', ownerEmail = ''] = GOOGLE_NAMES.map((name) => env[name]?.trim());
  const addresses = env.GOOGLE_STAND_IN && !env.VERCEL_ENV ? standIn(env.GOOGLE_STAND_IN) : REAL_GOOGLE;
  return {
    databaseUrl: env.DATABASE_URL || null,
    google: clientId && clientSecret && ownerEmail ? { clientId, clientSecret, ...addresses } : null,
    ownerEmail,
    maxProfiles: /^\d+$/.test(env.MAX_PROFILES?.trim() ?? '') ? Number(env.MAX_PROFILES) : MAX_PROFILES,
    origins: [...new Set(origins)],
  };
}

/** What the owner still has to set in Vercel, in words the sign-in screen can show. */
export function missingSettings(config: Config): string[] {
  const missing: string[] = [];
  if (!config.databaseUrl) missing.push('a Postgres database (DATABASE_URL)');
  if (!config.google) missing.push(`sign-in with Google (${GOOGLE_NAMES.join(', ')})`);
  if (config.origins.length === 0) missing.push('the address of the app (APP_ORIGIN)');
  return missing;
}
