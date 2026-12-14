# Remi Famiglia – Score Tracker

Private score tracker for a card game played by 4 friends (Ana, Cezi, Bogdan, Mihai), roughly once every few months. It replaced a Google Sheet that had become hard to manage. The owner has very little development experience: explain changes in plain language and give copy-paste-able steps.

## Architecture

Browser -> GitHub Pages (static `index.html`) -> Google Apps Script web app -> Google Sheet (tab `Scores`)

- **Frontend**: one self-contained `index.html` (HTML + CSS + vanilla JS, Chart.js 4.4 via CDN, Google Fonts). No build step. Hosted on GitHub Pages (deploy from `main`, root).
- **Backend**: `appsscript.js`, pasted into Extensions -> Apps Script in the Google Sheet. Deployed as a Web app, Execute as: Me, Access: Anyone. Used as a database because the owner already had years of history in the Sheet.
- **Sheet columns** (header row exact): `Date | Ana | Cezi | Bogdan | Mihai | Winner | Atu | JocDublu | JokerClose`. One row per game. Old rows have empty Date and empty Winner, and that must keep working. `Atu` = name(s) of who announced Atu (comma-separated), `JocDublu` / `JokerClose` = `1` or empty; only filled for games saved after Dec 2026. `addScore`/`updateScore` write cells by header name, so column order doesn't matter and missing extra columns are simply skipped.
- Apps Script endpoints: GET `?action=getScores`; POST (body sent as `text/plain` to avoid CORS preflight) with actions `addScore`, `updateScore`, `deleteScore`, plus the live-game actions (GET `getLive`; POST `liveStart`, `liveUpdate`, `liveSetGame`, `liveFinish`, `liveCancel`). `getScores` adds `_rowIndex` (the real sheet row) to each record so edits and deletes target the right row.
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
- **+ Joc nou** button in the sticky header (Dec 2026): scoring is the most frequent action, so it's reachable without scrolling. It opens the same modal as the Add Game Result button lower on the page. On screens ≤480 px the header gets smaller and the 📱 button hides "· schimbă" so everything fits on one line.
- **Add Game Result**: single big button opening a modal (all fields start empty every time; the form must fully reset after saving). Date is set automatically to today. This replaced an inline form that kept old values.
- **Live game, each player on their own phone** (Dec 2026, so the phone no longer has to be passed around):
  - Each phone picks "Eu sunt…" once (`localStorage` key `remiMe`; `-` means "just watching"). The header button 📱 changes it.
  - Opening Add Game Result joins the game being counted (`liveStart`). The live game is one JSON value in Apps Script **Script Properties** (`liveGame`), not in the sheet. `liveLast` remembers who saved or cancelled the last one, so other phones can say "Salvat de Mihai".
  - Every phone polls `getLive` every 3 s and pushes changes for one player at a time (`liveUpdate`, debounced 700 ms). Cards with local changes still in flight are not overwritten by a poll, and poll answers that overlap a local change are ignored.
  - The server keeps one winner: setting a winner clears the others and un-readies them. Changing Joc dublu (`liveSetGame`) un-readies everyone. Any change on a card un-readies that card.
  - Save is enabled when all 4 are "✓ Gata" and nothing is pending. `liveFinish` checks the game id and `version`, so two phones saving at once can't add the game twice.
  - If the live actions fail on open (old script, no internet), the modal falls back to single-phone mode and uses `addScore`.
  - Anyone can fill in a card for a player without a phone. The Edit modal stays single-phone.
- **🧮 Tile counter** (per player, in both modals):
  - Counts tiles **Pe masă** (laid down plus tiles added to others' sets, which add) and **Pe tablă** (left on the rack, which subtract).
  - Fixed end-of-game values: 2–9 = 5, 10–13 = 10, 1 = 25, Joker = 50, **always**, however the 1 or Joker was used, and a reused Joker still counts 50 (house rule).
  - The formation-dependent values (a 1 in 1-2-3 = 5, etc.) are only for the 45-point first lay-down check. Never use them for scoring.
  - "Gata" puts the total in the score box as the entered score; bonuses still apply on top.
  - In a live game the counts are synced too.
- **Edit/Delete**: pencil icon on each history row opens a modal with the saved values, a date picker, Save, and Delete (with confirm).
- **Score entry controls** (per player, in both modals). The Samsung Android keyboard shows no minus sign even with `inputmode`, so negatives use presets instead of typing:
  - Negative preset: **-100** only (originally -50/-100/-200, then trimmed).
  - **Atu +50**: bonus move worth +50.
  - **Winner**: the player who closes gets +100 and is treated as the game winner (house rule, owner chose to keep it, even though the official rules say the winner is the highest score); exactly one winner per game, mutually exclusive across players.
  - **🎲 Joc dublu ×2** (one switch per game, top of the modal): Atu is a Joker or a 1, so everyone's score doubles, negatives too.
  - **🃏 Joker/1 ×2** (per player): closed with a Joker or a 1, so the closer's score doubles. Only the winner can have it; turning it on makes that player the winner. With Joc dublu the closer gets ×4.
  - Order of operations: `(entered score + Atu 50 + Winner 100) × (Joc dublu ? 2 : 1) × (Joker/1 close ? 2 : 1)`. Example: 150 + Winner = 250, Joc dublu + Joker close = ×4 = 1000.
  - The old per-player "2x" pill was replaced by these two toggles (Dec 2026).
  - Rules reference: `REGULI.md` (Romanian summary of the official Remi etalat rules from cumsejoaca.ro, plus the house rules and how scoring maps to the app). Keep it in sync if scoring changes. Section 5 there spells out the fixed end-of-game tile values.
  - Live "= result" preview under each player. Positive modifiers are green/square, negative is red/rounded, Winner is gold.
- **Fun Stats** also has Atu king, Joker closer, Joc dublu master (only counted from games that have the extra columns) and Nemesis (the opponent who most often finished ahead of each player).
- **Head-to-Head card**: pick two players and see games each finished ahead, ties, the all-time points difference and the biggest single-game gap. Defaults to the top two in the rankings.
- **History badges**: 🎲 Joc dublu and 🃏 Joker/1 close are shown next to the date.
- **Winner stored separately**: the `Winner` column holds the winner's name because the +100 is baked into the saved score and can't be reverse-engineered. History table shows a crown and gold tint on the winner's cell.
- Page title and header: "Remi Famiglia".

## Editing saved games (how bonuses are not double-counted)

Saved scores are FINAL values (Atu/Winner/multipliers already applied). `syncModalControls` restores the toggles from the saved Winner/Atu/JocDublu/JokerClose and fills each box with `saved / multiplier - bonuses`, so `computeFinal` on an unchanged save gives back exactly the saved score. Old games have no Atu/Joc dublu/Joker info, so only the Winner +100 is taken out. Tests: open any game and Save without changes, scores unchanged; Winner on for a winnerless game adds +100 once; Joc dublu off halves the scores.

## Working style the owner prefers

- Ask clarifying questions before non-trivial features; the owner answers quickly.
- Keep the app a single static HTML file unless there's a strong reason; no build tooling.
- Mobile (Android phone, Chrome) and desktop must both work.
- After backend changes, remind the owner of the Apps Script "New version" redeploy step, and give exact click paths.
