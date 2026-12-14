const SHEET_NAME = 'Scores';
const PLAYERS = ['Ana', 'Cezi', 'Bogdan', 'Mihai'];

function doGet(e) {
  const action = e.parameter.action;
  if (action === 'getScores') return getScores();
  if (action === 'getLive')   return getLive();
  return ContentService.createTextOutput('Invalid action').setMimeType(ContentService.MimeType.TEXT);
}

function doPost(e) {
  // One change at a time, so two phones saving together can't clash
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const data = JSON.parse(e.postData.contents);
    if (data.action === 'addScore')    return addScore(data);
    if (data.action === 'updateScore') return updateScore(data);
    if (data.action === 'deleteScore') return deleteScore(data);
    if (data.action === 'liveStart')   return liveStart(data);
    if (data.action === 'liveUpdate')  return liveUpdate(data);
    if (data.action === 'liveSetGame') return liveSetGame(data);
    if (data.action === 'liveFinish')  return liveFinish(data);
    if (data.action === 'liveCancel')  return liveCancel(data);
    return jsonOut({ success: false, error: 'invalid action' });
  } finally {
    lock.releaseLock();
  }
}

function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// Turns a cell value into the same text getScores sends to the page
function cellText(val, tz) {
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val)) {
    return Utilities.formatDate(val, tz, 'yyyy-MM-dd');
  }
  return String(val === null || val === undefined ? '' : val).trim();
}

// True if the sheet row still holds the game the page showed when the edit
// window was opened. If someone added or deleted a game since, the row
// numbers have shifted and we must not touch the wrong game.
function rowMatches(sheet, rowIndex, expected) {
  if (!expected) return true; // older page version: no check possible
  if (!rowIndex || rowIndex < 2 || rowIndex > sheet.getLastRow()) return false;
  const tz = Session.getScriptTimeZone();
  const lastCol = sheet.getLastColumn();
  const headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  const values  = sheet.getRange(rowIndex, 1, 1, lastCol).getValues()[0];
  return headers.every((h, j) => {
    if (!(h in expected)) return true;
    return cellText(values[j], tz) === cellText(expected[h], tz);
  });
}

function getScores() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME);
  const rows = sheet.getDataRange().getValues();
  const headers = rows[0];
  const tz = Session.getScriptTimeZone();
  const result = rows.slice(1).map((row, i) => {
    const obj = { _rowIndex: i + 2 };
    headers.forEach((h, j) => {
      const val = row[j];
      if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val)) {
        obj[h] = Utilities.formatDate(val, tz, 'yyyy-MM-dd');
      } else {
        obj[h] = val;
      }
    });
    return obj;
  });
  return ContentService.createTextOutput(JSON.stringify(result)).setMimeType(ContentService.MimeType.JSON);
}

// The values to save, keyed by column header. Columns are found by their
// header name, so the order of columns in the sheet does not matter.
// Atu / JocDublu / JokerClose are only saved if those headers exist.
function valuesByHeader(data) {
  const vals = {
    Date:       data.date,
    Winner:     data.winner     || '',
    Atu:        data.atu        || '',
    JocDublu:   data.jocDublu   ? 1 : '',
    JokerClose: data.jokerClose ? 1 : ''
  };
  PLAYERS.forEach(p => { vals[p] = data.scores[p] || 0; });
  return vals;
}

function sheetHeaders(sheet) {
  return sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(h => String(h).trim());
}

function appendGame(data) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME);
  const vals = valuesByHeader(data);
  const row = sheetHeaders(sheet).map(h => (h in vals ? vals[h] : ''));
  sheet.appendRow(row);
}

function addScore(data) {
  appendGame(data);
  return jsonOut({ success: true });
}

function updateScore(data) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME);
  const rowIndex = data.rowIndex;
  if (!rowMatches(sheet, rowIndex, data.expected)) return jsonOut({ success: false, error: 'changed' });
  const vals = valuesByHeader(data);
  sheetHeaders(sheet).forEach((h, j) => {
    if (h in vals) sheet.getRange(rowIndex, j + 1).setValue(vals[h]);
  });
  return jsonOut({ success: true });
}

