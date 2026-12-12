/**
 * 極速記帳 Quick Expense — Google Apps Script 同步後端
 *
 * 部署步驟：
 * 1. 開啟你的「極速記帳 Quick Expense」Google 試算表
 * 2. 點選上方選單：擴充功能 → Apps Script
 * 3. 將此檔案完整貼上並儲存
 * 4. 點選右上角「部署」→「新增部署作業」→ 類型選「網頁應用程式」
 *    - 執行身分：我
 *    - 誰可以存取：所有人
 * 5. 複製產生的「網頁應用程式網址」(https://script.google.com/macros/s/.../exec)
 * 6. 貼回極速記帳 PWA 的「同步設定」即可完成！
 */

const SECRET_TOKEN = ''; // 選填：若想加密連線，可填自訂密鑰並同步填在 PWA 設定中
const EXPENSE_SHEET = '記帳明細';
const PLACE_SHEET = '地點記憶';

const EXPENSE_HEADERS = [
  'ID', '日期', '時間', '時段', '金額', '分類',
  '品項', '地點', '緯度', '經度', '備註', '更新時間', '狀態'
];

const PLACE_HEADERS = [
  '地點ID', '地點名稱', '緯度', '經度', '半徑(m)',
  '常用分類', '常用品項', '使用次數', '最後更新'
];

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function checkToken(token) {
  if (!SECRET_TOKEN) return true;
  return String(token || '') === SECRET_TOKEN;
}

