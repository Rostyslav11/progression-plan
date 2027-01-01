# Documentation Index

Entry point for the `find-docs` retrieval flow. Lists the **domains** (sub-folders) under
`context/` and `processes/`, plus any loose docs that live directly at those roots.
Maintained by `/doc-sync` — add a row here only when a domain or loose doc is added,
renamed, or removed; don't hand-edit it otherwise.

## context/ — what the system is / how it works today

| Domain | Covers |
| --- | --- |
| [app-shell](context/app-shell/) | One static page for all screens, client router, service worker, offline opening, updates, Home Screen install, theme and design tokens |
| [body-weight](context/body-weight/) | Weigh-ins, 7-day average, weekly change and warning, goal, weight chart |
| [data-sync](context/data-sync/) | Records, phone database, outbox, `/api/sync`, conflict rules, Postgres tables |
| [sign-in](context/sign-in/) | Google sign-in, profiles, passkeys, sessions, cookies, origin checks |
| [training](context/training/) | Logging sets, removing exercises, targets and records, progressions, what goes up or down, skills, sets per muscle, moving figures, exercises, plan and changing it, skipping, light weeks and deload days, machines, bands, past workouts, the report for Claude and its link, loading an old log and saving a copy |

**Loose docs** (directly under `context/`, no domain folder): _none yet._

## processes/ — how to do something

| Domain | Covers |
| --- | --- |
| [development](processes/development/) | Unit and browser tests, the pull request check and its rules, adding a new kind of record |
| [hosting](processes/hosting/) | Vercel and Neon setup, settings, deployment order, migrations, losing a device |

**Loose docs** (directly under `processes/`, no domain folder): _none yet._
