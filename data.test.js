const test = require('node:test');
const assert = require('node:assert');
const D = require('./data.js');
const L = require('./logic.js');

const all = new Set(Object.values(D.CATEGORIES).flat());

test('8 categories', () => assert.strictEqual(Object.keys(D.CATEGORIES).length, 8));
test('30 recipes with steps', () => {
  assert.strictEqual(D.RECIPES.length, 30);
  for (const r of D.RECIPES) assert.ok(r.steps.length >= 2, r.name);
});
test('every recipe ingredient is in the dictionary or basics', () => {
  for (const r of D.RECIPES) for (const x of r.ingredients)
    assert.ok(all.has(x) || D.BASIC_SEASONINGS.includes(x), r.name + ': ' + x);
});
test('every ingredient gets a sensible default expiry', () => {
  for (const x of all) for (const st of ['fridge', 'freezer']) {
    const e = L.defaultExpiry(x, st, '2026-12-18', {}, D.EXPIRY_DAYS, D.categoryOf);
    assert.match(e, /^\d{4}-\d{2}-\d{2}$/);
  }
  assert.strictEqual(L.defaultExpiry('고등어', 'fridge', '2026-12-18', {}, D.EXPIRY_DAYS, D.categoryOf), '2026-12-20');
});