function ensureSheet(ss, name, headers) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
  } else if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function doGet(e) {
  try {
    const params = (e && e.parameter) || {};
    if (!checkToken(params.token)) {
      return jsonResponse({ ok: false, error: 'INVALID_TOKEN' });
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const action = params.action || 'ping';

    if (action === 'ping') {
      const expSheet = ensureSheet(ss, EXPENSE_SHEET, EXPENSE_HEADERS);
      return jsonResponse({
        ok: true,
        spreadsheetName: ss.getName(),
        spreadsheetUrl: ss.getUrl(),
        rowCount: Math.max(0, expSheet.getLastRow() - 1),
        serverTime: new Date().toISOString()
      });
    }

    if (action === 'pull') {
      const expSheet = ensureSheet(ss, EXPENSE_SHEET, EXPENSE_HEADERS);
      const placeSheet = ensureSheet(ss, PLACE_SHEET, PLACE_HEADERS);

      const expenses = readExpenseRows(expSheet);
      const places = readPlaceRows(placeSheet);

      return jsonResponse({
        ok: true,
        spreadsheetName: ss.getName(),
        expenses: expenses,
        places: places,
        serverTime: new Date().toISOString()
      });
    }

    return jsonResponse({ ok: false, error: 'UNKNOWN_ACTION' });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    const payload = JSON.parse(raw);

    if (!checkToken(payload.token)) {
      return jsonResponse({ ok: false, error: 'INVALID_TOKEN' });
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const action = payload.action || 'syncAll';

    if (action === 'ping') {
      const expSheet = ensureSheet(ss, EXPENSE_SHEET, EXPENSE_HEADERS);
      return jsonResponse({
        ok: true,
        spreadsheetName: ss.getName(),
        spreadsheetUrl: ss.getUrl(),
        rowCount: Math.max(0, expSheet.getLastRow() - 1),
        serverTime: new Date().toISOString()
      });
    }

    let upsertedExpenses = 0;
    let upsertedPlaces = 0;

    if (Array.isArray(payload.expenses) && payload.expenses.length > 0) {
      const expSheet = ensureSheet(ss, EXPENSE_SHEET, EXPENSE_HEADERS);
      upsertedExpenses = upsertRows(expSheet, payload.expenses, expenseToRow);
    }

    if (Array.isArray(payload.places) && payload.places.length > 0) {
      const placeSheet = ensureSheet(ss, PLACE_SHEET, PLACE_HEADERS);
      upsertedPlaces = upsertRows(placeSheet, payload.places, placeToRow);
    }

    return jsonResponse({
      ok: true,
      spreadsheetName: ss.getName(),
      upsertedExpenses: upsertedExpenses,
      upsertedPlaces: upsertedPlaces,
      serverTime: new Date().toISOString()
    });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}

function expenseToRow(item) {
  return [
    String(item.id || ''),
    String(item.date || ''),
    String(item.time || ''),
    String(item.timeSlot || ''),
    Number(item.amount || 0),
    String(item.category || '其他'),
    String(item.item || ''),
    String(item.placeName || ''),
    item.lat !== null && item.lat !== undefined && item.lat !== '' ? Number(item.lat) : '',
    item.lng !== null && item.lng !== undefined && item.lng !== '' ? Number(item.lng) : '',
    String(item.note || ''),
    String(item.updatedAt || new Date().toISOString()),
    String(item.status || 'active')
  ];
}

function placeToRow(place) {
  return [
    String(place.id || ''),
    String(place.name || ''),
    place.lat !== null && place.lat !== undefined && place.lat !== '' ? Number(place.lat) : '',
    place.lng !== null && place.lng !== undefined && place.lng !== '' ? Number(place.lng) : '',
    Number(place.radius || 150),
    String(place.topCategory || ''),
    String(place.topItem || ''),
    Number(place.count || 1),
    String(place.updatedAt || new Date().toISOString())
  ];
}

function upsertRows(sheet, items, mapper) {
  const lastRow = sheet.getLastRow();
  const idToRow = {};

  if (lastRow > 1) {
    const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (let i = 0; i < ids.length; i++) {
      const id = String(ids[i][0] || '');
      if (id) idToRow[id] = i + 2;
    }
  }

  const rowsToAppend = [];
  let count = 0;

  for (let i = 0; i < items.length; i++) {
    const row = mapper(items[i]);
    const id = row[0];
    if (!id) continue;

    if (idToRow[id]) {
      sheet.getRange(idToRow[id], 1, 1, row.length).setValues([row]);
    } else {
      rowsToAppend.push(row);
      idToRow[id] = lastRow + rowsToAppend.length;
    }
    count++;
  }

  if (rowsToAppend.length > 0) {
    sheet
      .getRange(lastRow + 1, 1, rowsToAppend.length, rowsToAppend[0].length)
      .setValues(rowsToAppend);
  }

  return count;
}

function readExpenseRows(sheet) {
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];
  const values = sheet.getRange(2, 1, lastRow - 1, EXPENSE_HEADERS.length).getValues();
  const tz = Session.getScriptTimeZone() || 'Asia/Taipei';

  return values
    .filter((r) => String(r[0] || '').trim() !== '')
    .map((r) => ({
      id: String(r[0]),
      date: r[1] instanceof Date ? Utilities.formatDate(r[1], tz, 'yyyy-MM-dd') : String(r[1] || ''),
      time: r[2] instanceof Date ? Utilities.formatDate(r[2], tz, 'HH:mm') : String(r[2] || ''),
      timeSlot: String(r[3] || ''),
      amount: Number(r[4] || 0),
      category: String(r[5] || '其他'),
      item: String(r[6] || ''),
      placeName: String(r[7] || ''),
      lat: r[8] === '' || r[8] === null ? null : Number(r[8]),
      lng: r[9] === '' || r[9] === null ? null : Number(r[9]),
      note: String(r[10] || ''),
      updatedAt: r[11] instanceof Date ? r[11].toISOString() : String(r[11] || ''),
      status: String(r[12] || 'active')
    }));
}

function readPlaceRows(sheet) {
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];
  const values = sheet.getRange(2, 1, lastRow - 1, PLACE_HEADERS.length).getValues();

  return values
    .filter((r) => String(r[0] || '').trim() !== '')
    .map((r) => ({
      id: String(r[0]),
      name: String(r[1] || ''),
      lat: Number(r[2] || 0),
      lng: Number(r[3] || 0),
      radius: Number(r[4] || 150),
      topCategory: String(r[5] || ''),
      topItem: String(r[6] || ''),
      count: Number(r[7] || 1),
      updatedAt: r[8] instanceof Date ? r[8].toISOString() : String(r[8] || '')
    }));
}
