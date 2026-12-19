const test = require('node:test');
const assert = require('node:assert');
const L = require('./logic.js');

const T = '2026-12-18';
const empty = () => L.emptyState();

test('daysInMonth handles leap years', () => {
  assert.strictEqual(L.daysInMonth(2028, 2), 29);
  assert.strictEqual(L.daysInMonth(2027, 2), 28);
  assert.strictEqual(L.daysInMonth(2026, 12), 31);
});

test('addLots keeps separate lots per expiry', () => {
  let s = empty();
  s = L.addLots(s, { name: '돼지고기', storage: 'freezer', unitAmount: 200, unitLabel: '봉지', count: 2, expiry: '2027-01-30' });
  s = L.addLots(s, { name: '돼지고기', storage: 'freezer', unitAmount: 200, unitLabel: '봉지', count: 1, expiry: '2027-01-10' });
  assert.strictEqual(s.lots.length, 2);
  const inv = L.inventory(s, T).find(i => i.name === '돼지고기');
  assert.strictEqual(inv.total, 3);
  assert.strictEqual(inv.soonest, '2027-01-10');
});

test('useOne takes from the soonest-expiring lot first', () => {
  let s = empty();
  s = L.addLots(s, { name: '돼지고기', storage: 'freezer', unitAmount: 200, unitLabel: '봉지', count: 2, expiry: '2027-01-30' });
  s = L.addLots(s, { name: '돼지고기', storage: 'freezer', unitAmount: 200, unitLabel: '봉지', count: 1, expiry: '2027-01-10' });
  s = L.useOne(s, '돼지고기');
  assert.deepStrictEqual(s.lots.map(l => [l.expiry, l.count]), [['2027-01-30', 2]]);
});

test('using up an item puts it on the used list once, never below zero', () => {
  let s = empty();
  s = L.addLots(s, { name: '우유', storage: 'fridge', unitAmount: 0, unitLabel: '개', count: 1, expiry: '2026-12-25' });
  s = L.useOne(s, '우유');
  s = L.useOne(s, '우유');
  assert.strictEqual(s.lots.length, 0);
  assert.strictEqual(s.shopping.used.length, 1);
  s = L.addLots(s, { name: '우유', storage: 'fridge', unitAmount: 0, unitLabel: '개', count: 1, expiry: '2026-12-25' });
  s = L.useAll(s, '우유');
  assert.strictEqual(s.shopping.used.length, 1);
});

test('inventory status: soon within 2 days, expired before today', () => {
  let s = empty();
  s = L.addLots(s, { name: '대파', storage: 'fridge', unitAmount: 0, unitLabel: '단', count: 1, expiry: '2026-12-19' });
  s = L.addLots(s, { name: '두부', storage: 'fridge', unitAmount: 0, unitLabel: '모', count: 1, expiry: '2026-12-17' });
  s = L.addLots(s, { name: '계란', storage: 'fridge', unitAmount: 0, unitLabel: '개', count: 10, expiry: '2027-01-08' });
  const st = Object.fromEntries(L.inventory(s, T).map(i => [i.name, i.status]));
  assert.deepStrictEqual(st, { 대파: 'soon', 두부: 'expired', 계란: 'ok' });
});

test('defaultExpiry uses table, override, and category fallback', () => {
  const table = { 돼지고기: { fridge: 3, freezer: 30 } };
  assert.strictEqual(L.defaultExpiry('돼지고기', 'fridge', T, {}, table), '2026-12-21');
  assert.strictEqual(L.defaultExpiry('돼지고기', 'freezer', T, {}, table), '2027-01-17');
  assert.strictEqual(L.defaultExpiry('돼지고기', 'fridge', T, { '돼지고기|fridge': 5 }, table), '2026-12-23');
  assert.strictEqual(L.defaultExpiry('모르는것', 'fridge', T, {}, table), '2026-12-25');
});

const R = [
  { name: '계란말이', ingredients: ['계란', '대파', '소금'] },
  { name: '두부조림', ingredients: ['두부', '간장', '대파'] },
  { name: '제육볶음', ingredients: ['돼지고기', '고추장', '양파', '대파'] },
  { name: '어려운요리', ingredients: ['a', 'b', 'c'] },
];

