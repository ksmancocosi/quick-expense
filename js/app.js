import {
  CATEGORIES,
  CATEGORY_MAP,
  APPS_SCRIPT_CODE,
  DEFAULT_SHEET_URL,
  getTimeSlot
} from './constants.js';
import {
  getSettings,
  saveSettings,
  getActiveExpenses,
  getPendingExpenses,
  addExpense,
  updateExpense,
  softDeleteExpense,
  restoreExpense,
  getPlaces,
  savePlaces,
  renameOrSavePlace,
  formatLocalDate,
  formatLocalTime,
  exportExpensesCSV,
  getSmartMemory,
  saveSmartMemory,
  addCustomSmartItem,
  renameSmartItem,
  deleteSmartItem,
  restoreHiddenSmartItem
} from './store.js';
import { locateNow } from './geo.js';
import { predictSuggestions, buildSmartMemoryCatalog } from './predictor.js';
import { testSyncConnection, pushPendingToSheet, pullFromSheet } from './sync.js';

// =========================================================
// State
// =========================================================
const state = {
  view: 'entry',
  expr: '',
  manualCategory: null, // null = auto-guessed
  selectedCategory: '早餐',
  selectedItem: '',
  note: '',
  geoTriggeredThisEntry: false,
  geoStatus: 'idle', // 'idle' | 'locating' | 'located' | 'error'
  location: null, // { lat, lng, accuracy, placeName, matchedPlace, distance }
  historyFilterCategory: '全部',
  historySearch: '',
  statsMonth: formatLocalDate().slice(0, 7),
  syncing: false,
  toastTimer: null,
  lastPredictions: null,
  smartMemoryTab: 'remembered',
  editingSmartItem: null
};

// =========================================================
// DOM References
// =========================================================
const $ = (id) => document.getElementById(id);

const els = {
  metaTheme: $('meta-theme-color'),
  todayPill: $('today-total-pill'),
  btnOpenSync: $('btn-open-sync'),
  btnOpenSettings: $('btn-open-settings'),
  syncDot: $('sync-dot'),
  syncStatusLabel: $('sync-status-label'),
  btnToggleTheme: $('btn-toggle-theme'),
  themeToggleLabel: $('theme-toggle-label'),

  btnLocation: $('btn-location'),
  locText: $('loc-text'),
  slotBadge: $('slot-badge'),
  amountDisplay: $('amount-display'),
  exprPreview: $('expr-preview'),
  itemInput: $('item-input'),
  btnClearItem: $('btn-clear-item'),
  btnNoteToggle: $('btn-note-toggle'),
  noteRow: $('note-row'),
  noteInput: $('note-input'),
  predictReason: $('predict-reason'),
  predictStrip: $('predict-strip'),
  btnEditSmartMemory: $('btn-edit-smart-memory'),
  categoryGrid: $('category-grid'),
  keypad: $('keypad'),

  historyMonthTotal: $('history-month-total'),
  historyCountLabel: $('history-count-label'),
  btnQuickSync: $('btn-quick-sync'),
  historySearch: $('history-search'),
  historyFilters: $('history-category-filters'),
  historyList: $('history-list'),

  btnPrevMonth: $('btn-prev-month'),
  btnNextMonth: $('btn-next-month'),
  statsMonthLabel: $('stats-month-label'),
  statsTotal: $('stats-total'),
  statsCount: $('stats-count'),
  statsDaily: $('stats-daily'),
  statsBars: $('stats-bars'),
  placesCount: $('places-count'),
  placesList: $('places-list'),

  // Modals
  modalSync: $('modal-sync'),
  settingsSheetBody: $('settings-sheet-body'),
  smartMemoryCard: $('smart-memory-card'),
  syncSheetCard: $('sync-sheet-card'),
  prefAutoGeo: $('pref-auto-geo'),
  prefHaptic: $('pref-haptic'),
  smartMemoryCount: $('smart-memory-count'),
  smartAddForm: $('smart-add-form'),
  smartAddCategory: $('smart-add-category'),
  smartAddItem: $('smart-add-item'),
  smartAddAmount: $('smart-add-amount'),
  smartTabRemembered: $('smart-tab-remembered'),
  smartTabDefaults: $('smart-tab-defaults'),
  smartMemoryList: $('smart-memory-list'),
  smartHiddenDetails: $('smart-hidden-details'),
  smartHiddenSummary: $('smart-hidden-summary'),
  smartHiddenList: $('smart-hidden-list'),
  linkOpenSheet: $('link-open-sheet'),
  btnCopyScript: $('btn-copy-script'),
  inputSyncUrl: $('input-sync-url'),
  inputSyncToken: $('input-sync-token'),
  syncDetailStatus: $('sync-detail-status'),
  btnTestSync: $('btn-test-sync'),
  btnPushSync: $('btn-push-sync'),
  btnPullSync: $('btn-pull-sync'),
  btnExportCsv: $('btn-export-csv'),
  btnExportJson: $('btn-export-json'),

  modalLocation: $('modal-location'),
  locModalCoords: $('loc-modal-coords'),
  btnRelocate: $('btn-relocate'),
  btnClearLoc: $('btn-clear-loc'),
  inputPlaceName: $('input-place-name'),
  btnApplyPlace: $('btn-apply-place'),
  savedPlacesPicker: $('saved-places-picker'),

  modalEdit: $('modal-edit'),
  editId: $('edit-id'),
  editAmount: $('edit-amount'),
  editCategory: $('edit-category'),
  editItem: $('edit-item'),
  editDate: $('edit-date'),
  editTime: $('edit-time'),
  editPlace: $('edit-place'),
  editNote: $('edit-note'),
  btnDeleteExpense: $('btn-delete-expense'),
  btnSaveEdit: $('btn-save-edit'),

  modalSmartItem: $('modal-smart-item'),
  smartEditItem: $('smart-edit-item'),
  smartEditCategory: $('smart-edit-category'),
  smartEditAmount: $('smart-edit-amount'),
  btnSmartEditDelete: $('btn-smart-edit-delete'),
  btnSmartEditSave: $('btn-smart-edit-save'),

  toast: $('toast'),
  toastMsg: $('toast-msg'),
  toastAction: $('toast-action')
};

// =========================================================
// Utilities
// =========================================================
function vibrate(ms = 8) {
  const { haptic } = getSettings();
  if (haptic && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    navigator.vibrate(ms);
  }
}

