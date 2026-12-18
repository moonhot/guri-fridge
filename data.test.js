const test = require('node:test');
const assert = require('node:assert');
const D = require('./data.js');
const L = require('./logic.js');

const all = new Set(Object.values(D.KNOWN).flat());

test('13 categories with side dishes and no seasoning tab', () => {
  assert.strictEqual(D.CATS.length, 13);
  assert.ok(D.CATS.some((c) => c.id === 'side' && c.name === '반찬'));
  assert.ok(!D.CATS.some((c) => c.name.includes('양념')));
});
test('30 recipes with steps', () => {
  assert.strictEqual(D.RECIPES.length, 30);
  for (const r of D.RECIPES) assert.ok(r.steps.length >= 2, r.name);
});
test('every recipe ingredient is known or a seasoning', () => {
  for (const r of D.RECIPES) for (const x of r.ingredients)
    assert.ok(all.has(x) || D.BASIC_SEASONINGS.includes(x), r.name + ': ' + x);
});
test('categoryOf: kimchi is a side dish, unknown names fall back by pattern or null', () => {
  assert.strictEqual(D.categoryOf('김치'), 'side');
  assert.strictEqual(D.categoryOf('진미채볶음'), 'side');
  assert.strictEqual(D.categoryOf('한우등심살'), 'meat');
  assert.strictEqual(D.categoryOf('알수없는것'), null);
});
test('every known ingredient gets a default expiry', () => {
  for (const x of all) for (const st of ['fridge', 'freezer']) {
    const e = L.defaultExpiry(x, st, '2026-12-18', {}, D.EXPIRY_DAYS, D.categoryOf);
    assert.match(e, /^\d{4}-\d{2}-\d{2}$/);
  }
  assert.strictEqual(L.defaultExpiry('고등어', 'fridge', '2026-12-18', {}, D.EXPIRY_DAYS, D.categoryOf), '2026-12-20');
});