test('matchRecipes: basics always present, expired excluded, almost = 1-2 missing', () => {
  let s = empty();
  s = L.addLots(s, { name: '계란', storage: 'fridge', unitAmount: 0, unitLabel: '개', count: 6, expiry: '2027-01-08' });
  s = L.addLots(s, { name: '대파', storage: 'fridge', unitAmount: 0, unitLabel: '단', count: 1, expiry: '2026-12-19' });
  s = L.addLots(s, { name: '두부', storage: 'fridge', unitAmount: 0, unitLabel: '모', count: 1, expiry: '2026-12-17' });
  s = L.addLots(s, { name: '돼지고기', storage: 'freezer', unitAmount: 200, unitLabel: '봉지', count: 2, expiry: '2027-01-17' });
  const m = L.matchRecipes(R, s, T, ['소금', '간장']);
  assert.deepStrictEqual(m.now.map(r => r.name), ['계란말이']);
  const almost = Object.fromEntries(m.almost.map(a => [a.recipe.name, a.missing]));
  assert.deepStrictEqual(almost, { 두부조림: ['두부'], 제육볶음: ['고추장', '양파'] });
});

test('cooked uses one of each ingredient present; addNeeded groups by recipe', () => {
  let s = empty();
  s = L.addLots(s, { name: '계란', storage: 'fridge', unitAmount: 0, unitLabel: '개', count: 6, expiry: '2027-01-08' });
  s = L.cooked(s, R[0]);
  assert.strictEqual(L.inventory(s, T)[0].total, 5);
  s = L.addNeeded(s, R[2], ['고추장', '양파']);
  s = L.addNeeded(s, R[2], ['고추장', '양파']);
  assert.deepStrictEqual(s.shopping.needed, [{ recipe: '제육볶음', items: ['고추장', '양파'] }]);
});

test('parseAiJson tolerates code fences and rejects garbage', () => {
  assert.strictEqual(L.parseAiJson('헛소리'), null);
  assert.deepStrictEqual(L.parseAiJson('```json\n{"a":1}\n```'), { a: 1 });
  assert.deepStrictEqual(L.parseAiJson('여기요: [1,2]'), [1, 2]);
});

test('useN uses several units across lots, capped at what is there', () => {
  let s = L.emptyState();
  s = L.addLots(s, { name: '돼지고기', storage: 'freezer', unitAmount: 200, unitLabel: '봉지', count: 2, expiry: '2027-01-10' });
  s = L.addLots(s, { name: '돼지고기', storage: 'freezer', unitAmount: 200, unitLabel: '봉지', count: 2, expiry: '2027-01-30' });
  s = L.useN(s, '돼지고기', 3);
  assert.deepStrictEqual(s.lots.map(l => [l.expiry, l.count]), [['2027-01-30', 1]]);
  s = L.useN(s, '돼지고기', 5);
  assert.strictEqual(s.lots.length, 0);
  assert.strictEqual(s.shopping.used.length, 1);
});

test('putting an item in clears it from every shopping list', () => {
  let s = L.emptyState();
  s.shopping.used.push({ name: '대파', date: '2026-12-17' });
  s.shopping.extra = ['대파', '휴지'];
  s.shopping.needed = [{ recipe: '김치찌개', items: ['대파', '두부'] }, { recipe: '라면', items: ['대파'] }];
  s = L.addLots(s, { name: '대파', storage: 'fridge', unitAmount: 0, unitLabel: '단', count: 1, expiry: '2026-12-25' });
  assert.strictEqual(s.shopping.used.length, 0);
  assert.deepStrictEqual(s.shopping.extra, ['휴지']);
  assert.deepStrictEqual(s.shopping.needed, [{ recipe: '김치찌개', items: ['두부'] }]);
});

test('checking keeps items listed; finishing moves only checked ones to bought', () => {
  let s = L.emptyState();
  s.shopping.used = [{ name: '대파', date: '2026-12-17' }, { name: '우유', date: '2026-12-17' }];
  s.shopping.extra = ['사과'];
  s.shopping.needed = [{ recipe: '김치찌개', items: ['두부', '대파'] }];
  s = L.toggleChecked(s, '대파');
  s = L.toggleChecked(s, '사과');
  s = L.toggleChecked(s, '사과');
  s = L.toggleChecked(s, '두부');
  assert.strictEqual(s.shopping.used.length, 2);
  assert.deepStrictEqual(s.shopping.checked.sort(), ['대파', '두부']);
  s = L.finishShopping(s);
  assert.deepStrictEqual(s.shopping.used.map(u => u.name), ['우유']);
  assert.deepStrictEqual(s.shopping.extra, ['사과']);
  assert.deepStrictEqual(s.shopping.needed, []);
  assert.deepStrictEqual(s.recentBought.sort(), ['대파', '두부']);
  assert.deepStrictEqual(s.shopping.checked, []);
});