function formatMoney(n) {
  const num = Number(n || 0);
  if (Number.isInteger(num)) return num.toLocaleString('zh-TW');
  return num.toLocaleString('zh-TW', { maximumFractionDigits: 2 });
}

function evalExpression(expr) {
  if (!expr) return 0;
  const cleaned = expr.replace(/[^0-9.+\-]/g, '').replace(/[+\-.]+$/, '');
  if (!cleaned) return 0;
  const tokens = cleaned.match(/[+\-]?[0-9]*\.?[0-9]+/g);
  if (!tokens) return 0;
  let total = 0;
  for (const t of tokens) {
    const val = parseFloat(t);
    if (!Number.isNaN(val)) total += val;
  }
  return Math.max(0, Math.round(total * 100) / 100);
}

function showToast(message, actionLabel = null, onAction = null) {
  if (state.toastTimer) clearTimeout(state.toastTimer);
  els.toastMsg.textContent = message;
  if (actionLabel && onAction) {
    els.toastAction.textContent = actionLabel;
    els.toastAction.hidden = false;
    els.toastAction.onclick = () => {
      onAction();
      els.toast.hidden = true;
    };
  } else {
    els.toastAction.hidden = true;
    els.toastAction.onclick = null;
  }
  els.toast.hidden = false;
  state.toastTimer = setTimeout(() => {
    els.toast.hidden = true;
  }, 3600);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// =========================================================
// Theme Handling (現代平面 / 極簡黑白)
// =========================================================
function applyTheme(theme) {
  const mode = theme === 'mono' ? 'mono' : 'flat';
  document.documentElement.setAttribute('data-theme', mode);
  els.themeToggleLabel.textContent = mode === 'mono' ? '極簡黑白' : '現代平面';
  if (els.metaTheme) {
    els.metaTheme.setAttribute('content', mode === 'mono' ? '#FFFFFF' : '#F5F7FA');
  }
  saveSettings({ theme: mode });
}

// =========================================================
// Geolocation: Auto-Locate on First Digit Press
// =========================================================
async function triggerLocation({ manual = false } = {}) {
  if (state.geoStatus === 'locating') return;
  state.geoTriggeredThisEntry = true;
  state.geoStatus = 'locating';
  renderLocationChip();

  try {
    const result = await locateNow({
      onQuickFix: (quick) => {
        state.location = quick;
        state.geoStatus = 'located';
        renderLocationChip();
        refreshPredictions();
      }
    });
    state.location = result;
    state.geoStatus = 'located';
    renderLocationChip();
    refreshPredictions();
    if (manual) {
      showToast(`已定位：${result.placeName}`);
    }
  } catch (err) {
    if (state.location && state.location.placeName) {
      state.geoStatus = 'located';
    } else {
      state.geoStatus = 'error';
    }
    renderLocationChip();
    if (manual) {
      const msg =
        err && err.code === 1
          ? '請允許瀏覽器存取位置權限'
          : '定位暫時無法取得，可點地點手動輸入';
      showToast(msg);
    }
  }
}

function renderLocationChip() {
  const { autoGeoOnFirstDigit } = getSettings();
  els.btnLocation.setAttribute('data-status', state.geoStatus);

  if (state.geoStatus === 'locating') {
    els.locText.textContent = '正在自動定位…';
  } else if (state.geoStatus === 'located' && state.location) {
    const distTag =
      state.location.distance !== null && state.location.distance !== undefined
        ? ` · ${state.location.distance}m`
        : '';
    els.locText.textContent = `${state.location.placeName}${distTag}`;
  } else if (state.geoStatus === 'error') {
    els.locText.textContent = '未定位 · 點此輸入地點';
  } else {
    els.locText.textContent = autoGeoOnFirstDigit
      ? '按第一個數字自動定位'
      : '點此定位或選地點';
  }
}

// =========================================================
// Smart Predictor & Entry Rendering
// =========================================================
function refreshPredictions() {
  const now = new Date();
  const amount = evalExpression(state.expr);
  const result = predictSuggestions({
    expenses: getActiveExpenses(),
    places: getPlaces(),
    location: state.location,
    now,
    amount,
    manualCategory: state.manualCategory
  });

  state.lastPredictions = result;

  // Update time slot badge
  els.slotBadge.textContent = `${result.timeSlot.label} · ${formatLocalTime(now)}`;

  // If user has NOT manually picked a category, auto-select top predicted category
  if (!state.manualCategory) {
    state.selectedCategory = result.topCategory;
  }

  // Show prediction reason
  if (state.location && state.geoStatus === 'located') {
    els.predictReason.textContent = `${result.autoCategoryReason}（${state.location.placeName}）`;
  } else {
    els.predictReason.textContent = result.autoCategoryReason;
  }

  renderPredictions(result.suggestions);
  renderCategoryGrid();
}

function renderPredictions(suggestions) {
  els.predictStrip.innerHTML = '';

  if (suggestions.length === 0) {
    const emptyBtn = document.createElement('button');
    emptyBtn.type = 'button';
    emptyBtn.className = 'guess-chip';
    emptyBtn.textContent = '+ 新增常用項目';
    emptyBtn.addEventListener('click', () => openSyncModal({ focusSection: 'smart' }));
    els.predictStrip.appendChild(emptyBtn);
    return;
  }

  suggestions.forEach((sug, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    const isSelected =
      state.selectedItem === sug.item && state.selectedCategory === sug.category;
    btn.className = `guess-chip${idx === 0 ? ' top-guess' : ''}${isSelected ? ' selected' : ''}`;

    const prefix = idx === 0 ? '✦ ' : '';
    const priceHint = sug.avgAmount ? ` $${sug.avgAmount}` : '';
    const catTag = sug.category !== state.selectedCategory ? ` · ${sug.category}` : '';
    btn.innerHTML = `<span>${prefix}${escapeHtml(sug.item)}</span><span class="guess-meta">${escapeHtml(
      catTag + priceHint
    )}</span>`;

    // Long-press to edit/remove this smart chip (Android-safe: prevents contextmenu & text selection)
    let pressTimer = null;
    let longPressed = false;
    let startX = 0;
    let startY = 0;

    const cancelPress = () => {
      if (pressTimer) {
        clearTimeout(pressTimer);
        pressTimer = null;
      }
      btn.classList.remove('pressing');
    };

    btn.addEventListener('contextmenu', (e) => {
      e.preventDefault();
    });

    btn.addEventListener('pointerdown', (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      longPressed = false;
      startX = e.clientX;
      startY = e.clientY;
      btn.classList.add('pressing');
      pressTimer = setTimeout(() => {
        pressTimer = null;
        longPressed = true;
        btn.classList.remove('pressing');
        vibrate(18);
        openSmartItemModal(sug);
      }, 480);
    });

    btn.addEventListener('pointermove', (e) => {
      if (!pressTimer) return;
      if (Math.hypot(e.clientX - startX, e.clientY - startY) > 10) {
        cancelPress();
      }
    });

    btn.addEventListener('pointerup', cancelPress);
    btn.addEventListener('pointercancel', cancelPress);
    btn.addEventListener('pointerleave', cancelPress);

    btn.addEventListener('click', (e) => {
      if (longPressed) {
        longPressed = false;
        e.preventDefault();
        return;
      }
      vibrate(8);
      state.selectedItem = sug.item;
      state.selectedCategory = sug.category;
      state.manualCategory = sug.category;
      els.itemInput.value = sug.item;
      els.btnClearItem.hidden = false;
      if (sug.defaultAmount && !state.expr) {
        state.expr = String(sug.defaultAmount);
        renderAmount();
      }
      refreshPredictions();
    });
    els.predictStrip.appendChild(btn);
  });
}

function renderCategoryGrid() {
  els.categoryGrid.innerHTML = '';
  CATEGORIES.forEach((cat) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    const isSelected = state.selectedCategory === cat.id;
    btn.className = `cat-btn${isSelected ? ' selected' : ''}`;
    btn.style.setProperty('--cat-color', cat.color);
    btn.style.setProperty('--cat-bg', cat.bg);
    btn.setAttribute('role', 'radio');
    btn.setAttribute('aria-checked', String(isSelected));
    btn.innerHTML = `${cat.icon}<span>${cat.name}</span>${
      isSelected && !state.manualCategory ? '<span class="cat-auto-dot" title="智慧猜測分類"></span>' : ''
    }`;

    btn.addEventListener('click', () => {
      vibrate(8);
      state.manualCategory = cat.id;
      state.selectedCategory = cat.id;
      refreshPredictions();
    });
    els.categoryGrid.appendChild(btn);
  });
}

