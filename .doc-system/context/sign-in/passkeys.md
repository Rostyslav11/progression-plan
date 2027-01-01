---
name: passkeys
description: Owner sign-in — passkeys with Face ID, SETUP_CODE, 90-day sessions, __Host- cookies, challenges, origin check, rate limit, APP_ORIGIN
tags: [auth, passkeys, security, backend]
scope: backend
last_updated: 01-01-2027
---

# Sign-in

The app has one owner. The setup code is theirs, and each passkey and session names the person it belongs to. The code is in `src/server/auth.ts`, the endpoints in `src/server/handlers.ts`.

- **First device:** the owner types the setup code (`SETUP_CODE`) and creates a passkey with Face ID. A later device, or a new phone, does the same. A signed-in device can add a passkey without the code.
- **After that:** Face ID alone. The passkey syncs through the owner's iCloud Keychain.

## What keeps others out

- The setup code needs at least 16 characters. Shorter counts as not set. Five wrong tries lock it for 15 minutes, for everyone. Each try is written down before the code is compared, so tries sent together still count.
- Face ID is required every time (`requireUserVerification`).
- Each challenge is stored on the server for 5 minutes and deleted as it is read, so an answer works once.
- The session cookie is `HttpOnly`, `Secure`, `SameSite=Lax` with the `__Host-` prefix. The database holds only its hash. It lasts 90 days and starts again on each day of use.
- Every `POST` must carry our own `Origin`. Our address comes from settings (`src/server/config.ts`): `APP_ORIGIN` first, then what Vercel provides. It never comes from a request header.

## Things to know

- A passkey belongs to one address. If the app moves to another domain, the owner has to use the setup code once more.
- `/api/auth/status` names missing settings, and never their values. The sign-in screen shows them, so a fresh deployment explains itself.

## Related Documentation

- [Hosting and losing a device](../../processes/hosting/vercel-and-neon.md)
- [Offline shell](../app-shell/offline-shell.md)