test('mergeReceipt sums duplicate names and flags bought matches', () => {
  const out = L.mergeReceipt([{ name: '두부', count: 1, unit: '모' }, { name: '두부', count: 2, unit: '모' }, { name: '우유', count: 1, unit: '개' }], ['두부']);
  assert.deepStrictEqual(out.map(i => [i.name, i.count, i.match]), [['두부', 3, true], ['우유', 1, false]]);
});

test('combineWithBought: receipt + bought in one list, duplicates once with receipt data', () => {
  const out = L.combineWithBought(
    [{ name: '두부', count: 1, unit: '모' }, { name: '두부', count: 1, unit: '모' }, { name: '우유', count: 1, unit: '개' }],
    ['두부', '당근'], () => '개');
  assert.deepStrictEqual(out.map(i => [i.name, i.count, i.src]), [['두부', 2, 'both'], ['우유', 1, 'receipt'], ['당근', 1, 'bought']]);
});

test('receiptToBought merges receipt into bought list without duplicates and keeps quantities', () => {
  let s = L.emptyState();
  s.recentBought = ['두부', '당근'];
  s = L.receiptToBought(s, [{ name: '두부', count: 1, unit: '모' }, { name: '두부', count: 1, unit: '모' }, { name: '우유', count: 1, unit: '개' }]);
  assert.deepStrictEqual(s.recentBought, ['두부', '우유', '당근']);
  assert.deepStrictEqual(s.boughtInfo['두부'], { count: 2, unit: '모', src: 'both' });
  assert.deepStrictEqual(s.boughtInfo['우유'], { count: 1, unit: '개', src: 'receipt' });
  s = L.addLots(s, { name: '두부', storage: 'fridge', unitAmount: 0, unitLabel: '모', count: 2, expiry: '2026-12-25' });
  assert.deepStrictEqual(s.recentBought, ['우유', '당근']);
  assert.strictEqual(s.boughtInfo['두부'], undefined);
});

test('receiptToBought also clears bought items from shopping lists', () => {
  let s = L.emptyState();
  s.shopping.used = [{ name: '두부', date: '2026-12-17' }, { name: '당근', date: '2026-12-17' }];
  s.shopping.extra = ['우유'];
  s.shopping.needed = [{ recipe: '김치찌개', items: ['두부'] }];
  s = L.receiptToBought(s, [{ name: '두부', count: 1, unit: '모' }, { name: '우유', count: 1, unit: '개' }]);
  assert.deepStrictEqual(s.shopping.used.map(u => u.name), ['당근']);
  assert.deepStrictEqual(s.shopping.extra, []);
  assert.deepStrictEqual(s.shopping.needed, []);
});

test('removeItem deletes without adding to used list; updateLot edits or removes a lot', () => {
  let s = L.emptyState();
  s = L.addLots(s, { name: '두부', storage: 'fridge', unitAmount: 0, unitLabel: '모', count: 2, expiry: '2026-12-25' });
  s = L.addLots(s, { name: '고기', storage: 'fridge', unitAmount: 200, unitLabel: '봉지', count: 3, expiry: '2026-12-20' });
  s = L.removeItem(s, '두부');
  assert.strictEqual(s.lots.filter(l => l.name === '두부').length, 0);
  assert.strictEqual(s.shopping.used.length, 0);
  const id = s.lots[0].id;
  s = L.updateLot(s, id, { count: 5, expiry: '2027-01-20', storage: 'freezer' });
  assert.deepStrictEqual([s.lots[0].count, s.lots[0].expiry, s.lots[0].storage], [5, '2027-01-20', 'freezer']);
  s = L.updateLot(s, id, { count: 0 });
  assert.strictEqual(s.lots.length, 0);
  assert.strictEqual(s.shopping.used.length, 0);
});