function renderAmount() {
  if (!state.expr) {
    els.amountDisplay.textContent = '0';
    els.amountDisplay.setAttribute('data-empty', 'true');
    els.exprPreview.hidden = true;
    return;
  }

  els.amountDisplay.textContent = state.expr;
  els.amountDisplay.setAttribute('data-empty', 'false');

  if (/[+\-]/.test(state.expr)) {
    const val = evalExpression(state.expr);
    els.exprPreview.textContent = `= $${formatMoney(val)}`;
    els.exprPreview.hidden = false;
  } else {
    els.exprPreview.hidden = true;
  }
}

function renderTopSummary() {
  const today = formatLocalDate();
  const active = getActiveExpenses();
  const todaySum = active
    .filter((e) => e.date === today)
    .reduce((acc, e) => acc + Number(e.amount || 0), 0);
  els.todayPill.textContent = `今日 $${formatMoney(todaySum)}`;

  const settings = getSettings();
  const pendingCount = getPendingExpenses().length;

  if (state.syncing) {
    els.syncDot.setAttribute('data-state', 'syncing');
    els.syncStatusLabel.textContent = '同步中…';
  } else if (!settings.syncUrl) {
    els.syncDot.setAttribute('data-state', 'idle');
    els.syncStatusLabel.textContent = pendingCount > 0 ? `未連結(${pendingCount})` : '連結試算表';
  } else if (pendingCount > 0) {
    els.syncDot.setAttribute('data-state', 'pending');
    els.syncStatusLabel.textContent = `待同步 ${pendingCount}`;
  } else {
    els.syncDot.setAttribute('data-state', 'synced');
    els.syncStatusLabel.textContent = '已同步';
  }
}

// =========================================================
// Keypad Handling & First-Digit Auto-Geolocation
// =========================================================
function handleKeyInput(key) {
  const isDigit = /^[0-9]+$/.test(key);
  const wasEmpty = state.expr === '';

  if (key === 'submit') {
    submitCurrentExpense();
    return;
  }

  vibrate(8);

  if (key === 'backspace') {
    state.expr = state.expr.slice(0, -1);
    renderAmount();
    refreshPredictions();
    return;
  }

  // Trigger automatic geolocation on the VERY FIRST DIGIT pressed!
  if (isDigit && wasEmpty && !state.geoTriggeredThisEntry) {
    const { autoGeoOnFirstDigit } = getSettings();
    if (autoGeoOnFirstDigit) {
      triggerLocation({ manual: false });
    }
  }

  if (key === '+' || key === '-') {
    if (!state.expr) return;
    if (/[+\-.]$/.test(state.expr)) {
      state.expr = state.expr.slice(0, -1) + key;
    } else {
      state.expr += key;
    }
  } else if (key === '.') {
    const lastSegment = state.expr.split(/[+\-]/).pop() || '';
    if (lastSegment.includes('.')) return;
    state.expr += lastSegment === '' ? '0.' : '.';
  } else if (isDigit) {
    if (state.expr.length >= 14) return;
    if (state.expr === '0') {
      state.expr = key === '00' ? '0' : key;
    } else if (wasEmpty && key === '00') {
      state.expr = '0';
    } else {
      state.expr += key;
    }
  }

  renderAmount();
  // Re-score predictions as price develops (e.g. typing 65 boosts ~65元 items)
  refreshPredictions();
}

