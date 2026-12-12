export const DEFAULT_SHEET_URL = '';

export const CATEGORIES = [
  {
    id: '早餐',
    name: '早餐',
    color: '#D97706',
    bg: '#FEF3C7',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v2"/><path d="M5.6 6.6l1.4 1.4"/><path d="M18.4 6.6L17 8"/><path d="M4 14a8 8 0 0 1 16 0"/><path d="M2 18h20"/></svg>',
    defaults: ['蛋餅', '吐司', '三明治', '飯糰', '漢堡', '蘿蔔糕', '豆漿', '大冰奶']
  },
  {
    id: '午餐',
    name: '午餐',
    color: '#EA580C',
    bg: '#FFEDD5',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11h16a7 7 0 0 1-16 0Z"/><path d="M12 18v3"/><path d="M8 21h8"/><path d="M9 7V4"/><path d="M15 7V4"/></svg>',
    defaults: ['雞腿便當', '排骨便當', '乾麵', '牛肉麵', '水餃', '自助餐', '健康餐', '咖哩飯']
  },
  {
    id: '晚餐',
    name: '晚餐',
    color: '#4F46E5',
    bg: '#E0E7FF',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v7a3 3 0 0 0 6 0V3"/><path d="M6 3v18"/><path d="M18 3v18"/><path d="M15 8a3 3 0 0 1 3-5v9h-3Z"/></svg>',
    defaults: ['便當', '拉麵', '小火鍋', '滷味', '炒飯', '義大利麵', '麥當勞', '麵食']
  },
  {
    id: '宵夜',
    name: '宵夜',
    color: '#7C3AED',
    bg: '#EDE9FE',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z"/></svg>',
    defaults: ['鹹酥雞', '滷味', '永和豆漿', '泡麵', '串燒', '關東煮', '超商微波', '雞排']
  },
  {
    id: '飲料',
    name: '飲料',
    color: '#0D9488',
    bg: '#CCFBF1',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8h12l-1.5 12h-9L6 8Z"/><path d="M4 8h16"/><path d="M12 8l2-5h3"/></svg>',
    defaults: ['拿鐵', '美式咖啡', '珍奶', '無糖綠茶', '鮮奶茶', '手搖飲', '超商飲料', '氣泡水']
  },
  {
    id: '購物',
    name: '購物',
    color: '#059669',
    bg: '#D1FAE5',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8h12l1 12H5L6 8Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>',
    defaults: ['日用品', '全聯採買', '超商採買', '藥妝', '服飾', '文具', '零食', '生活雜貨']
  },
  {
    id: '網購',
    name: '網購',
    color: '#0284C7',
    bg: '#E0F2FE',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 4 7.5v9L12 21l8-4.5v-9L12 3Z"/><path d="M12 12 4 7.5"/><path d="M12 12l8-4.5"/><path d="M12 12v9"/></svg>',
    defaults: ['蝦皮', 'momo', 'PChome', '博客來', '淘寶', '外送平台', 'App訂閱', '3C配件']
  },
  {
    id: '帳單',
    name: '帳單',
    color: '#475569',
    bg: '#E2E8F0',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2V3Z"/><path d="M9 8h6"/><path d="M9 12h6"/><path d="M9 16h3"/></svg>',
    defaults: ['電費', '水費', '手機費', '網路費', '房租', '管理費', '瓦斯費', '停車月租']
  },
  {
    id: '信用卡',
    name: '信用卡',
    color: '#E11D48',
    bg: '#FFE4E6',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18"/><path d="M7 15h4"/></svg>',
    defaults: ['卡費繳款', '分期付款', '自動扣款', '年費', '刷卡消費', '海外刷卡']
  },
  {
    id: '醫療',
    name: '醫療',
    color: '#0891B2',
    bg: '#CFFAFE',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M12 8v8"/><path d="M8 12h8"/></svg>',
    defaults: ['掛號費', '藥局成藥', '牙醫', '保健品', '健檢', '口罩用品', '中醫']
  },
  {
    id: '其他',
    name: '其他',
    color: '#64748B',
    bg: '#F1F5F9',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="12" r="1.5" fill="currentColor"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/><circle cx="18" cy="12" r="1.5" fill="currentColor"/></svg>',
    defaults: ['悠遊卡加值', '停車費', '加油', '剪髮', '交通費', '紅包', '娛樂', '雜支']
  }
];

export const CATEGORY_MAP = Object.fromEntries(CATEGORIES.map((c) => [c.id, c]));

