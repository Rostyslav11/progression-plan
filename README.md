# Progression

A training log for the phone: quick to use between sets, works without signal, and shows what goes up and what does not. Everybody signs in with their own Google account, or with Face ID after that, and sees only their own training.

This repository holds code only. Training data, body weight and passwords live in a private database and in the host's settings, never here.

## Put it online

You need a GitHub account with this repository, a free Vercel account and a Google account.

1. On Vercel, [import this repository](https://vercel.com/new) and deploy. The site opens and says what is missing.
2. In the project, open **Storage** and add **Neon**. Choose the free plan and the **Frankfurt** region, and switch **Auth** off, since the app has its own sign-in.
3. When it asks which project to connect, choose this one and keep only **Production** ticked, so test versions never touch real data.
4. In [Google Auth Platform](https://console.cloud.google.com/auth/overview), make a project and choose **External** as the audience. Under **Clients**, create one of the type **Web application**. As the redirect address, add your site's address and `/api/auth/google/callback`.
5. Back on Vercel, open **Settings**, **Environment Variables** and add these for **Production**: `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` from Google, `OWNER_EMAIL` with your own Google address, and, if you like, `MAX_PROFILES`. Anyone with a Google account can start an empty profile, up to that many, 10 if you leave it out.
6. Open **Deployments** and redeploy the latest one. This builds the tables.
7. On your iPhone, open the site in Safari and follow "Put it on your Home Screen". Open it from the new icon and sign in with Google. Face ID can be set up under **More**.

From then on, everything merged into `main` goes live by itself, once its tests pass.

## Put your training in

Exercises, plan and past workouts come from a private file that you load in the app: **More**, **Your data**, **Choose a file**. The format is described in [.doc-system](.doc-system/context/training/files.md). The same screen saves a copy of everything. Keep these files out of this repository.

## Work on it

```bash
npm install
cp .env.example .env.local   # then fill it in
npm run db:migrate
npm run dev
```

The rules for changes are in [CLAUDE.md](CLAUDE.md), and how it all works is in [.doc-system](.doc-system/INDEX.md).
