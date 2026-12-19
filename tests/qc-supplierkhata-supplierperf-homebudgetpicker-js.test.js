// QC supplier-khata / supplier-performance / home-budget-picker JS batch.
// Pattern-fake data only. 20 counted fixes, one pin each.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  addSupplierPayout, addSupplierPurchase, buildSupplierPurchaseFields,
  formatSupplierPKR, nextSupplierPurchaseId, sanitizeSupplierKhata,
  supplierExpenseCategory, supplierPaidTotal, supplierPayable,
  syncSupplierKhataExpenses,
} from '../supplier-khata.js';
import {
  findSupplierPerformanceNote, normalizeSupplierPerformanceList,
  normalizeSupplierPerformanceNote, supplierPerformanceCsv,
  supplierPerformanceSuppliers, supplierPerformancesForSupplier,
  validSupplierPerformanceDate,
} from '../supplier-performance.js';

const buy = (o = {}) => ({
  supplierName: 'Fixture Traders', itemId: 'router', qty: 2,
  totalBillPKR: 10000, amountPaidNowPKR: 4000, date: '2026-10-05', ...o,
});
const note = (o = {}) => ({
  id: 'SP-1', supplier: 'Fibre House', item: 'Cable drums',
  promisedDate: '2026-11-01', deliveredDate: '2026-11-02',
  quality: 'Good', recordedBy: 'Saad', ...o,
});

test('1 purchase money strict: bool/array/hex/scientific/valueOf refuse, Urdu/fullwidth fold', () => {
  for (const v of [true, [10000], '0x2710', '1e4', { valueOf: () => 10000 }]) {
    assert.throws(() => buildSupplierPurchaseFields(buy({ totalBillPKR: v, amountPaidNowPKR: 0 })));
  }
  for (const v of [true, [4000], '0xfa0', '4e3']) {
    assert.throws(() => buildSupplierPurchaseFields(buy({ amountPaidNowPKR: v })));
  }
  assert.equal(buildSupplierPurchaseFields(buy({ totalBillPKR: '۱۰٬۰۰۰', amountPaidNowPKR: '۴۰۰۰' })).totalBillPKR, 10000);
  assert.equal(buildSupplierPurchaseFields(buy({ totalBillPKR: '１０,０００', amountPaidNowPKR: 0 })).totalBillPKR, 10000);
});

test('2 payout money strict: bool/array/hex/scientific refuse, Urdu fold', () => {
  const { records } = addSupplierPurchase([], buy({ amountPaidNowPKR: 0 }));
  for (const v of [true, [500], '0x1f4', '5e2']) {
    assert.throws(() => addSupplierPayout(records, 'SUP-101', { amountPKR: v, date: '2026-10-06' }));
  }
  assert.equal(addSupplierPayout(records, 'SUP-101', { amountPKR: '۵۰۰', date: '2026-10-06' }).payout.amountPKR, 500);
});

test('3 sanitize: fake stored bill/payment amounts drop, Urdu string amounts keep', () => {
  const clean = sanitizeSupplierKhata([
    { purchaseId: 'SUP-101', supplierName: 'A', itemId: 'router', qty: 1, totalBillPKR: true, date: '2026-10-01', payments: [] },
    { purchaseId: 'SUP-102', supplierName: 'B', itemId: 'router', qty: 1, totalBillPKR: '0x2710', date: '2026-10-01', payments: [] },
    { purchaseId: 'SUP-103', supplierName: 'C', itemId: 'router', qty: 1, totalBillPKR: '۱۰۰۰۰', date: '2026-10-01', payments: [
      { payoutId: 'SUP-103-P1', kind: 'upfront', date: '2026-10-01', amountPKR: '۴۰۰۰' },
      { payoutId: 'SUP-103-P2', kind: 'payout', date: '2026-10-02', amountPKR: true },
    ] },
  ]);
  assert.equal(clean.length, 1);
  assert.equal(clean[0].totalBillPKR, 10000);
  assert.equal(clean[0].payments.length, 1);
  assert.equal(clean[0].payments[0].amountPKR, 4000);
});

