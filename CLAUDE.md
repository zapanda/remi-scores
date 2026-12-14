# Remi Famiglia – Score Tracker

Private score tracker for a card game played by 4 friends (Ana, Cezi, Bogdan, Mihai), roughly once every few months. It replaced a Google Sheet that had become hard to manage. The owner has very little development experience: explain changes in plain language and give copy-paste-able steps.

## Architecture

Browser -> GitHub Pages (static `index.html`) -> Google Apps Script web app -> Google Sheet (tab `Scores`)

- **Frontend**: one self-contained `index.html` (HTML + CSS + vanilla JS, Chart.js 4.4 via CDN, Google Fonts). No build step. Hosted on GitHub Pages (deploy from `main`, root).
- **Backend**: `appsscript.js`, pasted into Extensions -> Apps Script in the Google Sheet. Deployed as a Web app, Execute as: Me, Access: Anyone. Used as a database because the owner already had years of history in the Sheet.
- **Sheet columns** (header row exact): `Date | Ana | Cezi | Bogdan | Mihai | Winner`. One row per game. Old rows have empty Date and empty Winner, and that must keep working.
- Apps Script endpoints: GET `?action=getScores`; POST (body sent as `text/plain` to avoid CORS preflight) with actions `addScore`, `updateScore`, `deleteScore`. `getScores` adds `_rowIndex` (the real sheet row) to each record so edits and deletes target the right row.
- No login by design: the owner chose a simple shared link among 4 friends. The Apps Script URL is visible in the public repo; accepted as low risk. If it ever needs hardening, add a shared secret checked in `doGet`/`doPost`.

## Deployment gotchas (these cost us time)

- After ANY change to Apps Script: Deploy -> Manage deployments -> pencil -> Version: **New version** -> Deploy. Saving alone does not update the live URL.
- Dates: Sheets returns Date cells as UTC timestamps, which shifted dates back a day for UTC+1/+2. Fix is in `getScores`: detect dates with `Object.prototype.toString.call(val) === '[object Date]'` (NOT `instanceof Date`, which silently failed) and format with `Utilities.formatDate(val, Session.getScriptTimeZone(), 'yyyy-MM-dd')`. Frontend `parseDate` builds local dates from the parts to avoid timezone shifts.
- Hosting history: started on Netlify, moved to GitHub Pages because Netlify's free build credits get used up by frequent commits. Repo was made public for this.
- GitHub Pages needs the file named `index.html` (it was developed as `scoretracker.html` in the chat exports).

## Features and why they exist

- **Rankings** (replaced a plain totals widget): players sorted by total, showing points behind the leader, e.g. "Ana 14830, Bogdan 14675 (-155)". Totals also appear as a pinned row at the top of the history table. On narrow phones the row wraps so the diff doesn't overflow (tested on Samsung S23 Ultra, portrait).
- **Vibes widget**: average points per game per player. 3+ consecutive latest games above the player's average = "On Fire" badge; 3+ below = "Frozen". An exactly-average game breaks a streak.
- **Score Progression chart**: lines with no dots (dots were cluttered; they show on hover only), click legend to hide/show a player. Filter pills: Last 10 / 20 / 50 / All time (default Last 20) plus a custom "number of games" input with a Go button.
  - **All time** = cumulative total over history.
  - **Last N** = points gathered within that window only, cumulative from 0 (the owner wanted recent form, not a zoomed slice of all-time totals), plus a bar chart of each player's total in the window.
- **Wins view**: a Points / Wins toggle on the chart card. Wins = bar chart of win counts per player within the selected window.
- **Date display**: "Feb 7" in the current year, "Feb 7, 2025" for past years in the table; chart axis shows the year only at the first game of a new year ("Jan 5 '26").
- **Add Game Result**: single big button opening a modal (all fields start empty every time; the form must fully reset after saving). Date is set automatically to today. This replaced an inline form that kept old values.
- **Edit/Delete**: pencil icon on each history row opens a modal with the saved values, a date picker, Save, and Delete (with confirm).
- **Score entry controls** (per player, in both modals). The Samsung Android keyboard shows no minus sign even with `inputmode`, so negatives use presets instead of typing:
  - Negative preset: **-100** only (originally -50/-100/-200, then trimmed).
  - **Atu +50**: bonus move worth +50.
  - **2x**: multiplier, can apply to one player or all; applies to negatives too.
  - **Winner**: the round winner gets +100; exactly one winner per game, mutually exclusive across players.
  - Order of operations: `(entered score + Atu 50 + Winner 100) x 2 (if 2x)`. Example: 150 + Atu = 200, x2 = 400.
  - Live "= result" preview under each player. Positive modifiers are green/square, negative is red/rounded, Winner is gold.
- **Winner stored separately**: the `Winner` column holds the winner's name because the +100 is baked into the saved score and can't be reverse-engineered. History table shows a crown and gold tint on the winner's cell.
- Page title and header: "Remi Famiglia".

## KNOWN BUG to fix first

Editing a game that has a winner double-counts the bonus. Saved scores are FINAL values (Atu/2x/Winner already applied). On opening the Edit modal, `syncModalControls` resets Atu/2x but re-activates the Winner pill, and `computeFinal` adds +100 again on save, so the winner gains 100 each time the game is re-saved. Likely fix: in the edit modal treat the displayed numbers as final values (don't re-apply any modifier unless the user toggles it this session), and store the winner name separately without re-adding the bonus. Test: open an old game, press Save without changes; scores must be unchanged. Also verify that toggling Winner on a previously winnerless game in the edit modal adds +100 exactly once.

## Working style the owner prefers

- Ask clarifying questions before non-trivial features; the owner answers quickly.
- Keep the app a single static HTML file unless there's a strong reason; no build tooling.
- Mobile (Android phone, Chrome) and desktop must both work.
- After backend changes, remind the owner of the Apps Script "New version" redeploy step, and give exact click paths.