export function getTimeSlot(date = new Date()) {
  const mins = date.getHours() * 60 + date.getMinutes();
  if (mins >= 5 * 60 && mins < 10 * 60 + 30) {
    return {
      id: '早餐',
      label: '早餐時段',
      primaryCategories: ['早餐', '飲料'],
      defaultItems: [
        { item: '蛋餅', category: '早餐' },
        { item: '拿鐵', category: '飲料' },
        { item: '三明治', category: '早餐' },
        { item: '飯糰', category: '早餐' },
        { item: '美式咖啡', category: '飲料' },
        { item: '豆漿', category: '早餐' }
      ]
    };
  }
  if (mins >= 10 * 60 + 30 && mins < 14 * 60 + 30) {
    return {
      id: '午餐',
      label: '午餐時段',
      primaryCategories: ['午餐', '飲料'],
      defaultItems: [
        { item: '雞腿便當', category: '午餐' },
        { item: '自助餐', category: '午餐' },
        { item: '乾麵', category: '午餐' },
        { item: '無糖綠茶', category: '飲料' },
        { item: '牛肉麵', category: '午餐' },
        { item: '拿鐵', category: '飲料' }
      ]
    };
  }
  if (mins >= 14 * 60 + 30 && mins < 17 * 60) {
    return {
      id: '下午',
      label: '下午時段',
      primaryCategories: ['飲料', '購物', '其他'],
      defaultItems: [
        { item: '手搖飲', category: '飲料' },
        { item: '拿鐵', category: '飲料' },
        { item: '珍奶', category: '飲料' },
        { item: '超商採買', category: '購物' },
        { item: '零食', category: '購物' },
        { item: '美式咖啡', category: '飲料' }
      ]
    };
  }
  if (mins >= 17 * 60 && mins < 21 * 60) {
    return {
      id: '晚餐',
      label: '晚餐時段',
      primaryCategories: ['晚餐', '飲料', '購物'],
      defaultItems: [
        { item: '便當', category: '晚餐' },
        { item: '滷味', category: '晚餐' },
        { item: '拉麵', category: '晚餐' },
        { item: '小火鍋', category: '晚餐' },
        { item: '全聯採買', category: '購物' },
        { item: '手搖飲', category: '飲料' }
      ]
    };
  }
  return {
    id: '宵夜',
    label: '宵夜時段',
    primaryCategories: ['宵夜', '飲料', '網購'],
    defaultItems: [
      { item: '鹹酥雞', category: '宵夜' },
      { item: '滷味', category: '宵夜' },
      { item: '永和豆漿', category: '宵夜' },
      { item: '超商微波', category: '宵夜' },
      { item: '蝦皮', category: '網購' },
      { item: '泡麵', category: '宵夜' }
    ]
  };
}

export const APPS_SCRIPT_CODE = `/**
 * 極速記帳 Quick Expense — Google Apps Script 同步後端
 */
const SECRET_TOKEN = ''; // 選填：若要加密連線請填自訂密鑰，並同步填於 PWA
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
    if (!checkToken(params.token)) return jsonResponse({ ok: false, error: 'INVALID_TOKEN' });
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
      return jsonResponse({
        ok: true,
        spreadsheetName: ss.getName(),
        expenses: readExpenseRows(expSheet),
        places: readPlaceRows(placeSheet),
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
    if (!checkToken(payload.token)) return jsonResponse({ ok: false, error: 'INVALID_TOKEN' });
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    if ((payload.action || 'syncAll') === 'ping') {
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
      upsertedExpenses,
      upsertedPlaces,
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
    String(item.id || ''), String(item.date || ''), String(item.time || ''),
    String(item.timeSlot || ''), Number(item.amount || 0), String(item.category || '其他'),
    String(item.item || ''), String(item.placeName || ''),
    item.lat !== null && item.lat !== undefined && item.lat !== '' ? Number(item.lat) : '',
    item.lng !== null && item.lng !== undefined && item.lng !== '' ? Number(item.lng) : '',
    String(item.note || ''), String(item.updatedAt || new Date().toISOString()),
    String(item.status || 'active')
  ];
}

function placeToRow(place) {
  return [
    String(place.id || ''), String(place.name || ''),
    place.lat !== null && place.lat !== undefined && place.lat !== '' ? Number(place.lat) : '',
    place.lng !== null && place.lng !== undefined && place.lng !== '' ? Number(place.lng) : '',
    Number(place.radius || 150),
    String(place.topCategory || ''), String(place.topItem || ''),
    Number(place.count || 1), String(place.updatedAt || new Date().toISOString())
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
    sheet.getRange(lastRow + 1, 1, rowsToAppend.length, rowsToAppend[0].length).setValues(rowsToAppend);
  }
  return count;
}

function readExpenseRows(sheet) {
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];
  const values = sheet.getRange(2, 1, lastRow - 1, EXPENSE_HEADERS.length).getValues();
  const tz = Session.getScriptTimeZone() || 'Asia/Taipei';
  return values.filter((r) => String(r[0] || '').trim() !== '').map((r) => ({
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
  return values.filter((r) => String(r[0] || '').trim() !== '').map((r) => ({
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
}`;
