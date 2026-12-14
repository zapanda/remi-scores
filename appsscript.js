const SHEET_NAME = 'Scores';
const PLAYERS = ['Ana', 'Cezi', 'Bogdan', 'Mihai'];

function doGet(e) {
  const action = e.parameter.action;
  if (action === 'getScores') return getScores();
  return ContentService.createTextOutput('Invalid action').setMimeType(ContentService.MimeType.TEXT);
}

function doPost(e) {
  const data = JSON.parse(e.postData.contents);
  if (data.action === 'addScore')    return addScore(data);
  if (data.action === 'updateScore') return updateScore(data);
  if (data.action === 'deleteScore') return deleteScore(data);
  return ContentService.createTextOutput('Invalid action').setMimeType(ContentService.MimeType.TEXT);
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

function addScore(data) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME);
  const row = [
    data.date,
    data.scores['Ana']    || 0,
    data.scores['Cezi']   || 0,
    data.scores['Bogdan'] || 0,
    data.scores['Mihai']  || 0,
    data.winner           || ''
  ];
  sheet.appendRow(row);
  return ContentService.createTextOutput(JSON.stringify({ success: true })).setMimeType(ContentService.MimeType.JSON);
}

function updateScore(data) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME);
  const rowIndex = data.rowIndex;
  sheet.getRange(rowIndex, 1).setValue(data.date);
  sheet.getRange(rowIndex, 2).setValue(data.scores['Ana']    || 0);
  sheet.getRange(rowIndex, 3).setValue(data.scores['Cezi']   || 0);
  sheet.getRange(rowIndex, 4).setValue(data.scores['Bogdan'] || 0);
  sheet.getRange(rowIndex, 5).setValue(data.scores['Mihai']  || 0);
  sheet.getRange(rowIndex, 6).setValue(data.winner           || '');
  return ContentService.createTextOutput(JSON.stringify({ success: true })).setMimeType(ContentService.MimeType.JSON);
}

function deleteScore(data) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME);
  sheet.deleteRow(data.rowIndex);
  return ContentService.createTextOutput(JSON.stringify({ success: true })).setMimeType(ContentService.MimeType.JSON);
}
