---
name: google-and-passkeys
description: Sign-in and profiles — Google (OpenID Connect, PKCE), OWNER_EMAIL, MAX_PROFILES, passkeys with Face ID, people table, 90-day sessions, origin check, sign-in problems
tags: [auth, google, passkeys, profiles, security, fullstack]
scope: fullstack
last_updated: 01-01-2027
---

# Sign-in and profiles

Everybody signs in with their own Google account and has a profile of their own. Nobody sees what belongs to another. Face ID is a shortcut for later, set up under More by whoever is signed in. The endpoints are in `src/server/handlers.ts`.

## Whose profile opens

`personOf` in `src/server/people.ts` decides:

- The address in `OWNER_EMAIL` opens `owner`, which holds everything saved before there were profiles. The setting decides and nothing else, so correcting it is enough to put a mix-up right.
- Any other account opens the profile with its Google number (`sub`), never one with the same address, because an address can pass on to somebody else.
- A new account gets an empty profile, up to `MAX_PROFILES` people in all. The app is on a public address, so there has to be a limit.

## One phone, one person

A phone holds the training of one person, and `Store.person` says whose. A phone from before there were profiles holds the owner's.

- Signing in again on that phone works only for the same person. Anybody else signs out first, which empties the phone.
- Every sync says whose training the phone holds. If the session belongs to somebody else the answer is 401, as if signed out, so two people's training can never mix.

## Google, step by step

1. `POST /api/auth/google/start` stores the state, nonce and PKCE verifier in `challenges` and answers with Google's address. `src/server/google.ts` asks for the address (`openid email`) and nothing else.
2. Google sends the browser to `GET /api/auth/google/callback`. The state has to match the browser's challenge cookie, which works once and for 15 minutes.
3. The server trades the code for an ID token and checks the issuer, audience, time, nonce and that the address is verified. The token comes straight from Google, so its signature is not checked.
4. The browser goes to `/`, or to `/more?problem=…`. `problemText` in `src/client/google.ts` turns the code into words, on the sign-in screen and under More. When Google refuses the code, Vercel's log has Google's own word for it, such as `invalid_client`.

On an iPhone, the installed app may show Google in a window on top. When the app is seen again it asks the server whether somebody is signed in by now. If that window does not share the app's cookies, the person reads what to do instead (`lost`). This has not been tried on every iOS version.

## What keeps others out

- Face ID is required every time (`requireUserVerification`). A passkey can only be added by who is signed in.
- Each challenge is deleted as it is read, so an answer works once. Passkey challenges last 5 minutes.
- The session cookie is `HttpOnly`, `Secure`, `SameSite=Lax` with the `__Host-` prefix. The database holds only its hash. It lasts 90 days and starts again on each day of use.
- Every `POST` must carry our own `Origin`. Our address comes from settings (`src/server/config.ts`): `APP_ORIGIN` first, then what Vercel provides. It never comes from a request header.

## Things to know

- A passkey belongs to one address. If the app moves to another domain, sign in with Google there, add the new callback address at Google, and set Face ID up again.
- Without the Google settings, Face ID still works. `/api/auth/status` names missing settings only when nobody could sign in, and never their values.
- Tests and `npm run e2e` use a stand-in for Google (`src/test/google.ts`, `e2e/google.ts`), named by `GOOGLE_STAND_IN`. On Vercel that setting does nothing.

## Related Documentation

- [Hosting, settings and a lost phone](../../processes/hosting/vercel-and-neon.md)
- [Sync](../data-sync/sync.md)
- [Offline shell](../app-shell/offline-shell.md)