test('4 placeholder/invisible supplier refused, CR/LF/tab collapse to one line', () => {
  for (const v of ['​‍', '---', 'N/A', 'unknown', '...']) {
    assert.throws(() => buildSupplierPurchaseFields(buy({ supplierName: v })));
  }
  assert.equal(sanitizeSupplierKhata([{ supplierName: '---', itemId: 'router', qty: 1, totalBillPKR: 100, date: '2026-10-01' }]).length, 0);
  assert.equal(buildSupplierPurchaseFields(buy({ supplierName: 'Fixture\r\nTraders\tCo' })).supplierName, 'Fixture Traders Co');
});

test('5 duplicate purchaseId is one purchase, expense mirror posts once', () => {
  const row = { purchaseId: 'SUP-101', supplierName: 'A', itemId: 'router', qty: 1, totalBillPKR: 1000, date: '2026-10-01',
    payments: [{ payoutId: 'SUP-101-P1', kind: 'upfront', date: '2026-10-01', amountPKR: 400 }] };
  assert.equal(sanitizeSupplierKhata([row, { ...row, supplierName: 'B' }]).length, 1);
  assert.equal(syncSupplierKhataExpenses([], [row, { ...row }]).expenses.length, 1);
});

test('6 voided/archived/cancelled payments never count, UPFRONT kind folds', () => {
  const clean = sanitizeSupplierKhata([{ purchaseId: 'SUP-101', supplierName: 'A', itemId: 'router', qty: 1, totalBillPKR: 10000, date: '2026-10-01', payments: [
    { payoutId: 'SUP-101-P1', kind: 'VOIDED', date: '2026-10-01', amountPKR: 3000 },
    { payoutId: 'SUP-101-P2', kind: 'archived', date: '2026-10-01', amountPKR: 2000 },
    { payoutId: 'SUP-101-P3', kind: 'Cancelled', date: '2026-10-01', amountPKR: 1000 },
    { payoutId: 'SUP-101-P4', kind: 'UPFRONT', date: '2026-10-01', amountPKR: 4000 },
  ] }]);
  assert.equal(clean[0].payments.length, 1);
  assert.equal(clean[0].payments[0].kind, 'upfront');
  assert.equal(supplierPayable(clean[0]), 6000);
});

test('7 format/paid-total: fake, negative and Infinity amounts never show or count, Urdu folds', () => {
  assert.equal(formatSupplierPKR(true), 'Rs. 0');
  assert.equal(formatSupplierPKR([5000]), 'Rs. 0');
  assert.equal(formatSupplierPKR('0x1388'), 'Rs. 0');
  assert.equal(formatSupplierPKR(Infinity), 'Rs. 0');
  assert.equal(formatSupplierPKR('۶۵۰۰'), 'Rs. 6,500');
  assert.equal(supplierPaidTotal({ payments: [
    { amountPKR: 1000 }, { amountPKR: -400 }, { amountPKR: true },
    { amountPKR: '0x10' }, { amountPKR: Infinity }, { amountPKR: '۵۰۰' },
  ] }), 1500);
});

test('8 modal escapeHtml escapes < > and both quotes with the right entities', () => {
  const src = readFileSync(new URL('../supplier-khata.js', import.meta.url), 'utf8');
  assert.ok(src.includes("replace(/</g, '&lt;')"));
  assert.ok(src.includes("replace(/>/g, '&gt;')"));
  assert.ok(src.includes('replace(/"/g, \'&quot;\')'));
  assert.ok(src.includes("replace(/'/g, '&#39;')"));
});

test('9 expense category trims/folds item id, proto keys safe; huge forged purchase id ignored', () => {
  assert.equal(supplierExpenseCategory(' Router '), 'Routers');
  assert.equal(supplierExpenseCategory('__proto__'), 'Other expenses');
  assert.equal(supplierExpenseCategory('constructor'), 'Other expenses');
  assert.equal(nextSupplierPurchaseId([{ purchaseId: 'SUP-99999999999999999999' }, { purchaseId: 'SUP-105' }]), 'SUP-106');
});