function deleteScore(data) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME);
  if (!rowMatches(sheet, data.rowIndex, data.expected)) return jsonOut({ success: false, error: 'changed' });
  sheet.deleteRow(data.rowIndex);
  return jsonOut({ success: true });
}

// ─── LIVE GAME (each player on their own phone) ──────────────────────────────
// The game being counted right now is kept as one JSON value in Script
// Properties (not in the sheet). Every phone reads it every few seconds and
// writes only the player it is changing. doPost's lock makes the writes
// happen one at a time, so phones never overwrite each other.

const LIVE_KEY = 'liveGame';
const LAST_KEY = 'liveLast'; // what happened to the last live game (saved / cancelled, by whom)
const LIVE_FIELDS = ['entered', 'atu', 'winner', 'joker', 'counts', 'ready'];

function liveProps() { return PropertiesService.getScriptProperties(); }

function readLive() {
  const s = liveProps().getProperty(LIVE_KEY);
  return s ? JSON.parse(s) : null;
}

function writeLive(game) {
  if (game) liveProps().setProperty(LIVE_KEY, JSON.stringify(game));
  else liveProps().deleteProperty(LIVE_KEY);
}

function writeLast(info) {
  liveProps().setProperty(LAST_KEY, JSON.stringify(info));
}

function liveOut(game) {
  return jsonOut({ success: true, game: game });
}

function getLive() {
  const last = liveProps().getProperty(LAST_KEY);
  return jsonOut({ success: true, game: readLive(), last: last ? JSON.parse(last) : null });
}

function emptyLivePlayer() {
  return { entered: '', atu: false, winner: false, joker: false, counts: null, ready: false, by: '', at: 0 };
}

// Joins the game in progress, or starts a new one
function liveStart(data) {
  let game = readLive();
  if (!game) {
    game = { id: Utilities.getUuid(), version: 1, jocDublu: false, by: data.by || '', startedAt: Date.now(), players: {} };
    PLAYERS.forEach(p => { game.players[p] = emptyLivePlayer(); });
    writeLive(game);
  }
  return liveOut(game);
}

function liveUpdate(data) {
  const game = readLive();
  if (!game || game.id !== data.id) return jsonOut({ success: false, error: 'gone' });
  const player = data.player;
  if (PLAYERS.indexOf(player) < 0) return jsonOut({ success: false, error: 'invalid player' });
  const me = game.players[player];
  const fields = data.fields || {};
  LIVE_FIELDS.forEach(k => { if (k in fields) me[k] = fields[k]; });
  if (!me.winner) me.joker = false; // only the winner can close with a Joker/1
  me.by = data.by || '';
  me.at = Date.now();
  // Exactly one winner: the others lose it, and their score changes, so they are no longer "ready"
  if (me.winner) {
    PLAYERS.forEach(q => {
      const other = game.players[q];
      if (q !== player && other.winner) { other.winner = false; other.joker = false; other.ready = false; }
    });
  }
  game.version++;
  writeLive(game);
  return liveOut(game);
}

// Joc dublu changes everyone's score, so everyone has to confirm again
function liveSetGame(data) {
  const game = readLive();
  if (!game || game.id !== data.id) return jsonOut({ success: false, error: 'gone' });
  const on = !!data.jocDublu;
  if (game.jocDublu !== on) {
    game.jocDublu = on;
    PLAYERS.forEach(p => { game.players[p].ready = false; });
  }
  game.version++;
  writeLive(game);
  return liveOut(game);
}

// Saves the game to the sheet, once. If two phones press Save together, the
// second one finds no live game (or a newer version) and nothing is saved twice.
function liveFinish(data) {
  const game = readLive();
  if (!game || game.id !== data.id) return jsonOut({ success: false, error: 'gone' });
  if (game.version !== data.version) return jsonOut({ success: false, error: 'changed' });
  if (!PLAYERS.every(p => game.players[p].ready)) return jsonOut({ success: false, error: 'notready' });
  appendGame(data);
  writeLive(null);
  writeLast({ id: game.id, saved: true, by: data.by || '', at: Date.now() });
  return jsonOut({ success: true });
}

function liveCancel(data) {
  const game = readLive();
  if (game && game.id === data.id) {
    writeLive(null);
    writeLast({ id: game.id, cancelled: true, by: data.by || '', at: Date.now() });
  }
  return jsonOut({ success: true });
}
