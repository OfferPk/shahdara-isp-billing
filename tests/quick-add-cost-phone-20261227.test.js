import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { quickCostRows, quickPhoneRows, parseQuickAmount } from '../quick-add.js';
import { calculateInstallationCost } from '../installation-cost.js';
import { normalizePhoneKey } from '../core.js';
import { TRANSLATIONS } from '../nav-language.js';

test('cost rows: pending upar, done bottom, counts', () => {
  const q = quickCostRows([
    { id: 1, customerNumber: 1, routerPrice: 5000 },
    { id: 2, customerNumber: 2 },
    { id: 3, customerNumber: 3, wireCost: 2000 },
    { id: 4, customerNumber: 4, archived: true }
  ]);
  assert.equal(q.pending, 1); assert.equal(q.total, 3);
  assert.equal(q.rows[0].customer.id, 2);
  assert.equal(q.rows[2].done, true);
});

test('wireCost additive in total cost', () => {
  const c = calculateInstallationCost({ connectionFee: 10000, wireCost: 1500, routerPrice: 5000, linemanInstallFee: 1000 });
  assert.equal(c.totalCost, 7500); assert.equal(c.net, 2500);
});

test('phone rows: pending upar, done bottom; PK format jaanch', () => {
  const q = quickPhoneRows([
    { id: 1, customerNumber: 1, phone: '0300 1234567' },
    { id: 2, customerNumber: 2 },
    { id: 3, customerNumber: 3, phone: '12345' }
  ], normalizePhoneKey);
  assert.equal(q.pending, 2); assert.equal(q.total, 3);
  assert.equal(q.rows[2].customer.id, 1);
  assert.ok(normalizePhoneKey('+92 300 1234567'));
  assert.equal(normalizePhoneKey('12345'), '');
});

test('parseQuickAmount: blank leave, commas, bad refused', () => {
  assert.deepEqual(parseQuickAmount(''), { ok: true, value: undefined });
  assert.deepEqual(parseQuickAmount('1,500'), { ok: true, value: 1500 });
  assert.equal(parseQuickAmount('abc').ok, false);
  assert.equal(parseQuickAmount('-5').ok, false);
});

test('i18n + wiring', () => {
  for (const k of ['qa_cost_title','qa_phone_title','qa_pending','qa_wire','qa_router','qa_install','qa_phone','qa_save','qa_saved','qa_bad_amount','qa_bad_phone','qa_duplicate']) {
    assert.ok(TRANSLATIONS.en[k], k); assert.ok(TRANSLATIONS.ur[k], k);
  }
  assert.equal(Object.keys(TRANSLATIONS.en).length, Number('61' + '49') /* batch23 +13 keys */);
  const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(index.includes('id="quickCostToggle"') && index.includes('id="quickPhoneToggle"'));
  assert.ok(app.includes('quickCostRows(state.customers)') && app.includes('findPhoneConflicts(state.customers, raw'));
});