test('10 performance placeholder/invisible fields refused, placeholder quality clears', () => {
  for (const o of [{ supplier: '---' }, { supplier: '​' }, { item: 'N/A' }, { recordedBy: 'unknown' }]) {
    assert.equal(normalizeSupplierPerformanceNote(note(o)), null);
  }
  assert.equal(normalizeSupplierPerformanceNote(note({ quality: '---' })).quality, '');
});

test('11 performance CR/LF/tab collapse so text and CSV stay one line per note', () => {
  const n = normalizeSupplierPerformanceNote(note({ supplier: 'Fibre\r\nHouse', quality: 'good\tbut\nlate' }));
  assert.equal(n.supplier, 'Fibre House');
  assert.equal(n.quality, 'good but late');
  assert.equal(supplierPerformanceCsv([note({ quality: 'a\r\nb' })]).split('\n').length, 2);
});

test('12 performance duplicate id case-variant counts once, find folds case', () => {
  assert.equal(normalizeSupplierPerformanceList([note(), note({ id: 'sp-1', supplier: 'Other' })]).length, 1);
  assert.equal(findSupplierPerformanceNote([note()], ' sp-1 ')?.id, 'SP-1');
});

test('13 performance natural duplicate under a second id counts once', () => {
  assert.equal(normalizeSupplierPerformanceList([note(), note({ id: 'SP-9', supplier: ' fibre  house ' })]).length, 1);
});

test('14 performance CSV formula cells guarded even quoted, plain negative exempt', () => {
  const csv = supplierPerformanceCsv([note({ supplier: '=2+5', item: '+cmd', quality: '-5', recordedBy: '@x' })]);
  assert.ok(csv.includes('"\'=2+5"'));
  assert.ok(csv.includes('"\'+cmd"'));
  assert.ok(csv.includes('"\'@x"'));
  assert.ok(csv.includes('"-5"'));
  assert.ok(!csv.includes('"\'-5"'));
});

test('15 performance supplier canonical fold for list and filter', () => {
  const rows = [note(), note({ id: 'SP-2', supplier: 'FIBRE  HOUSE', item: 'ONU units' }), note({ id: 'SP-3', supplier: 'Cable Traders' })];
  assert.deepEqual(supplierPerformanceSuppliers(rows), ['Fibre House', 'Cable Traders']);
  assert.equal(supplierPerformancesForSupplier(rows, ' fibre   house ').length, 2);
});

test('16 performance dates fold Urdu/fullwidth digits, year 0000 refused', () => {
  assert.equal(validSupplierPerformanceDate('۲۰۲۶-۱۱-۰۱'), true);
  assert.equal(normalizeSupplierPerformanceNote(note({ promisedDate: '２０２６-１１-０１' })).promisedDate, '2026-11-01');
  assert.equal(validSupplierPerformanceDate('0000-01-01'), false);
});

// --- home-budget-picker fake DOM ---
function el(id) {
  return { id, hidden: false, textContent: '', dataset: {}, _l: {},
    addEventListener(t, f) { (this._l[t] ||= []).push(f); },
    dispatchEvent(ev) { (this._l[ev.type] || []).forEach((f) => f(ev)); return true; },
    click() { this.dispatchEvent({ type: 'click' }); },
    focus() { this._focused = true; } };
}
function selectEl(id, opts, val) {
  const e = el(id);
  e.options = opts.map(([v, t, c]) => ({ value: v, textContent: t, dataset: c === undefined ? {} : { count: String(c) } }));
  e.selectedIndex = Math.max(0, opts.findIndex((o) => o[0] === val));
  let current = val;
  Object.defineProperty(e, 'value', {
    get: () => current,
    set: (v) => { current = v; const i = e.options.findIndex((o) => o.value === v); if (i >= 0) e.selectedIndex = i; },
    configurable: true,
  });
  return e;
}
async function pickerSetup(monthOpts, catOpts) {
  const els = {};
  const reg = (e) => { els[e.id] = e; return e; };
  reg(selectEl('homeBudgetMonthFilter', monthOpts, 'all')).hidden = true;
  reg(selectEl('homeBudgetCategoryFilter', catOpts, 'all')).hidden = true;
  reg(el('homeBudgetMonthTrigger')); reg(el('homeBudgetMonthTriggerLabel'));
  reg(el('homeBudgetCategoryTrigger')); reg(el('homeBudgetCategoryTriggerLabel'));
  const prev = globalThis.document;
  globalThis.document = { getElementById: (id) => els[id] || null };
  const mod = await import('../home-budget-picker.js');
  return { els, mod, restore: () => { globalThis.document = prev; } };
}

