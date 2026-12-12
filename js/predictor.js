import { CATEGORIES, CATEGORY_MAP, getTimeSlot } from './constants.js';
import { haversineMeters } from './geo.js';
import { getSmartMemory, makeSmartKey, resolveSmartItem } from './store.js';

/**
 * Predict top category and ranked item suggestions based on:
 * 1) User-managed smart memory (custom items, renames/aliases, hidden tombstones)
 * 2) GPS proximity to past expenses & learned places
 * 3) Current time slot (早餐/午餐/下午/晚餐/宵夜)
 * 4) Place × TimeSlot synergy
 * 5) Entered amount similarity (e.g. typing 65 boosts ~65元 items)
 * 6) Recency decay + Taiwanese cold-start priors
 */
export function predictSuggestions({
  expenses = [],
  places = [],
  location = null, // { lat, lng, placeName, matchedPlace }
  now = new Date(),
  amount = 0,
  manualCategory = null,
  smartMemory = getSmartMemory()
}) {
  const slot = getTimeSlot(now);
  const nowMs = now.getTime();
  const hasGeo =
    location &&
    location.lat !== null &&
    location.lat !== undefined &&
    location.lng !== null &&
    location.lng !== undefined;
  const currentPlaceName = (location?.placeName || '').trim().toLowerCase();

  const categoryScores = new Map();
  const categoryReasons = new Map();
  const itemBuckets = new Map(); // key: makeSmartKey(category, item)

  // Baseline time-slot priors (gentle so real user history always wins)
  slot.primaryCategories.forEach((cat, idx) => {
    const base = idx === 0 ? 1.8 : idx === 1 ? 1.0 : 0.5;
    categoryScores.set(cat, (categoryScores.get(cat) || 0) + base);
    categoryReasons.set(cat, slot.label);
  });

  // Seed user's manually added custom smart items so they always appear prominently
  for (const custom of smartMemory.customItems || []) {
    const cat = CATEGORY_MAP[custom.category] ? custom.category : '其他';
    const item = String(custom.item || '').trim();
    if (!item) continue;
    const key = makeSmartKey(cat, item);
    if (smartMemory.hidden?.[key]) continue;

    let customScore = 6.5;
    if (slot.primaryCategories.includes(cat)) customScore += 2.0;
    if (amount > 0 && custom.defaultAmount > 0) {
      const diffRatio = Math.abs(custom.defaultAmount - amount) / Math.max(amount, custom.defaultAmount);
      if (diffRatio === 0) customScore += 3.5;
      else if (diffRatio <= 0.15) customScore += 2.0;
    }

    itemBuckets.set(key, {
      item,
      category: cat,
      score: customScore,
      placeHits: 0,
      slotHits: 0,
      amountHits: 0,
      totalAmount: 0,
      amountCount: 0,
      defaultAmount: custom.defaultAmount > 0 ? Number(custom.defaultAmount) : null,
      isCustom: true,
      customId: custom.id,
      reason: '自訂常用'
    });
  }

  // Boost from matched saved place directly
  if (location?.matchedPlace && location.matchedPlace.topCategory) {
    const mp = location.matchedPlace;
    const resolvedPlace = mp.topItem
      ? resolveSmartItem(mp.topCategory, mp.topItem, smartMemory)
      : null;
    const boostCat = resolvedPlace
      ? (CATEGORY_MAP[resolvedPlace.category] ? resolvedPlace.category : '其他')
      : (CATEGORY_MAP[mp.topCategory] ? mp.topCategory : '其他');
    const boost = 3.2 + Math.min((mp.count || 1) * 0.25, 2.5);
    categoryScores.set(boostCat, (categoryScores.get(boostCat) || 0) + boost);
    categoryReasons.set(boostCat, `常在「${mp.name}」記`);

    if (resolvedPlace) {
      const k = makeSmartKey(boostCat, resolvedPlace.item);
      const existing = itemBuckets.get(k);
      if (existing) {
        existing.score += boost;
        existing.placeHits += mp.count || 1;
        existing.reason = `常在「${mp.name}」`;
        if (resolvedPlace.defaultAmount && !existing.defaultAmount) {
          existing.defaultAmount = resolvedPlace.defaultAmount;
        }
      } else {
        itemBuckets.set(k, {
          item: resolvedPlace.item,
          category: boostCat,
          score: boost,
          placeHits: mp.count || 1,
          slotHits: 0,
          amountHits: 0,
          totalAmount: 0,
          amountCount: 0,
          defaultAmount: resolvedPlace.defaultAmount ?? null,
          isCustom: false,
          customId: null,
          reason: `常在「${mp.name}」`
        });
      }
    }
  }

  // Score every historical active expense (read-only; never mutates expenses)
  for (const exp of expenses) {
    if (exp.status === 'deleted') continue;
    const rawCat = CATEGORY_MAP[exp.category] ? exp.category : '其他';
    const rawItem = (exp.item || '').trim();
    const resolved = rawItem ? resolveSmartItem(rawCat, rawItem, smartMemory) : null;
    const cat = resolved
      ? (CATEGORY_MAP[resolved.category] ? resolved.category : '其他')
      : rawCat;

    // Recency weight (half-life ~35 days)
    const expTime = new Date(`${exp.date}T${exp.time || '12:00'}:00`).getTime() || nowMs;
    const daysAgo = Math.max(0, (nowMs - expTime) / 86400000);
    const recency = Math.exp(-daysAgo / 35);

    // Location proximity signal
    let placeWeight = 0;
    if (hasGeo && exp.lat !== null && exp.lng !== null) {
      const dist = haversineMeters(location.lat, location.lng, exp.lat, exp.lng);
      if (dist <= 150) {
        placeWeight = 4.5;
      } else if (dist <= 400) {
        placeWeight = 4.5 * (1 - (dist - 150) / 250);
      }
    }
    if (
      placeWeight === 0 &&
      currentPlaceName &&
      exp.placeName &&
      exp.placeName.trim().toLowerCase() === currentPlaceName
    ) {
      placeWeight = 3.8;
    }

    // Time-slot signal
    const sameSlot = exp.timeSlot === slot.id;
    const slotWeight = sameSlot ? 2.2 : 0.25;

    // Place × TimeSlot synergy bonus
    const synergy = placeWeight > 0.8 && sameSlot ? 3.8 : 0;

    // Amount similarity signal (when user has typed a positive amount)
    let amountWeight = 0;
    if (amount > 0 && exp.amount > 0) {
      const diffRatio = Math.abs(exp.amount - amount) / Math.max(amount, exp.amount);
      if (diffRatio === 0) amountWeight = 2.6;
      else if (diffRatio <= 0.12) amountWeight = 1.6;
      else if (diffRatio <= 0.25) amountWeight = 0.7;
    }

    const totalWeight = (placeWeight + slotWeight + synergy + amountWeight) * (0.45 + 0.55 * recency);

    // Update category score
    categoryScores.set(cat, (categoryScores.get(cat) || 0) + totalWeight);
    if (synergy > 0) {
      categoryReasons.set(cat, '地點＋時段習慣');
    } else if (placeWeight > 1.5 && categoryReasons.get(cat) !== '地點＋時段習慣') {
      categoryReasons.set(cat, '此地點常記');
    } else if (amountWeight >= 1.6 && !categoryReasons.has(cat)) {
      categoryReasons.set(cat, '金額相近');
    }

    // Update item bucket (only if not hidden by smartMemory)
    if (resolved) {
      const key = makeSmartKey(cat, resolved.item);
      const existing = itemBuckets.get(key) || {
        item: resolved.item,
        category: cat,
        score: 0,
        placeHits: 0,
        slotHits: 0,
        amountHits: 0,
        totalAmount: 0,
        amountCount: 0,
        defaultAmount: resolved.defaultAmount ?? null,
        isCustom: false,
        customId: null,
        reason: ''
      };
      existing.score += totalWeight;
      if (resolved.defaultAmount && !existing.defaultAmount) {
        existing.defaultAmount = resolved.defaultAmount;
      }
      if (placeWeight > 0.8) existing.placeHits += 1;
      if (sameSlot) existing.slotHits += 1;
      if (amountWeight >= 1.5) existing.amountHits += 1;
      if (exp.amount > 0) {
        existing.totalAmount += Number(exp.amount);
        existing.amountCount += 1;
      }

      if (existing.placeHits > 0 && existing.slotHits > 0) {
        existing.reason = '地點＋時段';
      } else if (existing.placeHits > 0) {
        existing.reason = '此地點常買';
      } else if (existing.amountHits > 0 && amount > 0) {
        existing.reason = '價格相近';
      } else if (existing.isCustom) {
        existing.reason = '自訂常用';
      } else if (existing.slotHits > 0) {
        existing.reason = slot.label;
      } else {
        existing.reason = '常記品項';
      }

      itemBuckets.set(key, existing);
    }
  }

  // Determine top predicted category
  let topCategory = slot.primaryCategories[0] || '其他';
  let bestCatScore = -1;
  for (const [cat, score] of categoryScores.entries()) {
    if (score > bestCatScore) {
      bestCatScore = score;
      topCategory = cat;
    }
  }

  const activeCategory = manualCategory || topCategory;

  // Build ranked item suggestions
  let learned = Array.from(itemBuckets.values());
  if (manualCategory) {
    // Prioritize items in the manually chosen category first
    learned = learned.map((x) => ({
      ...x,
      effectiveScore: x.category === manualCategory ? x.score + 50 : x.score * 0.25
    }));
  } else {
    learned = learned.map((x) => ({
      ...x,
      effectiveScore: x.score
    }));
  }

  learned.sort((a, b) => b.effectiveScore - a.effectiveScore);

  const suggestions = [];
  const seen = new Set();

  const pushItem = (entry) => {
    const dedup = makeSmartKey(entry.category, entry.item);
    if (seen.has(dedup)) return;
    seen.add(dedup);
    suggestions.push(entry);
  };

  for (const item of learned) {
    if (manualCategory && item.category !== manualCategory && suggestions.length >= 4) break;
    const avgAmount =
      item.defaultAmount ?? (item.amountCount > 0 ? Math.round(item.totalAmount / item.amountCount) : null);
    pushItem({
      item: item.item,
      category: item.category,
      reason: item.reason,
      avgAmount,
      defaultAmount: item.defaultAmount ?? null,
      isLearned: true,
      isCustom: Boolean(item.isCustom),
      customId: item.customId || null
    });
    if (suggestions.length >= 8) break;
  }

  // Fill remaining slots with cold-start defaults (also filtered/aliased through smartMemory)
  const rawFallbacks = manualCategory
    ? (CATEGORY_MAP[manualCategory]?.defaults || []).map((name) => ({
        item: name,
        category: manualCategory,
        reason: `${manualCategory}常用`
      }))
    : [
        ...slot.defaultItems.map((d) => ({
          item: d.item,
          category: d.category,
          reason: slot.label
        })),
        ...(CATEGORY_MAP[activeCategory]?.defaults || []).map((name) => ({
          item: name,
          category: activeCategory,
          reason: `${activeCategory}常用`
        }))
      ];

  for (const fb of rawFallbacks) {
    if (suggestions.length >= 8) break;
    const resolved = resolveSmartItem(fb.category, fb.item, smartMemory);
    if (!resolved) continue;
    const resolvedCat = CATEGORY_MAP[resolved.category] ? resolved.category : '其他';
    if (manualCategory && resolvedCat !== manualCategory) continue;
    pushItem({
      item: resolved.item,
      category: resolvedCat,
      reason: resolved.isRenamed ? '已改名' : fb.reason,
      avgAmount: resolved.defaultAmount ?? null,
      defaultAmount: resolved.defaultAmount ?? null,
      isLearned: false,
      isCustom: false,
      customId: null
    });
  }

  const topSuggestion = suggestions[0] || null;
  const autoCategoryReason = categoryReasons.get(topCategory) || slot.label;

  return {
    timeSlot: slot,
    topCategory,
    autoCategoryReason,
    topSuggestion,
    suggestions,
    allCategories: CATEGORIES
  };
}