// ---- v2 ----
const T2 = '2026-12-19';
function seed() {
  let s = L.emptyState();
  s = L.addLots(s, { name: '돼지고기', storage: 'fridge', unitAmount: 0, unitLabel: '팩', count: 1, expiry: '2026-12-21' });
  s = L.addLots(s, { name: '돼지고기', storage: 'freezer', unitAmount: 200, unitLabel: '봉지', count: 2, expiry: '2027-01-20' });
  s = L.addLots(s, { name: '소불고기', storage: 'freezer', unitAmount: 300, unitLabel: '봉지', count: 1, expiry: '2027-01-10' });
  s = L.addLots(s, { name: '소불고기', storage: 'freezer', unitAmount: 450, unitLabel: '봉지', count: 1, expiry: '2027-01-15' });
  return s;
}

test('inventory shows the same item in each storage separately', () => {
  const inv = L.inventory(seed(), T2).filter(i => i.name === '돼지고기');
  assert.deepStrictEqual(inv.map(i => [i.storage, i.total]).sort(), [['freezer', 2], ['fridge', 1]]);
});

test('useLot takes from the chosen lot only', () => {
  let s = seed();
  const big = s.lots.find(l => l.name === '소불고기' && l.unitAmount === 450);
  s = L.useLot(s, big.id, 1);
  assert.deepStrictEqual(s.lots.filter(l => l.name === '소불고기').map(l => l.unitAmount), [300]);
  assert.strictEqual(s.shopping.used.length, 0);
  s = L.useLot(s, s.lots.find(l => l.name === '소불고기').id, 5);
  assert.strictEqual(s.lots.some(l => l.name === '소불고기'), false);
  assert.deepStrictEqual(s.shopping.used.map(u => u.name), ['소불고기']);
});

test('discardLot removes, logs waste, and wasteRanking counts it', () => {
  let s = seed();
  const id = s.lots.find(l => l.name === '돼지고기' && l.storage === 'fridge').id;
  s = L.discardLot(s, id, 1, T2);
  assert.strictEqual(s.waste.length, 1);
  assert.deepStrictEqual(s.waste[0], { name: '돼지고기', count: 1, unitLabel: '팩', unitAmount: 0, date: T2 });
  s = L.discardLot(s, s.lots.find(l => l.name === '소불고기').id, 1, '2026-12-20');
  s = L.discardLot(s, s.lots.find(l => l.name === '돼지고기').id, 1, '2026-12-22');
  const r = L.wasteRanking(s);
  assert.deepStrictEqual(r.map(x => [x.name, x.times, x.last]), [['돼지고기', 2, '2026-12-22'], ['소불고기', 1, '2026-12-20']]);
});

test('migrate fills the registry without overwriting, renameItem renames everywhere', () => {
  let s = seed();
  s.items = { 소불고기: { cat: 'meat', emoji: '🥩' } };
  s.shopping.used.push({ name: '진미채', date: T2 });
  s = L.migrate(s, (n) => (n === '돼지고기' ? 'meat' : null));
  assert.deepStrictEqual(s.items['돼지고기'], { cat: 'meat' });
  assert.deepStrictEqual(s.items['진미채'], { cat: 'etc' });
  assert.deepStrictEqual(s.items['소불고기'], { cat: 'meat', emoji: '🥩' });
  s.overrides['소불고기|freezer'] = 40;
  s = L.renameItem(s, '소불고기', '소불고기(양념)');
  assert.strictEqual(s.lots.filter(l => l.name === '소불고기(양념)').length, 2);
  assert.deepStrictEqual(s.items['소불고기(양념)'], { cat: 'meat', emoji: '🥩' });
  assert.strictEqual(s.items['소불고기'], undefined);
  assert.strictEqual(s.overrides['소불고기(양념)|freezer'], 40);
  s = L.setItem(s, '돼지고기', { emoji: '🐖' });
  assert.deepStrictEqual(s.items['돼지고기'], { cat: 'meat', emoji: '🐖' });
});

test('removeItemAt removes only that storage', () => {
  let s = L.removeItemAt(seed(), '돼지고기', 'fridge');
  assert.deepStrictEqual(s.lots.filter(l => l.name === '돼지고기').map(l => l.storage), ['freezer']);
});

