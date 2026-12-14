const SHEET_NAME = 'Scores';
const PLAYERS = ['Ana', 'Cezi', 'Bogdan', 'Mihai'];

function doGet(e) {
  const action = e.parameter.action;
  if (action === 'getScores') return getScores();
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

function addScore(data) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME);
  const vals = valuesByHeader(data);
  const row = sheetHeaders(sheet).map(h => (h in vals ? vals[h] : ''));
  sheet.appendRow(row);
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