async function submitCurrentExpense() {
  const amount = evalExpression(state.expr);
  if (amount <= 0) {
    vibrate(25);
    showToast('請先輸入金額');
    return;
  }

  vibrate(18);

  const now = new Date();
  const slot = getTimeSlot(now);
  const itemText = els.itemInput.value.trim();
  const noteText = els.noteInput.value.trim();

  const saved = addExpense({
    date: formatLocalDate(now),
    time: formatLocalTime(now),
    timeSlot: slot.id,
    amount,
    category: state.selectedCategory,
    item: itemText,
    placeName: state.location?.placeName || '',
    lat: state.location?.lat ?? null,
    lng: state.location?.lng ?? null,
    note: noteText
  });

  // Reset entry form for instant next entry
  state.expr = '';
  state.manualCategory = null;
  state.selectedItem = '';
  state.geoTriggeredThisEntry = false;
  els.itemInput.value = '';
  els.noteInput.value = '';
  els.noteRow.hidden = true;
  els.btnNoteToggle.classList.remove('active');
  els.btnClearItem.hidden = true;

  renderAmount();
  renderTopSummary();
  refreshPredictions();

  const label = saved.item ? `${saved.category} · ${saved.item}` : saved.category;
  showToast(`已記下 ${label} $${formatMoney(saved.amount)}`, '復原', () => {
    softDeleteExpense(saved.id);
    renderTopSummary();
    refreshPredictions();
    if (state.view === 'history') renderHistory();
    if (state.view === 'stats') renderStats();
    showToast('已復原該筆紀錄');
  });

  // Auto background sync if configured & online
  autoBackgroundSync();
}

async function autoBackgroundSync() {
  const settings = getSettings();
  if (!settings.syncUrl || state.syncing) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

  state.syncing = true;
  renderTopSummary();
  try {
    await pushPendingToSheet({ silent: true });
  } catch (err) {
    console.warn('Background sync skipped:', err);
  } finally {
    state.syncing = false;
    renderTopSummary();
    if (state.view === 'history') renderHistory();
  }
}

// =========================================================
// VIEW 2: History
// =========================================================
function renderHistory() {
  const active = getActiveExpenses();
  const thisMonth = formatLocalDate().slice(0, 7);
  const monthSum = active
    .filter((e) => e.date.startsWith(thisMonth))
    .reduce((acc, e) => acc + Number(e.amount || 0), 0);

  els.historyMonthTotal.textContent = `$${formatMoney(monthSum)}`;

  // Filter chips
  els.historyFilters.innerHTML = '';
  ['全部', ...CATEGORIES.map((c) => c.id)].forEach((catId) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `filter-chip${state.historyFilterCategory === catId ? ' active' : ''}`;
    btn.textContent = catId;
    btn.addEventListener('click', () => {
      state.historyFilterCategory = catId;
      renderHistory();
    });
    els.historyFilters.appendChild(btn);
  });

  const q = state.historySearch.trim().toLowerCase();
  const filtered = active.filter((e) => {
    if (state.historyFilterCategory !== '全部' && e.category !== state.historyFilterCategory) {
      return false;
    }
    if (q) {
      const hay = `${e.item} ${e.category} ${e.placeName} ${e.note}`.toLowerCase();
      return hay.includes(q);
    }
    return true;
  });

  els.historyCountLabel.textContent = `${filtered.length} 筆紀錄`;

  if (filtered.length === 0) {
    els.historyList.innerHTML =
      '<div class="empty-state">尚無符合條件的消費紀錄，切回「記帳」按數字即可秒速開記！</div>';
    return;
  }

  // Group by date
  const groups = new Map();
  for (const exp of filtered) {
    if (!groups.has(exp.date)) groups.set(exp.date, []);
    groups.get(exp.date).push(exp);
  }

  const today = formatLocalDate();
  els.historyList.innerHTML = '';

  for (const [date, items] of groups.entries()) {
    const daySum = items.reduce((s, e) => s + Number(e.amount || 0), 0);
    const groupEl = document.createElement('div');
    groupEl.className = 'day-group';

    const dateLabel = date === today ? `今天 · ${date}` : date;
    groupEl.innerHTML = `
      <div class="day-header">
        <span>${escapeHtml(dateLabel)}</span>
        <span class="day-total">$${formatMoney(daySum)}</span>
      </div>
    `;

    for (const exp of items) {
      const cat = CATEGORY_MAP[exp.category] || CATEGORY_MAP['其他'];
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'expense-item';
      row.style.setProperty('--cat-color', cat.color);
      row.style.setProperty('--cat-bg', cat.bg);

      const title = exp.item ? `${exp.item}` : exp.category;
      const metaParts = [exp.category, exp.time];
      if (exp.placeName) metaParts.push(`📍${exp.placeName}`);
      if (exp.note) metaParts.push(exp.note);

      const syncBadge =
        exp.syncStatus === 'synced'
          ? '<span class="row-sync-badge synced">✓ 已同步</span>'
          : '<span class="row-sync-badge pending">● 待同步</span>';

      row.innerHTML = `
        <div class="expense-icon">${cat.icon}</div>
        <div class="expense-body">
          <div class="expense-title">${escapeHtml(title)}</div>
          <div class="expense-sub">${escapeHtml(metaParts.join(' · '))}</div>
        </div>
        <div class="expense-right">
          <div class="expense-amount">$${formatMoney(exp.amount)}</div>
          ${syncBadge}
        </div>
      `;

      row.addEventListener('click', () => openEditModal(exp));
      groupEl.appendChild(row);
    }

    els.historyList.appendChild(groupEl);
  }
}

