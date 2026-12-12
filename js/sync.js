import {
  getPendingExpenses,
  getPendingPlaces,
  getSettings,
  saveSettings,
  markExpensesSynced,
  markPlacesSynced,
  mergeRemoteData
} from './store.js';

function cleanUrl(url) {
  return (url || '').trim();
}

export async function testSyncConnection(url, token = '') {
  const endpoint = cleanUrl(url);
  if (!endpoint) throw new Error('請先填入 Google Apps Script 網頁應用程式網址');

  const query = new URL(endpoint);
  query.searchParams.set('action', 'ping');
  if (token) query.searchParams.set('token', token);

  const res = await fetch(query.toString(), {
    method: 'GET',
    redirect: 'follow'
  });

  if (!res.ok) {
    throw new Error(`連線失敗 (HTTP ${res.status})`);
  }

  const data = await res.json();
  if (!data.ok) {
    throw new Error(data.error === 'INVALID_TOKEN' ? '密鑰驗證失敗，請檢查 Token' : data.error || '同步端點回傳錯誤');
  }

  const current = getSettings();
  saveSettings({
    syncUrl: endpoint,
    syncToken: token,
    sheetUrl: data.spreadsheetUrl || current.sheetUrl || '',
    lastSyncSheetName: data.spreadsheetName || ''
  });

  return data;
}

export async function pushPendingToSheet({ silent = false } = {}) {
  const settings = getSettings();
  const endpoint = cleanUrl(settings.syncUrl);
  if (!endpoint) {
    if (silent) return { skipped: true, reason: 'NO_URL' };
    throw new Error('尚未設定 Google 試算表同步網址');
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    if (silent) return { skipped: true, reason: 'OFFLINE' };
    throw new Error('目前處於離線狀態，已保留於待同步佇列');
  }

  const expenses = getPendingExpenses();
  const places = getPendingPlaces();

  if (expenses.length === 0 && places.length === 0) {
    return { ok: true, upsertedExpenses: 0, upsertedPlaces: 0, alreadySynced: true };
  }

  // Use text/plain to prevent CORS preflight against Apps Script Web App
  const res = await fetch(endpoint, {
    method: 'POST',
    redirect: 'follow',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      action: 'syncAll',
      token: settings.syncToken || '',
      expenses,
      places
    })
  });

  if (!res.ok) {
    throw new Error(`同步上傳失敗 (HTTP ${res.status})`);
  }

  const data = await res.json();
  if (!data.ok) {
    throw new Error(data.error === 'INVALID_TOKEN' ? '密鑰驗證失敗' : data.error || '試算表寫入失敗');
  }

  markExpensesSynced(expenses.map((e) => e.id));
  markPlacesSynced(places.map((p) => p.id));

  saveSettings({
    lastSyncAt: new Date().toISOString(),
    lastSyncSheetName: data.spreadsheetName || settings.lastSyncSheetName
  });

  return data;
}

export async function pullFromSheet() {
  const settings = getSettings();
  const endpoint = cleanUrl(settings.syncUrl);
  if (!endpoint) throw new Error('尚未設定 Google 試算表同步網址');

  const query = new URL(endpoint);
  query.searchParams.set('action', 'pull');
  if (settings.syncToken) query.searchParams.set('token', settings.syncToken);

  const res = await fetch(query.toString(), {
    method: 'GET',
    redirect: 'follow'
  });

  if (!res.ok) {
    throw new Error(`拉取資料失敗 (HTTP ${res.status})`);
  }

  const data = await res.json();
  if (!data.ok) {
    throw new Error(data.error === 'INVALID_TOKEN' ? '密鑰驗證失敗' : data.error || '讀取試算表失敗');
  }

  const merged = mergeRemoteData(data.expenses || [], data.places || []);
  saveSettings({
    lastSyncAt: new Date().toISOString(),
    lastSyncSheetName: data.spreadsheetName || settings.lastSyncSheetName
  });

  return {
    ...merged,
    totalRemote: (data.expenses || []).length,
    spreadsheetName: data.spreadsheetName || ''
  };
}