/**
 * Build a deduplicated catalog of smart button memory items for the Settings UI.
 * All edits/deletions stay local in smartMemory and never modify expenses or Sheets.
 */
export function buildSmartMemoryCatalog({
  expenses = [],
  places = [],
  smartMemory = getSmartMemory()
} = {}) {
  const rememberedMap = new Map();

  const upsertRemembered = (cat, item, patch) => {
    const cleanCat = CATEGORY_MAP[cat] ? cat : '其他';
    const cleanItem = String(item || '').trim();
    if (!cleanItem) return;
    const key = makeSmartKey(cleanCat, cleanItem);
    const prev = rememberedMap.get(key) || {
      key,
      category: cleanCat,
      item: cleanItem,
      count: 0,
      totalAmount: 0,
      amountCount: 0,
      defaultAmount: null,
      isCustom: false,
      customId: null,
      isRenamed: false,
      lastUsedAt: ''
    };
    const next = {
      ...prev,
      ...patch,
      count: prev.count + (patch.addCount || 0),
      totalAmount: prev.totalAmount + (patch.addAmount || 0),
      amountCount: prev.amountCount + (patch.addAmountCount || 0),
      defaultAmount: patch.defaultAmount ?? prev.defaultAmount,
      isCustom: prev.isCustom || Boolean(patch.isCustom),
      customId: patch.customId || prev.customId,
      isRenamed: prev.isRenamed || Boolean(patch.isRenamed),
      lastUsedAt:
        patch.lastUsedAt && patch.lastUsedAt > prev.lastUsedAt ? patch.lastUsedAt : prev.lastUsedAt
    };
    delete next.addCount;
    delete next.addAmount;
    delete next.addAmountCount;
    rememberedMap.set(key, next);
  };

  // 1. User's manually added custom items
  for (const c of smartMemory.customItems || []) {
    const cat = CATEGORY_MAP[c.category] ? c.category : '其他';
    const key = makeSmartKey(cat, c.item);
    if (smartMemory.hidden?.[key]) continue;
    upsertRemembered(cat, c.item, {
      isCustom: true,
      customId: c.id,
      defaultAmount: c.defaultAmount > 0 ? Number(c.defaultAmount) : null,
      lastUsedAt: c.updatedAt || c.createdAt || ''
    });
  }

  // 2. Learned items from active expenses (including Sheet-synced records)
  for (const exp of expenses) {
    if (exp.status === 'deleted') continue;
    const rawItem = (exp.item || '').trim();
    if (!rawItem) continue;
    const rawCat = CATEGORY_MAP[exp.category] ? exp.category : '其他';
    const resolved = resolveSmartItem(rawCat, rawItem, smartMemory);
    if (!resolved) continue;
    upsertRemembered(resolved.category, resolved.item, {
      addCount: 1,
      addAmount: exp.amount > 0 ? Number(exp.amount) : 0,
      addAmountCount: exp.amount > 0 ? 1 : 0,
      defaultAmount: resolved.defaultAmount ?? undefined,
      isRenamed: resolved.isRenamed,
      lastUsedAt: exp.updatedAt || `${exp.date || ''}T${exp.time || '00:00'}`
    });
  }

  // 3. Learned items from saved places
  for (const p of places) {
    if (!p.topItem) continue;
    const rawCat = CATEGORY_MAP[p.topCategory] ? p.topCategory : '其他';
    const resolved = resolveSmartItem(rawCat, p.topItem, smartMemory);
    if (!resolved) continue;
    upsertRemembered(resolved.category, resolved.item, {
      addCount: 0,
      defaultAmount: resolved.defaultAmount ?? undefined,
      isRenamed: resolved.isRenamed,
      lastUsedAt: p.updatedAt || ''
    });
  }

  // 4. Built-in default items (renamed defaults are promoted to remembered; unrenamed stay in defaults)
  const defaultsMap = new Map();
  for (const cat of CATEGORIES) {
    for (const defName of cat.defaults || []) {
      const resolved = resolveSmartItem(cat.id, defName, smartMemory);
      if (!resolved) continue;
      const key = makeSmartKey(resolved.category, resolved.item);
      if (resolved.isRenamed) {
        upsertRemembered(resolved.category, resolved.item, {
          isRenamed: true,
          defaultAmount: resolved.defaultAmount ?? undefined
        });
      } else if (!rememberedMap.has(key) && !defaultsMap.has(key)) {
        defaultsMap.set(key, {
          key,
          category: resolved.category,
          item: resolved.item,
          count: 0,
          avgAmount: resolved.defaultAmount ?? null,
          defaultAmount: resolved.defaultAmount ?? null,
          isCustom: false,
          customId: null,
          isDefault: true,
          isRenamed: false
        });
      }
    }
  }

  const remembered = Array.from(rememberedMap.values())
    .map((x) => ({
      ...x,
      avgAmount: x.amountCount > 0 ? Math.round(x.totalAmount / x.amountCount) : null,
      isDefault: false
    }))
    .sort((a, b) => {
      if (a.isCustom !== b.isCustom) return a.isCustom ? -1 : 1;
      if (b.count !== a.count) return b.count - a.count;
      return (b.lastUsedAt || '').localeCompare(a.lastUsedAt || '');
    });

  const defaults = Array.from(defaultsMap.values());

  const hidden = Object.entries(smartMemory.hidden || {})
    .map(([key, info]) => ({
      key,
      category: info?.category || key.split('::')[0] || '其他',
      item: info?.item || key.split('::')[1] || '',
      deletedAt: info?.deletedAt || ''
    }))
    .filter((h) => h.item)
    .sort((a, b) => (b.deletedAt || '').localeCompare(a.deletedAt || ''));

  return { remembered, defaults, hidden };
}