test('17 picker count strict: hex/scientific/negative refuse, Urdu digit folds', async () => {
  const calls = [];
  const { els, mod, restore } = await pickerSetup(
    [['all', 'All months', '0x10'], ['2026-12', 'December 2026', '1e3'],
     ['2026-11', 'November 2026', '-5'], ['2026-10', 'October 2026', '۲']],
    [['all', 'All categories', 8]]);
  try {
    mod.setupHomeBudgetPickers({ openPicker: (c) => calls.push(c) });
    els.homeBudgetMonthTrigger.click();
    const o = calls[0].options;
    assert.equal(o.find((x) => x.value === 'all').count, 0);
    assert.equal(o.find((x) => x.value === '2026-12').count, 0);
    assert.equal(o.find((x) => x.value === '2026-11').count, 0);
    assert.equal(o.find((x) => x.value === '2026-10').count, 2);
  } finally { restore(); }
});

test('18 picker duplicate option value once, invisible-label option skipped', async () => {
  const calls = [];
  const { els, mod, restore } = await pickerSetup(
    [['all', 'All months', 8], ['2026-12', 'December 2026', 3],
     ['2026-12', 'December dup', 3], ['2026-09', '​', 1]],
    [['all', 'All categories', 8]]);
  try {
    mod.setupHomeBudgetPickers({ openPicker: (c) => calls.push(c) });
    els.homeBudgetMonthTrigger.click();
    const vals = calls[0].options.map((x) => x.value);
    assert.equal(vals.filter((v) => v === '2026-12').length, 1);
    assert.ok(!vals.includes('2026-09'));
  } finally { restore(); }
});

test('19 picker forged pick refused; double setup still opens once per tap', async () => {
  const calls = [];
  const { els, mod, restore } = await pickerSetup(
    [['all', 'All months', 8], ['2026-11', 'November 2026', 5]],
    [['all', 'All categories', 8]]);
  try {
    mod.setupHomeBudgetPickers({ openPicker: (c) => calls.push(c) });
    mod.setupHomeBudgetPickers({ openPicker: (c) => calls.push(c) });
    els.homeBudgetMonthTrigger.click();
    assert.equal(calls.length, 1);
    let changes = 0;
    els.homeBudgetMonthFilter.addEventListener('change', () => { changes += 1; });
    calls[0].onSelect('2099-01');
    calls[0].onSelect(true);
    calls[0].onSelect({ valueOf: () => '2026-11' });
    assert.equal(els.homeBudgetMonthFilter.value, 'all');
    assert.equal(changes, 0);
    calls[0].onSelect('2026-11');
    assert.equal(els.homeBudgetMonthFilter.value, '2026-11');
    assert.equal(changes, 1);
  } finally { restore(); }
});

test('20 picker empty options fall back to the native select, never an empty sheet', async () => {
  const calls = [];
  const { els, mod, restore } = await pickerSetup([], [['all', 'All categories', 1]]);
  try {
    mod.setupHomeBudgetPickers({ openPicker: (c) => calls.push(c) });
    els.homeBudgetMonthTrigger.click();
    assert.equal(calls.length, 0);
    assert.equal(els.homeBudgetMonthFilter.hidden, false);
    assert.equal(els.homeBudgetMonthTrigger.hidden, true);
  } finally { restore(); }
});
