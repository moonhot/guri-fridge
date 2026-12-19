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


  /* ---------- v3: 요리 분류·식단 ---------- */
  const CUISINES = ['kor', 'chi', 'wes', 'etc'];
  function cuisineOf(name) {
    const n = String(name || '');
    if (/짜장|짬뽕|마파|탕수|깐풍|유린|꿔바|마라|고추잡채|볶음면|딤섬|양장피|팔보채|중식|동파/.test(n)) return 'chi';
    if (/파스타|스파게티|리조또|스테이크|피자|샐러드|그라탕|수프|스프|버거|샌드위치|오믈렛|토스트|크림|로제|알리오|감바스|라자냐/.test(n)) return 'wes';
    if (/카레|돈부리|덮밥|규동|우동|라멘|초밥|스시|팟타이|쌀국수|타코|부리또|나베|샤브/.test(n)) return 'etc';
    return 'kor';
  }
  // 레시피 → {now:{kor:[],...}, buy:{...}} (분류별)
  function splitRecipes(recipes, state, today, basics) {
    const m = matchRecipes(recipes, state, today, basics);
    const now = {}, buy = {};
    for (const c of CUISINES) { now[c] = []; buy[c] = []; }
    for (const r of m.now) now[CUISINES.includes(r.cuisine) ? r.cuisine : cuisineOf(r.name)].push(r);
    for (const a of m.almost) buy[CUISINES.includes(a.recipe.cuisine) ? a.recipe.cuisine : cuisineOf(a.recipe.name)].push(a);
    return { now, buy };
  }
  // 식단: meals[date][slot] = [{id,name,emoji,by,at,likes:{who:1|-1},comments:[{by,text,at}]}]
  const SLOTS = ['b', 'l', 'd'];
  function weekDates(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    const dow = (new Date(y, m - 1, d).getDay() + 6) % 7; // 월=0
    const mon = addDays(iso, -dow);
    return Array.from({ length: 7 }, (_, i) => addDays(mon, i));
  }
  function mealSlot(s, date, slot) {
    s.meals = s.meals || {};
    s.meals[date] = s.meals[date] || { b: [], l: [], d: [] };
    s.meals[date][slot] = s.meals[date][slot] || [];
    return s.meals[date][slot];
  }
  function addMeal(state, date, slot, entry) {
    const s = clone(state);
    s.mealSeq = (s.mealSeq || 0) + 1;
    mealSlot(s, date, slot).push({ id: s.mealSeq, name: String(entry.name).slice(0, 30), emoji: entry.emoji || '🍽️', by: entry.by || '', at: entry.at || '', likes: {}, comments: [] });
    return s;
  }
  function findMeal(s, date, slot, id) { return ((s.meals || {})[date] || {})[slot] ? s.meals[date][slot].find((e) => e.id === id) : null; }
  function removeMeal(state, date, slot, id) {
    const s = clone(state);
    const list = ((s.meals || {})[date] || {})[slot];
    if (list) s.meals[date][slot] = list.filter((e) => e.id !== id);
    cleanDay(s, date);
    return s;
  }
  function cleanDay(s, date) {
    const day = (s.meals || {})[date];
    if (day && SLOTS.every((k) => !(day[k] || []).length)) delete s.meals[date];
  }
  function reactMeal(state, date, slot, id, who, v) {
    const s = clone(state);
    const e = findMeal(s, date, slot, id); if (!e) return s;
    e.likes = e.likes || {};
    if (e.likes[who] === v) delete e.likes[who]; else e.likes[who] = v;
    return s;
  }
  function likeCount(e, v) { return Object.values(e.likes || {}).filter((x) => x === v).length; }
  function commentMeal(state, date, slot, id, by, text, at) {
    const s = clone(state);
    const e = findMeal(s, date, slot, id); const t = String(text || '').trim().slice(0, 100);
    if (!e || !t) return s;
    e.comments = [...(e.comments || []), { by, text: t, at }];
    return s;
  }
  function deleteMealsRange(state, from, to) {
    const s = clone(state); let n = 0;
    for (const d of Object.keys(s.meals || {})) if (d >= from && d <= to) { n++; delete s.meals[d]; }
    return { state: s, days: n };
  }


  // AI 추천 다시 확인: '지금' 요리에 없는 재료가 있으면 '이것만 사면'으로, 3개 이상 모자라면 뺌.
  // 굽기만 하면 되는 요리(simple)와 같은 건 뺌. 분류마다 최대 3개.
  function reconcileAi(ai, have, basics, simple) {
    const norm = (x) => String(x || '').replace(/\s+/g, '');
    const H = [...have, ...basics].map(norm).filter(Boolean);
    const ok = (ing) => { const n = norm(ing); return !!n && H.some((h) => n === h || (h.length >= 2 && (n.includes(h) || h.includes(n)))); };
    const simpleSet = new Set((simple || []).map(norm));
    const seen = new Set(), now = [], buy = [];
    const all = [...(ai.now || []).map((r) => ({ r, from: 'now' })), ...(ai.buy || []).map((r) => ({ r, from: 'buy' }))];
    for (const { r } of all) {
      const key = norm(r.name);
      if (!key || seen.has(key) || simpleSet.has(key)) continue;
      const miss = (r.ingredients || []).filter((x) => !ok(x));
      const extra = (r.buy || []).filter((x) => !ok(x));
      const need = [...new Set([...extra, ...miss])];
      if (need.length > 2) continue;
      seen.add(key);
      if (need.length) buy.push({ ...r, buy: need }); else { const { buy: _b, ...rest } = r; now.push(rest); }
    }
    const cap = (arr) => { const c = {}; return arr.filter((r) => { c[r.cuisine] = (c[r.cuisine] || 0) + 1; return c[r.cuisine] <= 3; }); };
    return { now: cap(now), buy: cap(buy) };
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

  const api = { emptyState, daysInMonth, addDays, diffDays, addLots, toggleChecked, finishShopping, mergeReceipt, combineWithBought, receiptToBought, useOne, useN, useAll, removeItem, removeItemAt, updateLot, useLot, discardLot, wasteRanking, setItem, migrate, renameItem, inventory, defaultExpiry, rememberExpiry, matchRecipes, cooked, addNeeded, parseAiJson, statusOf, CUISINES, SLOTS, cuisineOf, splitRecipes, weekDates, addMeal, removeMeal, reactMeal, likeCount, commentMeal, deleteMealsRange, reconcileAi };
  if (typeof module !== 'undefined') module.exports = api; else root.L = api;
})(this);