// =========================================================
// VIEW 3: Stats & Learned Places
// =========================================================
function shiftMonth(ym, delta) {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function renderStats() {
  els.statsMonthLabel.textContent = state.statsMonth;
  const active = getActiveExpenses().filter((e) => e.date.startsWith(state.statsMonth));

  const total = active.reduce((s, e) => s + Number(e.amount || 0), 0);
  const uniqueDays = new Set(active.map((e) => e.date)).size;
  const dailyAvg = uniqueDays > 0 ? Math.round(total / uniqueDays) : 0;

  els.statsTotal.textContent = `$${formatMoney(total)}`;
  els.statsCount.textContent = String(active.length);
  els.statsDaily.textContent = `$${formatMoney(dailyAvg)}`;

  // Category breakdown across all 11 categories
  const sums = new Map(CATEGORIES.map((c) => [c.id, { sum: 0, count: 0 }]));
  for (const e of active) {
    const key = sums.has(e.category) ? e.category : '其他';
    const b = sums.get(key);
    b.sum += Number(e.amount || 0);
    b.count += 1;
  }

  const rows = CATEGORIES.map((cat) => ({
    cat,
    ...sums.get(cat.id)
  })).sort((a, b) => b.sum - a.sum);

  els.statsBars.innerHTML = '';
  const hasAny = total > 0;
  for (const r of rows) {
    if (hasAny && r.sum === 0) continue;
    const pct = total > 0 ? Math.round((r.sum / total) * 100) : 0;
    const bar = document.createElement('div');
    bar.className = 'bar-row';
    bar.style.setProperty('--cat-color', r.cat.color);
    bar.innerHTML = `
      <div class="bar-top">
        <span>${r.cat.name} <small style="color:var(--text-muted);font-weight:500;">(${r.count}筆 · ${pct}%)</small></span>
        <span class="bar-amount">$${formatMoney(r.sum)}</span>
      </div>
      <div class="bar-track">
        <div class="bar-fill" style="width:${pct}%"></div>
      </div>
    `;
    els.statsBars.appendChild(bar);
  }
  if (!hasAny) {
    els.statsBars.innerHTML = '<div class="empty-state" style="padding:18px 0;">此月份尚無消費紀錄</div>';
  }

  // Learned Places
  const places = getPlaces().sort((a, b) => (b.count || 0) - (a.count || 0));
  els.placesCount.textContent = `${places.length} 處`;
  els.placesList.innerHTML = '';
  if (places.length === 0) {
    els.placesList.innerHTML =
      '<div class="empty-state" style="padding:14px 0;">記帳時自動定位後，系統會在此記住你常去的地點與愛買品項。</div>';
  } else {
    for (const p of places) {
      const card = document.createElement('div');
      card.className = 'place-card';
      card.innerHTML = `
        <div class="place-info">
          <div class="place-name">📍 ${escapeHtml(p.name)}</div>
          <div class="place-meta">常用：${escapeHtml(p.topCategory || '—')}${
            p.topItem ? ` · ${escapeHtml(p.topItem)}` : ''
          } · 已記 ${p.count || 1} 次</div>
        </div>
        <button type="button" class="small-action-btn" data-del-place="${escapeHtml(p.id)}">移除</button>
      `;
      card.querySelector('[data-del-place]').addEventListener('click', () => {
        const next = getPlaces().filter((x) => x.id !== p.id);
        savePlaces(next);
        renderStats();
        showToast(`已移除地點「${p.name}」`);
      });
      els.placesList.appendChild(card);
    }
  }
}

// =========================================================
// Modals: Settings/Smart Memory/Sync, Location, Edit Expense, Edit Smart Item
// =========================================================
function renderSmartMemoryManager() {
  const catalog = buildSmartMemoryCatalog({
    expenses: getActiveExpenses(),
    places: getPlaces(),
    smartMemory: getSmartMemory()
  });

  els.smartMemoryCount.textContent = `${catalog.remembered.length} 項記憶`;
  els.smartTabRemembered.textContent = `已記憶 (${catalog.remembered.length})`;
  els.smartTabDefaults.textContent = `系統預設 (${catalog.defaults.length})`;

  const isRememberedTab = state.smartMemoryTab !== 'defaults';
  els.smartTabRemembered.classList.toggle('active', isRememberedTab);
  els.smartTabRemembered.setAttribute('aria-selected', String(isRememberedTab));
  els.smartTabDefaults.classList.toggle('active', !isRememberedTab);
  els.smartTabDefaults.setAttribute('aria-selected', String(!isRememberedTab));

  const items = isRememberedTab ? catalog.remembered : catalog.defaults;
  els.smartMemoryList.innerHTML = '';

  if (items.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.style.padding = '16px 8px';
    empty.textContent = isRememberedTab
      ? '目前尚未記住任何自訂或歷史項目。可在上方手動新增常用項目，或切到「系統預設」調整內建推薦。'
      : '所有系統預設項目皆已自訂或隱藏。';
    els.smartMemoryList.appendChild(empty);
  } else {
    for (const entry of items) {
      const row = document.createElement('div');
      row.className = 'smart-mem-row';

      const metaParts = [];
      if (entry.isCustom) metaParts.push('自訂常用');
      if (entry.count > 0) metaParts.push(`已記 ${entry.count} 次`);
      if (entry.defaultAmount) metaParts.push(`預設 $${formatMoney(entry.defaultAmount)}`);
      else if (entry.avgAmount) metaParts.push(`均 $${formatMoney(entry.avgAmount)}`);
      if (entry.isRenamed && !entry.isCustom) metaParts.push('已改名');
      if (entry.isDefault) metaParts.push('系統預設');

      row.innerHTML = `
        <div class="smart-mem-info">
          <div class="smart-mem-title">
            <span class="smart-mem-name">${escapeHtml(entry.item)}</span>
            <span class="smart-cat-tag">${escapeHtml(entry.category)}</span>
          </div>
          <div class="smart-mem-meta">${escapeHtml(metaParts.join(' · ') || '推薦項目')}</div>
        </div>
        <div class="smart-mem-actions">
          <button type="button" class="smart-row-btn" data-smart-edit>修改</button>
          <button type="button" class="smart-row-btn danger" data-smart-del>刪除</button>
        </div>
      `;

      row.querySelector('[data-smart-edit]').addEventListener('click', () => {
        openSmartItemModal(entry);
      });
      row.querySelector('[data-smart-del]').addEventListener('click', () => {
        handleDeleteSmartItem(entry);
      });

      els.smartMemoryList.appendChild(row);
    }
  }

  // Hidden items restore list
  if (catalog.hidden.length > 0) {
    els.smartHiddenDetails.hidden = false;
    els.smartHiddenSummary.textContent = `已隱藏 ${catalog.hidden.length} 個項目（不會自動復活）`;
    els.smartHiddenList.innerHTML = '';
    for (const h of catalog.hidden) {
      const hRow = document.createElement('div');
      hRow.className = 'smart-hidden-row';
      hRow.innerHTML = `
        <span>${escapeHtml(h.item)} <small style="color:var(--text-muted)">· ${escapeHtml(h.category)}</small></span>
        <button type="button" class="smart-row-btn">還原</button>
      `;
      hRow.querySelector('button').addEventListener('click', () => {
        restoreHiddenSmartItem(h.key);
        renderSmartMemoryManager();
        refreshPredictions();
        showToast(`已還原「${h.item}」至智慧推薦`);
      });
      els.smartHiddenList.appendChild(hRow);
    }
  } else {
    els.smartHiddenDetails.hidden = true;
    els.smartHiddenDetails.open = false;
  }
}

function openSmartItemModal(entry) {
  if (!entry || !entry.item) return;
  state.editingSmartItem = {
    item: entry.item,
    category: entry.category || '其他',
    defaultAmount: entry.defaultAmount ?? null,
    customId: entry.customId || null
  };
  els.smartEditItem.value = entry.item;
  els.smartEditCategory.innerHTML = CATEGORIES.map(
    (c) => `<option value="${c.id}"${c.id === state.editingSmartItem.category ? ' selected' : ''}>${c.name}</option>`
  ).join('');
  els.smartEditAmount.value = entry.defaultAmount > 0 ? String(entry.defaultAmount) : '';
  els.modalSmartItem.hidden = false;
  requestAnimationFrame(() => els.smartEditItem.focus());
}

function handleDeleteSmartItem(entry) {
  if (!entry || !entry.item) return;
  const res = deleteSmartItem({
    category: entry.category,
    item: entry.item,
    customId: entry.customId || null
  });
  if (!res) return;

  vibrate(12);
  if (state.selectedItem === entry.item && state.selectedCategory === entry.category) {
    state.selectedItem = '';
  }
  refreshPredictions();
  if (!els.modalSync.hidden) renderSmartMemoryManager();

  showToast(`已從智慧推薦移除「${entry.item}」（不動舊帳）`, '復原', () => {
    saveSmartMemory(res.prevMemory);
    refreshPredictions();
    if (!els.modalSync.hidden) renderSmartMemoryManager();
    showToast(`已復原「${entry.item}」`);
  });
}

function updateSheetLink() {
  const s = getSettings();
  const sheetUrl = (s.sheetUrl || DEFAULT_SHEET_URL || '').trim();
  if (sheetUrl) {
    els.linkOpenSheet.href = sheetUrl;
    els.linkOpenSheet.textContent = '開啟試算表 ↗';
  } else {
    els.linkOpenSheet.href = 'https://sheets.google.com/';
    els.linkOpenSheet.textContent = '前往 Google 試算表 ↗';
  }
}

function openSyncModal({ focusSection = 'top' } = {}) {
  const s = getSettings();
  els.prefAutoGeo.checked = s.autoGeoOnFirstDigit;
  els.prefHaptic.checked = s.haptic;
  updateSheetLink();
  els.inputSyncUrl.value = s.syncUrl || '';
  els.inputSyncToken.value = s.syncToken || '';
  updateSyncModalStatus();
  renderSmartMemoryManager();
  els.modalSync.hidden = false;

  requestAnimationFrame(() => {
    if (focusSection === 'smart' && els.smartMemoryCard) {
      els.smartMemoryCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else if (focusSection === 'sync' && els.syncSheetCard) {
      els.syncSheetCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else if (els.settingsSheetBody) {
      els.settingsSheetBody.scrollTop = 0;
    }
  });
}

function updateSyncModalStatus(customMsg = null) {
  if (customMsg) {
    els.syncDetailStatus.textContent = customMsg;
    return;
  }
  const s = getSettings();
  const pending = getPendingExpenses().length;
  if (!s.syncUrl) {
    els.syncDetailStatus.textContent = `尚未設定 Apps Script 網址 · 本機待同步 ${pending} 筆`;
  } else {
    const last = s.lastSyncAt ? new Date(s.lastSyncAt).toLocaleString('zh-TW') : '尚未同步';
    const sheetName = s.lastSyncSheetName ? `（${s.lastSyncSheetName}）` : '';
    els.syncDetailStatus.textContent = `已連結${sheetName} · 待同步 ${pending} 筆 · 上次：${last}`;
  }
}

function openLocationModal() {
  if (state.location && state.location.lat !== null) {
    els.locModalCoords.textContent = `座標：${state.location.lat.toFixed(5)}, ${state.location.lng.toFixed(5)}${
      state.location.accuracy ? `（精準度 ±${state.location.accuracy}m）` : ''
    }`;
    els.inputPlaceName.value = state.location.placeName || '';
  } else {
    els.locModalCoords.textContent = '尚未取得 GPS 座標（可直接點下方「重新 GPS 定位」或手動輸入地點名稱）';
    els.inputPlaceName.value = state.location?.placeName || '';
  }

  const places = getPlaces().sort((a, b) => (b.count || 0) - (a.count || 0)).slice(0, 8);
  els.savedPlacesPicker.innerHTML = '';
  if (places.length > 0) {
    const label = document.createElement('div');
    label.style.cssText = 'font-size:12px;font-weight:700;color:var(--text-muted);margin-top:4px;';
    label.textContent = '或快速套用已記憶地點：';
    els.savedPlacesPicker.appendChild(label);

    for (const p of places) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'saved-place-opt';
      btn.innerHTML = `<span>📍 ${escapeHtml(p.name)}</span><small style="color:var(--text-muted)">${escapeHtml(
        p.topItem || p.topCategory || ''
      )}</small>`;
      btn.addEventListener('click', () => {
        state.location = {
          lat: p.lat,
          lng: p.lng,
          accuracy: 0,
          matchedPlace: p,
          distance: 0,
          placeName: p.name,
          source: 'saved'
        };
        state.geoStatus = 'located';
        state.geoTriggeredThisEntry = true;
        renderLocationChip();
        refreshPredictions();
        els.modalLocation.hidden = true;
      });
      els.savedPlacesPicker.appendChild(btn);
    }
  }

  els.modalLocation.hidden = false;
}

function openEditModal(exp) {
  els.editId.value = exp.id;
  els.editAmount.value = exp.amount;
  els.editCategory.innerHTML = CATEGORIES.map(
    (c) => `<option value="${c.id}"${c.id === exp.category ? ' selected' : ''}>${c.name}</option>`
  ).join('');
  els.editItem.value = exp.item || '';
  els.editDate.value = exp.date || formatLocalDate();
  els.editTime.value = exp.time || formatLocalTime();
  els.editPlace.value = exp.placeName || '';
  els.editNote.value = exp.note || '';
  els.modalEdit.hidden = false;
}

// =========================================================
// Event Bindings
// =========================================================
function bindEvents() {
  // Bottom navigation
  document.querySelectorAll('.nav-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      const nextView = tab.dataset.view;
      state.view = nextView;
      document.querySelectorAll('.nav-tab').forEach((t) => t.classList.toggle('active', t === tab));
      document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${nextView}`));
      if (nextView === 'history') renderHistory();
      if (nextView === 'stats') renderStats();
      if (nextView === 'entry') refreshPredictions();
    });
  });

  // Theme toggle (現代平面 ⇄ 極簡黑白)
  els.btnToggleTheme.addEventListener('click', () => {
    vibrate(8);
    const cur = getSettings().theme;
    const next = cur === 'mono' ? 'flat' : 'mono';
    applyTheme(next);
    showToast(next === 'mono' ? '已切換為「極簡黑白」風格' : '已切換為「現代平面」風格');
  });

  // Keypad clicks
  els.keypad.addEventListener('click', (e) => {
    const btn = e.target.closest('.key');
    if (!btn) return;
    handleKeyInput(btn.dataset.key);
  });

  // Physical keyboard support (for desktop / Android Bluetooth keyboard)
  window.addEventListener('keydown', (e) => {
    if (state.view !== 'entry') return;
    if (
      !els.modalSync.hidden ||
      !els.modalLocation.hidden ||
      !els.modalEdit.hidden ||
      !els.modalSmartItem.hidden
    ) {
      return;
    }
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if (/^[0-9]$/.test(e.key)) {
      e.preventDefault();
      handleKeyInput(e.key);
    } else if (e.key === '+' || e.key === '-' || e.key === '.') {
      e.preventDefault();
      handleKeyInput(e.key);
    } else if (e.key === 'Backspace') {
      e.preventDefault();
      handleKeyInput('backspace');
    } else if (e.key === 'Enter') {
      e.preventDefault();
      handleKeyInput('submit');
    }
  });

  // Item & note inputs
  els.itemInput.addEventListener('input', () => {
    state.selectedItem = els.itemInput.value.trim();
    els.btnClearItem.hidden = !els.itemInput.value;
  });

  els.btnClearItem.addEventListener('click', () => {
    els.itemInput.value = '';
    state.selectedItem = '';
    els.btnClearItem.hidden = true;
    refreshPredictions();
  });

  els.btnNoteToggle.addEventListener('click', () => {
    const show = els.noteRow.hidden;
    els.noteRow.hidden = !show;
    els.btnNoteToggle.classList.toggle('active', show);
    if (show) els.noteInput.focus();
  });

  // Location modal
  els.btnLocation.addEventListener('click', openLocationModal);
  els.btnRelocate.addEventListener('click', async () => {
    els.modalLocation.hidden = true;
    await triggerLocation({ manual: true });
  });
  els.btnClearLoc.addEventListener('click', () => {
    state.location = null;
    state.geoStatus = 'idle';
    state.geoTriggeredThisEntry = false;
    renderLocationChip();
    refreshPredictions();
    els.modalLocation.hidden = true;
  });
  els.btnApplyPlace.addEventListener('click', () => {
    const name = els.inputPlaceName.value.trim();
    if (!name) return;
    const lat = state.location?.lat ?? null;
    const lng = state.location?.lng ?? null;
    renameOrSavePlace(lat, lng, name, state.selectedCategory, els.itemInput.value.trim());
    state.location = {
      ...(state.location || { lat: null, lng: null, accuracy: 0 }),
      placeName: name,
      source: 'manual'
    };
    state.geoStatus = 'located';
    state.geoTriggeredThisEntry = true;
    renderLocationChip();
    refreshPredictions();
    els.modalLocation.hidden = true;
    showToast(`已套用地點「${name}」`);
  });

  // Settings / Sync / Smart Memory entry triggers
  els.btnOpenSettings.addEventListener('click', () => openSyncModal({ focusSection: 'top' }));
  els.btnOpenSync.addEventListener('click', () => openSyncModal({ focusSection: 'sync' }));
  els.btnEditSmartMemory.addEventListener('click', () => {
    vibrate(8);
    openSyncModal({ focusSection: 'smart' });
  });

  // Smart Memory Management events
  els.smartAddForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const item = els.smartAddItem.value.trim();
    const category = els.smartAddCategory.value || '其他';
    const rawAmt = els.smartAddAmount.value.trim();
    if (!item) {
      showToast('請輸入項目名稱');
      els.smartAddItem.focus();
      return;
    }
    const defaultAmount = rawAmt ? parseFloat(rawAmt) : null;
    addCustomSmartItem({
      item,
      category,
      defaultAmount: defaultAmount > 0 ? defaultAmount : null
    });
    vibrate(10);
    els.smartAddItem.value = '';
    els.smartAddAmount.value = '';
    state.smartMemoryTab = 'remembered';
    renderSmartMemoryManager();
    refreshPredictions();
    showToast(`已新增常用項目「${item}」`);
  });

  [els.smartTabRemembered, els.smartTabDefaults].forEach((tabBtn) => {
    tabBtn.addEventListener('click', () => {
      state.smartMemoryTab = tabBtn.dataset.smartTab;
      renderSmartMemoryManager();
    });
  });

  els.btnSmartEditSave.addEventListener('click', () => {
    const target = state.editingSmartItem;
    if (!target) return;
    const newItem = els.smartEditItem.value.trim();
    if (!newItem) {
      showToast('請輸入項目名稱');
      els.smartEditItem.focus();
      return;
    }
    const newCategory = els.smartEditCategory.value || target.category;
    const rawAmt = els.smartEditAmount.value.trim();
    const defaultAmount = rawAmt ? parseFloat(rawAmt) : null;

    const res = renameSmartItem({
      oldCategory: target.category,
      oldItem: target.item,
      newCategory,
      newItem,
      defaultAmount: defaultAmount > 0 ? defaultAmount : null,
      customId: target.customId || null
    });
    if (!res) return;

    vibrate(10);
    els.modalSmartItem.hidden = true;
    state.editingSmartItem = null;
    refreshPredictions();
    if (!els.modalSync.hidden) renderSmartMemoryManager();
    showToast(`已更新智慧按鈕「${newItem}」（不動舊帳）`, '復原', () => {
      saveSmartMemory(res.prevMemory);
      refreshPredictions();
      if (!els.modalSync.hidden) renderSmartMemoryManager();
      showToast('已復原智慧按鈕設定');
    });
  });

  els.btnSmartEditDelete.addEventListener('click', () => {
    const target = state.editingSmartItem;
    els.modalSmartItem.hidden = true;
    state.editingSmartItem = null;
    if (target) handleDeleteSmartItem(target);
  });

  els.prefAutoGeo.addEventListener('change', () => {
    saveSettings({ autoGeoOnFirstDigit: els.prefAutoGeo.checked });
    renderLocationChip();
  });
  els.prefHaptic.addEventListener('change', () => {
    saveSettings({ haptic: els.prefHaptic.checked });
  });

  els.btnCopyScript.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(APPS_SCRIPT_CODE);
      showToast('已複製 Apps Script 程式碼（Code.gs）');
    } catch {
      showToast('複製失敗，請從 GitHub 專案 apps-script/Code.gs 複製');
    }
  });

  els.btnTestSync.addEventListener('click', async () => {
    const url = els.inputSyncUrl.value.trim();
    const token = els.inputSyncToken.value.trim();
    updateSyncModalStatus('正在測試連線…');
    try {
      const res = await testSyncConnection(url, token);
      updateSheetLink();
      updateSyncModalStatus(`連線成功！試算表：${res.spreadsheetName}（目前 ${res.rowCount} 筆）`);
      renderTopSummary();
      showToast('Google 試算表連線成功');
    } catch (err) {
      updateSyncModalStatus(`連線失敗：${err.message}`);
    }
  });

  els.btnPushSync.addEventListener('click', async () => {
    saveSettings({
      syncUrl: els.inputSyncUrl.value.trim(),
      syncToken: els.inputSyncToken.value.trim()
    });
    state.syncing = true;
    renderTopSummary();
    updateSyncModalStatus('正在上傳同步至 Google 試算表…');
    try {
      const res = await pushPendingToSheet({ silent: false });
      updateSyncModalStatus(
        res.alreadySynced
          ? '本機資料均已同步，無待上傳項目'
          : `同步完成！已更新 ${res.upsertedExpenses} 筆明細、${res.upsertedPlaces} 處地點`
      );
      showToast('已同步至 Google 試算表');
    } catch (err) {
      updateSyncModalStatus(`同步失敗：${err.message}`);
    } finally {
      state.syncing = false;
      renderTopSummary();
      if (state.view === 'history') renderHistory();
    }
  });

  els.btnPullSync.addEventListener('click', async () => {
    saveSettings({
      syncUrl: els.inputSyncUrl.value.trim(),
      syncToken: els.inputSyncToken.value.trim()
    });
    updateSyncModalStatus('正在從試算表拉取資料…');
    try {
      const res = await pullFromSheet();
      updateSyncModalStatus(`拉取完成！新增 ${res.added} 筆、更新 ${res.updated} 筆`);
      renderTopSummary();
      refreshPredictions();
      if (!els.modalSync.hidden) renderSmartMemoryManager();
      if (state.view === 'history') renderHistory();
      if (state.view === 'stats') renderStats();
      showToast(`已從試算表合併 ${res.added + res.updated} 筆資料`);
    } catch (err) {
      updateSyncModalStatus(`拉取失敗：${err.message}`);
    }
  });

  els.btnQuickSync.addEventListener('click', () => {
    const s = getSettings();
    if (!s.syncUrl) {
      openSyncModal({ focusSection: 'sync' });
    } else {
      autoBackgroundSync().then(() => showToast('同步檢查完成'));
    }
  });

  // CSV / JSON export
  els.btnExportCsv.addEventListener('click', () => {
    downloadFile(exportExpensesCSV(), `quick-expense-${formatLocalDate()}.csv`, 'text/csv;charset=utf-8');
    showToast('已匯出 CSV 檔案');
  });

  els.btnExportJson.addEventListener('click', () => {
    const payload = JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        expenses: getActiveExpenses(),
        places: getPlaces(),
        smartMemory: getSmartMemory()
      },
      null,
      2
    );
    downloadFile(payload, `quick-expense-backup-${formatLocalDate()}.json`, 'application/json');
    showToast('已匯出 JSON 備份');
  });

  // History search
  els.historySearch.addEventListener('input', () => {
    state.historySearch = els.historySearch.value;
    renderHistory();
  });

  // Stats month navigation
  els.btnPrevMonth.addEventListener('click', () => {
    state.statsMonth = shiftMonth(state.statsMonth, -1);
    renderStats();
  });
  els.btnNextMonth.addEventListener('click', () => {
    state.statsMonth = shiftMonth(state.statsMonth, 1);
    renderStats();
  });

  // Edit expense modal
  els.btnSaveEdit.addEventListener('click', () => {
    const id = els.editId.value;
    const amount = parseFloat(els.editAmount.value);
    if (Number.isNaN(amount) || amount <= 0) {
      showToast('請輸入正確金額');
      return;
    }
    updateExpense(id, {
      amount,
      category: els.editCategory.value,
      item: els.editItem.value.trim(),
      date: els.editDate.value,
      time: els.editTime.value,
      placeName: els.editPlace.value.trim(),
      note: els.editNote.value.trim()
    });
    els.modalEdit.hidden = true;
    renderTopSummary();
    renderHistory();
    refreshPredictions();
    showToast('已更新消費紀錄');
    autoBackgroundSync();
  });

  els.btnDeleteExpense.addEventListener('click', () => {
    const id = els.editId.value;
    softDeleteExpense(id);
    els.modalEdit.hidden = true;
    renderTopSummary();
    renderHistory();
    refreshPredictions();
    showToast('已刪除紀錄', '復原', () => {
      restoreExpense(id);
      renderTopSummary();
      renderHistory();
      autoBackgroundSync();
    });
    autoBackgroundSync();
  });

  // Close modal buttons & backdrop click
  document.querySelectorAll('[data-close]').forEach((btn) => {
    btn.addEventListener('click', () => {
      $(btn.dataset.close).hidden = true;
    });
  });

  [els.modalSync, els.modalLocation, els.modalEdit, els.modalSmartItem].forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) backdrop.hidden = true;
    });
  });

  // Flush offline sync queue when connection returns
  window.addEventListener('online', () => {
    autoBackgroundSync();
  });
}

function downloadFile(content, filename, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// =========================================================
// Register Service Worker & Initialize
// =========================================================
function init() {
  const settings = getSettings();
  applyTheme(settings.theme);
  els.smartAddCategory.innerHTML = CATEGORIES.map(
    (c) => `<option value="${c.id}">${c.name}</option>`
  ).join('');
  bindEvents();
  renderLocationChip();
  renderAmount();
  renderTopSummary();
  refreshPredictions();

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch((err) => {
        console.warn('Service worker registration failed:', err);
      });
    });
  }
}

init();
