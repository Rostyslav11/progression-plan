---
name: report-for-claude
description: Report for Claude — reportText sections and options, /report screen, about record, one link at /r/<token> that dies after 30 minutes or its last open, reports table, /api/report, checkLink, copy without a link
tags: [report, sharing, security, fullstack]
scope: fullstack
last_updated: 01-01-2027
---

# Report for Claude

All the training as plain text behind a short-lived link, to paste into Claude with a question. Screen `/report`, under More.

## The text

`reportText` in `src/shared/report.ts` runs on the phone, from what the phone has. The order is: how to read it, goals and rules, the plan, where each exercise stands, best at each skill level, sets per muscle and week, body weight, then every workout, newest first.

- Flags, targets and records come from the same functions as the screens, so Claude and the app never disagree.
- The period (4 weeks, 12 weeks, all) limits workouts, weekly sets, averages and plan changes. Records and flags always use everything.
- "Body weight" and "Your notes" can be left out. Notes are pain and comments. The text under "What Claude should know" (record `about`, id `app`) always goes in.
- Guessed dates, light days and lines that are not certain are marked. A mark is explained only when it occurs.
- The last line is `End of report`. Without it the reader knows that the text was cut off, and that only the oldest workouts are missing.

It is plain text because Claude cannot read a page that needs JavaScript.

## The link

`POST /api/report` stores the text and answers with a token of 256 random bits. The address is `/r/<token>`, open to anyone who has it, without signing in.

- It dies after 30 minutes or after 3 opens (or 1), whichever comes first. Three, because Claude may open a page twice and a message preview may open it once.
- `openReport` counts down and reads in one statement, so opens at the same moment cannot share one.
- `HEAD` does not count.
- Only one link lives at a time. A new one replaces it, `POST /api/report/cancel` ends it.
- The `reports` table keeps a hash of the token, never the token. The text is deleted with the last open, on cancel, and for one whose time is over at the next sync or open.
- A dead or unknown address answers 404 with one sentence on how to get a new one.
- The address stays under 250 characters, the most Claude's fetch tool takes.

Making, seeing and cancelling a link needs a signed-in session, see [sign-in](../sign-in/google-and-passkeys.md). The service worker leaves `/r/` alone.

## On the phone

The server cannot give the address back, so `src/client/report-link.ts` keeps it in `localStorage` while it works: iPhone may close the app while its owner is in Claude. The screen asks how many opens are left whenever the app comes back to the front.

"Copy the text without a link" needs no connection and leaves nothing on the server.

## Related Documentation

- [Progress](progress.md)
- [Muscles](muscles.md)
- [Loading and saving a file](files.md)
- [Sync](../data-sync/sync.md)