// ---- v3: 요리 분류·식단 ----
test('cuisineOf: 짜장→중식, 파스타→양식, 카레→기타, 된장찌개→한식', () => {
  assert.equal(L.cuisineOf('짜장면'), 'chi');
  assert.equal(L.cuisineOf('토마토 파스타'), 'wes');
  assert.equal(L.cuisineOf('카레라이스'), 'etc');
  assert.equal(L.cuisineOf('된장찌개'), 'kor');
});
test('splitRecipes: cuisine 필드 우선, 없으면 이름으로', () => {
  let s = L.emptyState();
  s = L.addLots(s, { name: '계란', storage: 'fridge', unitAmount: null, unitLabel: '개', count: 3, expiry: '2026-12-30' });
  const rs = [{ name: '계란말이', ingredients: ['계란'], steps: [] }, { name: '오믈렛X', cuisine: 'chi', ingredients: ['계란', '우유'], steps: [] }];
  const r = L.splitRecipes(rs, s, '2026-12-19', []);
  assert.equal(r.now.kor[0].name, '계란말이');
  assert.equal(r.buy.chi[0].recipe.name, '오믈렛X');
  assert.deepEqual(r.buy.chi[0].missing, ['우유']);
});
test('weekDates: 월요일부터 7일', () => {
  const w = L.weekDates('2026-12-19'); // 토요일
  assert.equal(w[0], '2026-12-14'); assert.equal(w[6], '2026-12-20'); assert.equal(w.length, 7);
});
test('식단 추가·좋아요 토글·댓글·삭제', () => {
  let s = L.emptyState();
  s = L.addMeal(s, '2026-12-19', 'd', { name: '김치찌개', emoji: '🍲', by: '문학' });
  s = L.addMeal(s, '2026-12-19', 'd', { name: '외식' });
  const id = s.meals['2026-12-19'].d[0].id;
  s = L.reactMeal(s, '2026-12-19', 'd', id, 'a@x', 1);
  s = L.reactMeal(s, '2026-12-19', 'd', id, 'b@x', -1);
  assert.equal(L.likeCount(s.meals['2026-12-19'].d[0], 1), 1);
  s = L.reactMeal(s, '2026-12-19', 'd', id, 'a@x', 1); // 다시 누르면 취소
  assert.equal(L.likeCount(s.meals['2026-12-19'].d[0], 1), 0);
  s = L.commentMeal(s, '2026-12-19', 'd', id, '승현', '  좋아  ', 't');
  s = L.commentMeal(s, '2026-12-19', 'd', id, '승현', '   ', 't');
  assert.deepEqual(s.meals['2026-12-19'].d[0].comments.map((c) => c.text), ['좋아']);
  const id2 = s.meals['2026-12-19'].d[1].id; assert.notEqual(id, id2);
  s = L.removeMeal(s, '2026-12-19', 'd', id); s = L.removeMeal(s, '2026-12-19', 'd', id2);
  assert.equal(s.meals['2026-12-19'], undefined);
});
test('deleteMealsRange: 기간 안의 날짜만 지움', () => {
  let s = L.emptyState();
  for (const d of ['2026-12-01', '2026-12-10', '2026-12-20']) s = L.addMeal(s, d, 'l', { name: 'x' });
  const r = L.deleteMealsRange(s, '2026-12-05', '2026-12-15');
  assert.equal(r.days, 1); assert.deepEqual(Object.keys(r.state.meals).sort(), ['2026-12-01', '2026-12-20']);
});

test('reconcileAi: 없는 재료 있으면 이것만 사면으로, 3개↑ 모자라면 빼고, 굽기 요리 빼기', () => {
  const ai = {
    now: [
      { name: '목살 김치찌개', cuisine: 'kor', ingredients: ['목살', '김치', '대파', '고춧가루'] },
      { name: '냉동 샤브샤브 칼국수', cuisine: 'kor', ingredients: ['샤브샤브', '칼국수면'] },
      { name: '고등어 구이', cuisine: 'kor', ingredients: ['고등어'] },
      { name: '짬뽕', cuisine: 'chi', ingredients: ['오징어', '홍합', '중화면', '청경채'] },
    ],
    buy: [
      { name: '두부조림', cuisine: 'kor', ingredients: ['두부', '간장'], buy: [] },
      { name: '목살 김치찌개', cuisine: 'kor', ingredients: ['목살'], buy: ['두부'] },
    ],
  };
  const r = L.reconcileAi(ai, ['목살', '김치', '대파', '냉동 샤브샤브', '고등어', '오징어', '두부'], ['고춧가루', '간장'], ['고등어 구이']);
  assert.deepEqual(r.now.map((x) => x.name), ['목살 김치찌개', '두부조림']);
  assert.deepEqual(r.buy.map((x) => x.name + ':' + x.buy.join('/')), ['냉동 샤브샤브 칼국수:칼국수면']);
});
