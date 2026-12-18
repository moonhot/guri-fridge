// 구리네 냉장고 — 화면과 분리된 순수 로직
(function (root) {
  const clone = (o) => JSON.parse(JSON.stringify(o));

  function emptyState() {
    return { lots: [], seq: 1, shopping: { used: [], needed: [], extra: [] }, overrides: {}, usage: {}, savedRecipes: [], items: {}, waste: [] };
  }

  function daysInMonth(y, m) { return new Date(y, m, 0).getDate(); }

  function addDays(iso, n) {
    const [y, m, d] = iso.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + n));
    return dt.toISOString().slice(0, 10);
  }

  function diffDays(a, b) { // b - a
    return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
  }

  function addLots(state, { name, storage, unitAmount, unitLabel, count, expiry }) {
    const s = clone(state);
    if (!name || !(count > 0)) return s;
    s.lots.push({ id: s.seq++, name, storage, unitAmount: unitAmount || 0, unitLabel: unitLabel || '개', count, expiry, added: Date.now() });
    s.usage[name] = (s.usage[name] || 0) + 1;
    s.shopping.used = s.shopping.used.filter((u) => u.name !== name);
    s.shopping.extra = (s.shopping.extra || []).filter((x) => x !== name);
    s.shopping.needed = (s.shopping.needed || [])
      .map((g) => ({ ...g, items: g.items.filter((x) => x !== name) }))
      .filter((g) => g.items.length);
    s.shopping.checked = (s.shopping.checked || []).filter((x) => x !== name);
    s.recentBought = (s.recentBought || []).filter((x) => x !== name);
    if (s.boughtInfo) delete s.boughtInfo[name];
    return s;
  }

  function lotsOf(s, name) {
    return s.lots.filter((l) => l.name === name).sort((a, b) => (a.expiry < b.expiry ? -1 : a.expiry > b.expiry ? 1 : a.id - b.id));
  }

  function markUsedUp(s, name) {
    if (s.lots.some((l) => l.name === name)) return;
    if (!s.shopping.used.some((u) => u.name === name)) s.shopping.used.push({ name, date: new Date().toISOString().slice(0, 10) });
  }

  function useOne(state, name) {
    const s = clone(state);
    const lot = lotsOf(s, name)[0];
    if (!lot) return s;
    lot.count -= 1;
    if (lot.count <= 0) s.lots = s.lots.filter((l) => l.id !== lot.id);
    s.usage[name] = (s.usage[name] || 0) + 1;
    markUsedUp(s, name);
    return s;
  }

  function toggleChecked(state, name) {
    const s = clone(state);
    const c = new Set(s.shopping.checked || []);
    if (c.has(name)) c.delete(name); else c.add(name);
    s.shopping.checked = [...c];
    return s;
  }

  function finishShopping(state) {
    const s = clone(state);
    const done = new Set(s.shopping.checked || []);
    s.shopping.used = s.shopping.used.filter((u) => !done.has(u.name));
    s.shopping.extra = (s.shopping.extra || []).filter((x) => !done.has(x));
    s.shopping.needed = (s.shopping.needed || []).map((g) => ({ ...g, items: g.items.filter((x) => !done.has(x)) })).filter((g) => g.items.length);
    s.recentBought = [...done, ...(s.recentBought || []).filter((x) => !done.has(x))];
    s.shopping.checked = [];
    return s;
  }

  function mergeReceipt(items, bought) {
    const map = new Map();
    for (const it of items) {
      if (map.has(it.name)) map.get(it.name).count += it.count;
      else map.set(it.name, { ...it });
    }
    const b = new Set(bought || []);
    return [...map.values()].map((it) => ({ ...it, match: b.has(it.name) }));
  }

  function combineWithBought(items, bought, unitFor) {
    const merged = mergeReceipt(items, bought).map((it) => ({ ...it, src: it.match ? 'both' : 'receipt' }));
    const have = new Set(merged.map((i) => i.name));
    const extra = (bought || []).filter((n) => !have.has(n)).map((n) => ({ name: n, count: 1, unit: unitFor ? unitFor(n) : '개', src: 'bought', match: true }));
    return [...merged, ...extra];
  }

  function receiptToBought(state, items) {
    const s = clone(state);
    const before = s.recentBought || [];
    const merged = mergeReceipt(items, before);
    s.boughtInfo = s.boughtInfo || {};
    for (const it of merged) s.boughtInfo[it.name] = { count: it.count, unit: it.unit, src: it.match ? 'both' : 'receipt' };
    const names = merged.map((i) => i.name);
    s.recentBought = [...names, ...before.filter((n) => !names.includes(n))];
    const got = new Set(names);
    s.shopping.used = s.shopping.used.filter((u) => !got.has(u.name));
    s.shopping.extra = (s.shopping.extra || []).filter((x) => !got.has(x));
    s.shopping.needed = (s.shopping.needed || []).map((g) => ({ ...g, items: g.items.filter((x) => !got.has(x)) })).filter((g) => g.items.length);
    return s;
  }

  function useN(state, name, n) {
    let s = state;
    for (let i = 0; i < n && s.lots.some((l) => l.name === name); i++) s = useOne(s, name);
    return s === state ? clone(state) : s;
  }

  function removeItem(state, name) {
    const s = clone(state);
    s.lots = s.lots.filter((l) => l.name !== name);
    return s;
  }

  function removeItemAt(state, name, storage) {
    const s = clone(state);
    s.lots = s.lots.filter((l) => !(l.name === name && l.storage === storage));
    return s;
  }

  function updateLot(state, id, patch) {
    const s = clone(state);
    const lot = s.lots.find((l) => l.id === id);
    if (!lot) return s;
    Object.assign(lot, patch);
    if (!(lot.count > 0)) s.lots = s.lots.filter((l) => l.id !== id);
    return s;
  }

  // 고른 묶음(봉지)에서 n개 사용
  function useLot(state, id, n) {
    const s = clone(state);
    const lot = s.lots.find((l) => l.id === id);
    if (!lot) return s;
    const k = Math.min(Math.max(1, n | 0), lot.count);
    lot.count -= k;
    if (lot.count <= 0) s.lots = s.lots.filter((l) => l.id !== id);
    s.usage[lot.name] = (s.usage[lot.name] || 0) + 1;
    markUsedUp(s, lot.name);
    return s;
  }

  // 고른 묶음에서 n개 버림 + 기록
  function discardLot(state, id, n, date) {
    const lot = state.lots.find((l) => l.id === id);
    if (!lot) return clone(state);
    const k = Math.min(Math.max(1, n | 0), lot.count);
    const s = useLot(state, id, k);
    s.waste = s.waste || [];
    s.waste.push({ name: lot.name, count: k, unitLabel: lot.unitLabel, unitAmount: lot.unitAmount || 0, date });
    return s;
  }

  function wasteRanking(state) {
    const m = new Map();
    for (const w of state.waste || []) {
      const r = m.get(w.name) || { name: w.name, times: 0, total: 0, unitLabel: w.unitLabel, last: w.date };
      r.times += 1; r.total += w.count; if (w.date > r.last) r.last = w.date;
      m.set(w.name, r);
    }
    return [...m.values()].sort((a, b) => b.times - a.times || (a.last < b.last ? 1 : -1));
  }

  // 재료 등록부: { 이름: { cat, emoji } }
  function setItem(state, name, patch) {
    const s = clone(state);
    s.items = s.items || {};
    s.items[name] = { ...(s.items[name] || {}), ...patch };
    return s;
  }

  function migrate(state, catOf) {
    const s = clone(state);
    s.items = s.items || {};
    s.waste = s.waste || [];
    const names = new Set([
      ...s.lots.map((l) => l.name),
      ...(s.shopping.used || []).map((u) => u.name),
      ...(s.shopping.extra || []),
      ...(s.shopping.needed || []).flatMap((g) => g.items),
      ...(s.recentBought || []),
    ]);
    for (const n of names) if (!s.items[n]) s.items[n] = { cat: (catOf && catOf(n)) || 'etc' };
    return s;
  }

  function renameItem(state, from, to) {
    if (!to || from === to) return clone(state);
    const s = clone(state);
    const sw = (x) => (x === from ? to : x);
    s.lots.forEach((l) => { if (l.name === from) l.name = to; });
    s.items = s.items || {};
    if (s.items[from]) { s.items[to] = { ...s.items[from], ...(s.items[to] || {}) }; delete s.items[from]; }
    if (s.usage[from] != null) { s.usage[to] = (s.usage[to] || 0) + s.usage[from]; delete s.usage[from]; }
    for (const k of Object.keys(s.overrides || {})) {
      const [n, st] = k.split('|');
      if (n === from) { s.overrides[to + '|' + st] = s.overrides[k]; delete s.overrides[k]; }
    }
    s.shopping.used.forEach((u) => { u.name = sw(u.name); });
    s.shopping.extra = (s.shopping.extra || []).map(sw);
    s.shopping.checked = (s.shopping.checked || []).map(sw);
    (s.shopping.needed || []).forEach((g) => { g.items = g.items.map(sw); });
    s.recentBought = (s.recentBought || []).map(sw);
    if (s.boughtInfo && s.boughtInfo[from]) { s.boughtInfo[to] = s.boughtInfo[from]; delete s.boughtInfo[from]; }
    (s.waste || []).forEach((w) => { w.name = sw(w.name); });
    return s;
  }

  function useAll(state, name) {
    const s = clone(state);
    if (!s.lots.some((l) => l.name === name)) return s;
    s.lots = s.lots.filter((l) => l.name !== name);
    markUsedUp(s, name);
    return s;
  }

  function statusOf(expiry, today) {
    const d = diffDays(today, expiry);
    return d < 0 ? 'expired' : d <= 2 ? 'soon' : 'ok';
  }

  function inventory(state, today) {
    const map = new Map();
    for (const l of state.lots) {
      const k = l.name + '|' + l.storage;
      if (!map.has(k)) map.set(k, { name: l.name, total: 0, unitLabel: l.unitLabel, unitAmount: l.unitAmount, storage: l.storage, soonest: l.expiry, lots: [] });
      const it = map.get(k);
      it.total += l.count;
      it.lots.push(l);
      if (l.expiry < it.soonest) it.soonest = l.expiry;
    }
    return [...map.values()]
      .map((it) => ({ ...it, status: statusOf(it.soonest, today), dday: diffDays(today, it.soonest) }))
      .sort((a, b) => (a.soonest < b.soonest ? -1 : a.soonest > b.soonest ? 1 : 0));
  }

  function defaultExpiry(name, storage, today, overrides, table, categoryOf) {
    const key = name + '|' + storage;
    if (overrides && overrides[key] != null) return addDays(today, overrides[key]);
    let days = table && table[name] && table[name][storage];
    if (days == null && categoryOf && table) {
      const c = categoryOf(name);
      if (c && table['#' + c]) days = table['#' + c][storage];
    }
    if (days == null) days = storage === 'freezer' ? 30 : 7;
    return addDays(today, days);
  }

  function rememberExpiry(state, name, storage, today, expiry) {
    const s = clone(state);
    s.overrides[name + '|' + storage] = diffDays(today, expiry);
    return s;
  }

  function haveSet(state, today) {
    const set = new Set();
    for (const l of state.lots) if (diffDays(today, l.expiry) >= 0) set.add(l.name);
    return set;
  }

  function matchRecipes(recipes, state, today, basics) {
    const have = haveSet(state, today);
    const basic = new Set(basics || []);
    const soon = new Set(inventory(state, today).filter((i) => i.status === 'soon').map((i) => i.name));
    const now = [], almost = [];
    for (const r of recipes) {
      const needed = r.ingredients.filter((x) => !basic.has(x));
      const missing = needed.filter((x) => !have.has(x));
      const urgency = needed.filter((x) => soon.has(x)).length;
      if (missing.length === 0) now.push({ ...r, urgency, soonItems: needed.filter((x) => soon.has(x)) });
      else if (missing.length <= 2 && missing.length < needed.length) almost.push({ recipe: r, missing });
    }
    now.sort((a, b) => b.urgency - a.urgency);
    almost.sort((a, b) => a.missing.length - b.missing.length);
    return { now, almost };
  }

  function cooked(state, recipe) {
    let s = clone(state);
    for (const x of recipe.ingredients) if (s.lots.some((l) => l.name === x)) s = useOne(s, x);
    return s;
  }

  function addNeeded(state, recipe, missing) {
    const s = clone(state);
    const ex = s.shopping.needed.find((n) => n.recipe === recipe.name);
    if (ex) ex.items = [...new Set([...ex.items, ...missing])];
    else s.shopping.needed.push({ recipe: recipe.name, items: [...missing] });
    return s;
  }

  function parseAiJson(text) {
    if (typeof text !== 'string') return null;
    const t = text.replace(/```(?:json)?/gi, '');
    const starts = [t.indexOf('{'), t.indexOf('[')].filter((i) => i >= 0);
    if (!starts.length) return null;
    const st = Math.min(...starts);
    const end = Math.max(t.lastIndexOf('}'), t.lastIndexOf(']'));
    if (end <= st) return null;
    try { return JSON.parse(t.slice(st, end + 1)); } catch (e) { return null; }
  }

  const api = { emptyState, daysInMonth, addDays, diffDays, addLots, toggleChecked, finishShopping, mergeReceipt, combineWithBought, receiptToBought, useOne, useN, useAll, removeItem, removeItemAt, updateLot, useLot, discardLot, wasteRanking, setItem, migrate, renameItem, inventory, defaultExpiry, rememberExpiry, matchRecipes, cooked, addNeeded, parseAiJson, statusOf };
  if (typeof module !== 'undefined') module.exports = api; else root.L = api;
})(this);
