# Progression

A training log for the phone: quick to use between sets, works without signal, and shows what goes up and what does not. It is built for one owner, who signs in with Face ID.

This repository holds code only. Training data, body weight and passwords live in a private database and in the host's settings, never here.

## Put it online

You need a GitHub account with this repository, and a free Vercel account.

1. On Vercel, [import this repository](https://vercel.com/new). Before you deploy, open **Environment Variables** and add `SETUP_CODE`: something long that you make up, at least 16 characters. Keep it in your password manager. It lets a new device in. Then deploy. The site opens and says that a database is missing.
2. In the project, open **Storage** and add **Neon**. Choose the free plan and the **Frankfurt** region, and switch **Auth** off, since the app has its own sign-in.
3. When it asks which project to connect, choose this one and keep only **Production** ticked, so test versions never touch real data.
4. Open **Deployments** and redeploy the latest one. This builds the tables.
5. On your iPhone, open the site in Safari and follow "Put it on your Home Screen". Open it from the new icon, enter the setup code and confirm with Face ID.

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
