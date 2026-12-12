import { DEFAULT_SHEET_URL } from './constants.js';
import { haversineMeters } from './geo.js';

const KEYS = {
  expenses: 'qe_expenses_v1',
  places: 'qe_places_v1',
  settings: 'qe_settings_v1',
  geoCache: 'qe_geo_cache_v1',
  smartMemory: 'qe_smart_memory_v1'
};

const DEFAULT_SETTINGS = {
  theme: 'flat', // 'flat' (現代平面) | 'mono' (極簡黑白)
  autoGeoOnFirstDigit: true,
  haptic: true,
  syncUrl: '',
  syncToken: '',
  sheetUrl: DEFAULT_SHEET_URL,
  lastSyncAt: null,
  lastSyncSheetName: ''
};

function safeRead(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function safeWrite(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.warn('localStorage write failed:', err);
  }
}

export function generateId(prefix = 'exp') {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function formatLocalDate(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatLocalTime(date = new Date()) {
  const h = String(date.getHours()).padStart(2, '0');
  const m = String(date.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

export function getSettings() {
  return { ...DEFAULT_SETTINGS, ...safeRead(KEYS.settings, {}) };
}

export function saveSettings(patch) {
  const next = { ...getSettings(), ...patch };
  safeWrite(KEYS.settings, next);
  return next;
}

export function getAllExpenses() {
  const list = safeRead(KEYS.expenses, []);
  return Array.isArray(list) ? list : [];
}

export function getActiveExpenses() {
  return getAllExpenses()
    .filter((e) => e.status !== 'deleted')
    .sort((a, b) => {
      const ka = `${a.date} ${a.time} ${a.updatedAt || ''}`;
      const kb = `${b.date} ${b.time} ${b.updatedAt || ''}`;
      return kb.localeCompare(ka);
    });
}

export function getPendingExpenses() {
  return getAllExpenses().filter((e) => e.syncStatus !== 'synced');
}

export function saveExpenses(list) {
  safeWrite(KEYS.expenses, list);
}

export function addExpense(entry) {
  const now = new Date();
  const record = {
    id: entry.id || generateId('exp'),
    date: entry.date || formatLocalDate(now),
    time: entry.time || formatLocalTime(now),
    timeSlot: entry.timeSlot || '其他',
    amount: Number(entry.amount),
    category: entry.category || '其他',
    item: (entry.item || '').trim(),
    placeName: (entry.placeName || '').trim(),
    lat: entry.lat !== null && entry.lat !== undefined ? Number(entry.lat) : null,
    lng: entry.lng !== null && entry.lng !== undefined ? Number(entry.lng) : null,
    note: (entry.note || '').trim(),
    updatedAt: now.toISOString(),
    status: 'active',
    syncStatus: 'pending'
  };

  const list = getAllExpenses();
  list.unshift(record);
  saveExpenses(list);

  // Learn place automatically whenever placeName is present (with or without GPS)
  if (record.placeName) {
    learnPlaceFromExpense(record);
  }

  return record;
}

export function updateExpense(id, patch) {
  const list = getAllExpenses();
  const idx = list.findIndex((e) => e.id === id);
  if (idx === -1) return null;

  const updated = {
    ...list[idx],
    ...patch,
    updatedAt: new Date().toISOString(),
    syncStatus: 'pending'
  };
  list[idx] = updated;
  saveExpenses(list);

  if (updated.status !== 'deleted' && updated.placeName) {
    learnPlaceFromExpense(updated);
  }
  return updated;
}

export function softDeleteExpense(id) {
  return updateExpense(id, { status: 'deleted' });
}

export function restoreExpense(id) {
  return updateExpense(id, { status: 'active' });
}

export function markExpensesSynced(ids) {
  const idSet = new Set(ids);
  const list = getAllExpenses().map((e) =>
    idSet.has(e.id) ? { ...e, syncStatus: 'synced' } : e
  );
  saveExpenses(list);
}

export function getPlaces() {
  const list = safeRead(KEYS.places, []);
  return Array.isArray(list) ? list : [];
}

export function savePlaces(list) {
  safeWrite(KEYS.places, list);
}

export function getPendingPlaces() {
  return getPlaces().filter((p) => p.syncStatus !== 'synced');
}

export function markPlacesSynced(ids) {
  const idSet = new Set(ids);
  const list = getPlaces().map((p) =>
    idSet.has(p.id) ? { ...p, syncStatus: 'synced' } : p
  );
  savePlaces(list);
}

export function learnPlaceFromExpense(record) {
  const placeName = (record.placeName || '').trim();
  if (!placeName) return null;
  const hasCoords = record.lat !== null && record.lat !== undefined && record.lng !== null && record.lng !== undefined;
  const places = getPlaces();
  const radius = 150;

  let matchedIdx = -1;
  let bestDist = Infinity;

  if (hasCoords) {
    places.forEach((p, idx) => {
      if (p.lat === null || p.lat === undefined || p.lng === null || p.lng === undefined) return;
      const dist = haversineMeters(record.lat, record.lng, p.lat, p.lng);
      if (dist <= (p.radius || radius) && dist < bestDist) {
        bestDist = dist;
        matchedIdx = idx;
      }
    });
  }

  if (matchedIdx === -1) {
    const lower = placeName.toLowerCase();
    matchedIdx = places.findIndex((p) => (p.name || '').trim().toLowerCase() === lower);
  }

  const nowIso = new Date().toISOString();

  if (matchedIdx >= 0) {
    const existing = places[matchedIdx];
    const nextCount = (existing.count || 1) + 1;
    let nextLat = existing.lat;
    let nextLng = existing.lng;
    if (hasCoords) {
      if (existing.lat !== null && existing.lat !== undefined && existing.lng !== null && existing.lng !== undefined) {
        const w = Math.min(existing.count || 1, 10);
        nextLat = Number(((existing.lat * w + record.lat) / (w + 1)).toFixed(6));
        nextLng = Number(((existing.lng * w + record.lng) / (w + 1)).toFixed(6));
      } else {
        nextLat = Number(record.lat.toFixed(6));
        nextLng = Number(record.lng.toFixed(6));
      }
    }

    places[matchedIdx] = {
      ...existing,
      name: placeName || existing.name,
      lat: nextLat,
      lng: nextLng,
      topCategory: record.category || existing.topCategory,
      topItem: record.item || existing.topItem,
      count: nextCount,
      updatedAt: nowIso,
      syncStatus: 'pending'
    };
  } else {
    places.push({
      id: generateId('plc'),
      name: placeName,
      lat: hasCoords ? Number(record.lat.toFixed(6)) : null,
      lng: hasCoords ? Number(record.lng.toFixed(6)) : null,
      radius,
      topCategory: record.category,
      topItem: record.item || '',
      count: 1,
      updatedAt: nowIso,
      syncStatus: 'pending'
    });
  }

  savePlaces(places);
  return places;
}

export function renameOrSavePlace(lat, lng, name, category = '', item = '') {
  if (!name.trim()) return null;
  return learnPlaceFromExpense({
    lat: lat ?? null,
    lng: lng ?? null,
    placeName: name.trim(),
    category,
    item
  });
}

export function mergeRemoteData(remoteExpenses = [], remotePlaces = []) {
  const localExpMap = new Map(getAllExpenses().map((e) => [e.id, e]));
  let added = 0;
  let updated = 0;

  for (const r of remoteExpenses) {
    if (!r.id) continue;
    const local = localExpMap.get(r.id);
    if (!local) {
      localExpMap.set(r.id, { ...r, syncStatus: 'synced' });
      added++;
    } else {
      const rTime = new Date(r.updatedAt || 0).getTime();
      const lTime = new Date(local.updatedAt || 0).getTime();
      if (rTime > lTime) {
        localExpMap.set(r.id, { ...r, syncStatus: 'synced' });
        updated++;
      }
    }
  }
  saveExpenses(Array.from(localExpMap.values()));

  const localPlaceMap = new Map(getPlaces().map((p) => [p.id, p]));
  for (const rp of remotePlaces) {
    if (!rp.id) continue;
    const lp = localPlaceMap.get(rp.id);
    if (!lp || new Date(rp.updatedAt || 0).getTime() > new Date(lp.updatedAt || 0).getTime()) {
      localPlaceMap.set(rp.id, { ...rp, syncStatus: 'synced' });
    }
  }
  savePlaces(Array.from(localPlaceMap.values()));

  return { added, updated };
}

export function getGeoCache() {
  return safeRead(KEYS.geoCache, {});
}

export function setGeoCache(key, name) {
  const cache = getGeoCache();
  const keys = Object.keys(cache);
  if (keys.length > 120) {
    delete cache[keys[0]];
  }
  cache[key] = { name, savedAt: Date.now() };
  safeWrite(KEYS.geoCache, cache);
}

export function exportExpensesCSV() {
  const headers = ['ID', '日期', '時間', '時段', '金額', '分類', '品項', '地點', '緯度', '經度', '備註', '更新時間', '狀態'];
  const rows = getActiveExpenses().map((e) => [
    e.id, e.date, e.time, e.timeSlot, e.amount, e.category,
    e.item, e.placeName, e.lat ?? '', e.lng ?? '', e.note, e.updatedAt, e.status
  ]);
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))];
  return '\uFEFF' + lines.join('\n');
}

// =========================================================
// Smart Button Memory (Local-only: never mutates expenses or Google Sheets)
// =========================================================
export function makeSmartKey(category, item) {
  return `${String(category || '其他').trim()}::${String(item || '').trim().toLowerCase()}`;
}

export function getSmartMemory() {
  const raw = safeRead(KEYS.smartMemory, null);
  return {
    customItems: Array.isArray(raw?.customItems) ? raw.customItems : [],
    aliases: raw?.aliases && typeof raw.aliases === 'object' ? raw.aliases : {},
    hidden: raw?.hidden && typeof raw.hidden === 'object' ? raw.hidden : {}
  };
}

export function saveSmartMemory(memory) {
  const normalized = {
    customItems: Array.isArray(memory?.customItems) ? memory.customItems : [],
    aliases: memory?.aliases && typeof memory.aliases === 'object' ? memory.aliases : {},
    hidden: memory?.hidden && typeof memory.hidden === 'object' ? memory.hidden : {}
  };
  safeWrite(KEYS.smartMemory, normalized);
  return normalized;
}

export function resolveSmartItem(category, item, memory = getSmartMemory()) {
  const cleanCat = String(category || '其他').trim() || '其他';
  const cleanItem = String(item || '').trim();
  if (!cleanItem) return null;

  const rawKey = makeSmartKey(cleanCat, cleanItem);
  if (memory.hidden[rawKey]) return null;

  const alias = memory.aliases[rawKey];
  if (alias) {
    const targetCat = String(alias.category || cleanCat).trim() || cleanCat;
    const targetItem = String(alias.item || '').trim();
    if (!targetItem) return null;
    const targetKey = makeSmartKey(targetCat, targetItem);
    if (memory.hidden[targetKey]) return null;
    return {
      category: targetCat,
      item: targetItem,
      defaultAmount: alias.defaultAmount > 0 ? Number(alias.defaultAmount) : null,
      isRenamed: true,
      originalKey: rawKey
    };
  }

  return {
    category: cleanCat,
    item: cleanItem,
    defaultAmount: null,
    isRenamed: false,
    originalKey: rawKey
  };
}

export function addCustomSmartItem({ item, category = '其他', defaultAmount = null }) {
  const cleanItem = String(item || '').trim();
  if (!cleanItem) return null;
  const cleanCat = String(category || '其他').trim() || '其他';
  const amt =
    defaultAmount !== null && defaultAmount !== '' && !Number.isNaN(Number(defaultAmount)) && Number(defaultAmount) > 0
      ? Number(defaultAmount)
      : null;

  const memory = getSmartMemory();
  const prevMemory = JSON.parse(JSON.stringify(memory));
  const key = makeSmartKey(cleanCat, cleanItem);
  const now = new Date().toISOString();

  // Un-hide if user explicitly adds this item back
  delete memory.hidden[key];
  // Clear any outgoing alias from this exact key so the item appears under its own name
  delete memory.aliases[key];

  const existingIdx = memory.customItems.findIndex(
    (c) => makeSmartKey(c.category, c.item) === key
  );

  let entry;
  if (existingIdx >= 0) {
    entry = {
      ...memory.customItems[existingIdx],
      item: cleanItem,
      category: cleanCat,
      defaultAmount: amt,
      updatedAt: now
    };
    memory.customItems[existingIdx] = entry;
  } else {
    entry = {
      id: generateId('sm'),
      item: cleanItem,
      category: cleanCat,
      defaultAmount: amt,
      createdAt: now,
      updatedAt: now
    };
    memory.customItems.unshift(entry);
  }

  saveSmartMemory(memory);
  return { entry, memory, prevMemory };
}

export function renameSmartItem({
  oldCategory,
  oldItem,
  newCategory,
  newItem,
  defaultAmount = null,
  customId = null
}) {
  const cleanOldItem = String(oldItem || '').trim();
  const cleanNewItem = String(newItem || '').trim();
  if (!cleanOldItem || !cleanNewItem) return null;

  const cleanOldCat = String(oldCategory || '其他').trim() || '其他';
  const cleanNewCat = String(newCategory || cleanOldCat).trim() || cleanOldCat;
  const amt =
    defaultAmount !== null && defaultAmount !== '' && !Number.isNaN(Number(defaultAmount)) && Number(defaultAmount) > 0
      ? Number(defaultAmount)
      : null;

  const memory = getSmartMemory();
  const prevMemory = JSON.parse(JSON.stringify(memory));
  const oldKey = makeSmartKey(cleanOldCat, cleanOldItem);
  const newKey = makeSmartKey(cleanNewCat, cleanNewItem);
  const now = new Date().toISOString();

  delete memory.hidden[newKey];

  // Update matching custom item if present (and deduplicate if target already exists)
  const matchIdx = memory.customItems.findIndex(
    (c) => (customId && c.id === customId) || makeSmartKey(c.category, c.item) === oldKey
  );
  if (matchIdx >= 0) {
    const dupIdx = memory.customItems.findIndex(
      (c, i) => i !== matchIdx && makeSmartKey(c.category, c.item) === newKey
    );
    memory.customItems[matchIdx] = {
      ...memory.customItems[matchIdx],
      item: cleanNewItem,
      category: cleanNewCat,
      defaultAmount: amt,
      updatedAt: now
    };
    if (dupIdx >= 0) {
      memory.customItems.splice(dupIdx, 1);
    }
  }

  // Flatten any existing alias chains that previously pointed to oldKey
  for (const [srcKey, rule] of Object.entries(memory.aliases)) {
    const ruleTargetKey = makeSmartKey(rule.category, rule.item);
    if (ruleTargetKey === oldKey) {
      if (srcKey === newKey && amt === null) {
        delete memory.aliases[srcKey];
      } else {
        memory.aliases[srcKey] = {
          ...rule,
          item: cleanNewItem,
          category: cleanNewCat,
          defaultAmount: amt,
          updatedAt: now
        };
      }
    }
  }

  if (oldKey !== newKey) {
    delete memory.aliases[newKey];
    memory.aliases[oldKey] = {
      item: cleanNewItem,
      category: cleanNewCat,
      originalItem: cleanOldItem,
      originalCategory: cleanOldCat,
      defaultAmount: amt,
      updatedAt: now
    };
  } else if (matchIdx === -1) {
    // Same name & category for a learned/default item: store amount override if provided, else clean no-op alias
    if (amt !== null) {
      memory.aliases[oldKey] = {
        item: cleanNewItem,
        category: cleanNewCat,
        originalItem: cleanOldItem,
        originalCategory: cleanOldCat,
        defaultAmount: amt,
        updatedAt: now
      };
    } else if (memory.aliases[oldKey]) {
      delete memory.aliases[oldKey];
    }
  }

  saveSmartMemory(memory);
  return { memory, prevMemory };
}

export function deleteSmartItem({ category, item, customId = null }) {
  const cleanCat = String(category || '其他').trim() || '其他';
  const cleanItem = String(item || '').trim();
  if (!cleanItem) return null;

  const memory = getSmartMemory();
  const prevMemory = JSON.parse(JSON.stringify(memory));
  const targetKey = makeSmartKey(cleanCat, cleanItem);
  const now = new Date().toISOString();

  // Remove from customItems if present
  memory.customItems = memory.customItems.filter(
    (c) => !(customId && c.id === customId) && makeSmartKey(c.category, c.item) !== targetKey
  );

  // Also tombstone any original keys that were aliased to this item so old Sheet records never resurrect
  for (const [srcKey, rule] of Object.entries(memory.aliases)) {
    if (makeSmartKey(rule.category, rule.item) === targetKey) {
      const [fallbackCat, fallbackItem] = srcKey.split('::');
      memory.hidden[srcKey] = {
        category: rule.originalCategory || fallbackCat || '其他',
        item: rule.originalItem || fallbackItem || '',
        deletedAt: now
      };
      delete memory.aliases[srcKey];
    }
  }

  delete memory.aliases[targetKey];
  memory.hidden[targetKey] = {
    category: cleanCat,
    item: cleanItem,
    deletedAt: now
  };

  saveSmartMemory(memory);
  return { memory, prevMemory };
}

export function restoreHiddenSmartItem(hiddenKey) {
  const memory = getSmartMemory();
  if (!memory.hidden[hiddenKey]) return memory;
  delete memory.hidden[hiddenKey];
  return saveSmartMemory(memory);
}

