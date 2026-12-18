/**
 * add-customer-tariff-js.test.js — Add Customer tariff/package JS batch.
 *
 * 20 verified fixes across bulk-tariff-updater.js, applied-price.js and
 * package-catalog.js (the package/price JS that serves Add Customer's
 * package price). Pattern-fake data only. Each fix was probe-verified
 * failing on the previous main before the change.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyBulkTariffUpdate, buildTariffNoticeQueue, buildTariffNoticeText,
  buildTariffPreview, listTariffMatches, nextTariffMonth,
  setupBulkTariffDialog, tariffEffectiveMonth, tariffMonthLabel,
  tariffNoticeCopyText, validateTariffNewRate
} from '../bulk-tariff-updater.js';
import {
  appliedPriceCsv, appliedPriceText, billDateForApplied,
  checkAppliedPrice, normalizeAppliedPrice, validAppliedDate
} from '../applied-price.js';
import {
  billPackageById, billPackageByLabel, classifyPackagePrice,
  createBillPackageSnapshot, dataLimitFromPackageLabel,
  effectiveBillPackage, validateBillPackageSnapshot
} from '../package-catalog.js';

const REF = new Date('2026-10-15T12:00:00+05:00'); // PKT month 2026-10
const PKG = '5mbps-200gb'; // '5Mbps / 200GB' @ Rs 2,000

function customer(overrides = {}) {
  return {
    id: 'c1', customerNumber: 1, name: 'Fake One', phone: '03001234567',
    mohalla: 'FAKE', serviceStatus: 'active', archived: false,
    isFreeConnection: false, packageSpeed: '5Mbps / 200GB',
    monthlySellingAmount: 2000, monthlyPriceSchedule: [],
    billingStartMonth: '2026-10', packageHistory: [], bills: [],
    ...overrides
  };
}

test('F1 tariff rate accepts Urdu/Arabic digits, commas, Arabic decimal, Rs prefix', () => {
  assert.equal(validateTariffNewRate('۲۲۰۰', 2000), 2200);
  assert.equal(validateTariffNewRate('٢٢٠٠', 2000), 2200);
  assert.equal(validateTariffNewRate('2,200', 2000), 2200);
  assert.equal(validateTariffNewRate('Rs 2,200', 2000), 2200);
  assert.equal(validateTariffNewRate('٢٢٠٠٫٥٠', 2000), 2200.5);
  const preview = buildTariffPreview(
    { customers: [customer()] },
    { packageId: PKG, currentRate: '۲۰۰۰', newRate: '۲۲۰۰' }, REF);
  assert.equal(preview.rows.length, 1);
  assert.equal(preview.newRate, 2200);
});

test('F2 tariff rate rejects hex/bool/exponent/array and rounds paisa to 2dp', () => {
  for (const bad of ['0x898', true, '2.2e3', [2200], { valueOf: () => 2200 }, '2200abc']) {
    assert.throws(() => validateTariffNewRate(bad, 2000), /greater than zero/, String(bad));
  }
  assert.equal(validateTariffNewRate('2200.005', 2000), 2200.01);
  assert.equal(validateTariffNewRate(2200.004, 2000), 2200);
});

test('F3 garbage/zero current-fee filter never widens to match-any-fee', () => {
  const state = { customers: [customer(), customer({ id: 'c2', customerNumber: 2, monthlySellingAmount: 1800 })] };
  assert.throws(
    () => buildTariffPreview(state, { packageId: PKG, currentRate: 'abc', newRate: 2200 }, REF),
    /current-fee filter is not a valid fee/);
  assert.throws(
    () => buildTariffPreview(state, { packageId: PKG, currentRate: '0', newRate: 2200 }, REF),
    /current-fee filter is not a valid fee/);
  assert.equal(listTariffMatches(state, { packageId: PKG, currentRate: 'abc' }).rows.length, 0);
  // Blank still means open filter, exactly as before.
  assert.equal(listTariffMatches(state, { packageId: PKG, currentRate: '' }).rows.length, 2);
});

test('F4 month keys validate: no 2026-14 / undefined label, Urdu month reads', () => {
  assert.equal(nextTariffMonth('2026-13'), null);
  assert.equal(nextTariffMonth('garbage'), null);
  assert.equal(nextTariffMonth('2026-12'), '2027-01');
  assert.equal(tariffMonthLabel('2026-13'), '2026-13');
  assert.equal(tariffMonthLabel('۲۰۲۶-۱۱'), 'November 2026');
});

test('F5 effective month survives null/non-array bills and Urdu bill month', () => {
  assert.equal(tariffEffectiveMonth(customer({ bills: [null] }), REF), '2026-10');
  assert.equal(tariffEffectiveMonth(customer({ bills: '2026-10' }), REF), '2026-10');
  assert.equal(tariffEffectiveMonth(customer({ bills: [{ month: '۲۰۲۶-۱۰' }] }), REF), '2026-11');
  assert.equal(tariffEffectiveMonth(customer({ bills: [{ month: '2026-10' }] }), REF), '2026-11');
});

test('F6 duplicate customer id updates once; id-less row never matches', () => {
  const state = { customers: [customer(), customer(), customer({ id: undefined, customerNumber: 9 })] };
  const { rows } = listTariffMatches(state, { packageId: PKG });
  assert.equal(rows.length, 1);
  const result = applyBulkTariffUpdate(state, { packageId: PKG, newRate: 2200 }, REF);
  assert.equal(result.applied.length, 1);
  assert.equal(result.failed.length, 0);
  const freeDup = listTariffMatches(
    { customers: [customer({ isFreeConnection: true }), customer({ isFreeConnection: true })] },
    { packageId: PKG });
  assert.equal(freeDup.freeSkipped, 1);
});

test('F7 match sort handles string/Urdu customer numbers, invalid last', () => {
  const state = { customers: [
    customer({ id: 'c10', customerNumber: '10' }),
    customer({ id: 'c2', customerNumber: '۲' }),
    customer({ id: 'cx', customerNumber: 'x' }),
    customer({ id: 'c1', customerNumber: 1 })
  ] };
  assert.deepEqual(
    listTariffMatches(state, { packageId: PKG }).rows.map(r => r.customerId),
    ['c1', 'c2', 'c10', 'cx']);
});

test('F8 notice text: Urdu rates format (never PKR NaN), newlines collapse', () => {
  const text = buildTariffNoticeText({
    name: 'Fake\nOne', packageLabel: '5Mbps /\n200GB',
    oldRate: '۲۰۰۰', newRate: '۲۲۰۰', effectiveMonth: '2026-11'
  });
  assert.ok(text.startsWith('Assalam o Alaikum Fake One!'));
  assert.ok(text.includes('PKR 2,000 se PKR 2,200'));
  assert.ok(!text.includes('NaN'));
  assert.ok(!text.includes('\n'));
  const bad = buildTariffNoticeText({ name: '', packageLabel: 'P', oldRate: 'x', newRate: null, effectiveMonth: '2026-11' });
  assert.ok(!bad.includes('NaN'));
});

test('F9 notice queue/copy guard non-array, null rows, duplicates, #undefined', () => {
  assert.deepEqual(buildTariffNoticeQueue('x'), []);
  const row = { customerId: 'c1', customerNumber: 1, name: 'Fake One', phone: '03001234567', packageLabel: 'P', oldRate: 2000, newRate: 2200, effectiveMonth: '2026-11' };
  assert.equal(buildTariffNoticeQueue([row, { ...row }, null, 'junk']).length, 1);
  assert.equal(tariffNoticeCopyText('x'), '');
  assert.equal(tariffNoticeCopyText([{ name: 'Fake One', text: 'hi' }, null]), 'Fake One: hi');
});

test('F10 dialog: double apply click applies once, double open does not throw', () => {
  const els = {};
  const mk = (id) => els[id] ??= {
    id, value: '', textContent: '', innerHTML: '', hidden: false, disabled: false,
    options: [], listeners: {},
    addEventListener(ev, fn) { this.listeners[ev] = fn; },
    appendChild() {}
  };
  const dialog = mk('bulkTariffDialog');
  dialog.open = false;
  let showModalCalls = 0;
  dialog.showModal = () => { if (dialog.open) throw new Error('already open'); dialog.open = true; showModalCalls++; };
  dialog.close = () => { dialog.open = false; };
  globalThis.document = {
    getElementById: (id) => mk(id),
    createElement: () => ({ value: '', textContent: '' })
  };
  try {
    let updates = 0;
    const state = { customers: [customer()] };
    const ctl = setupBulkTariffDialog(() => state, { onUpdateState: () => { updates++; } });
    ctl.open(); ctl.open(); // second open must not throw
    assert.equal(showModalCalls, 1);
    els.tariffPackageSelect.value = PKG;
    els.tariffCurrentRateInput.value = '';
    els.tariffNewRateInput.value = '2200';
    els.tariffPreviewBtn.listeners.click();
    els.tariffApplyBtn.listeners.click();
    els.tariffApplyBtn.listeners.click(); // double-tap
    assert.equal(updates, 1);
  } finally {
    delete globalThis.document;
  }
});

test('F11 applied price accepts Urdu digits and thousand commas', () => {
  const rec = normalizeAppliedPrice({
    id: 'a1', customerId: 'c1', billId: 'b1', packageKey: '5mbps',
    priceApplied: '۲٬۲۰۰', effectiveDate: '2026-11-01', billMonth: '2026-11'
  });
  assert.equal(rec.priceApplied, 2200);
  assert.equal(normalizeAppliedPrice({
    id: 'a1', customerId: 'c1', billId: 'b1', packageKey: 'x',
    priceApplied: '2,200', effectiveDate: '2026-11-01', billMonth: '2026-11'
  }).priceApplied, 2200);
});

test('F12 applied price rejects hex/exponent/bool amounts', () => {
  for (const bad of ['0x898', '2.2e3', true, [2200]]) {
    assert.equal(normalizeAppliedPrice({
      id: 'a1', customerId: 'c1', billId: 'b1', packageKey: 'x',
      priceApplied: bad, effectiveDate: '2026-11-01', billMonth: '2026-11'
    }), null, String(bad));
  }
});

test('F13 applied dates: Urdu digits normalize, year 0000 rejected', () => {
  assert.equal(validAppliedDate('۲۰۲۶-۱۱-۰۱'), true);
  assert.equal(validAppliedDate('0000-01-01'), false);
  assert.equal(billDateForApplied('۲۰۲۶-۱۱'), '2026-11-01');
  assert.equal(billDateForApplied('0000-11'), null);
  const rec = normalizeAppliedPrice({
    id: 'a1', customerId: 'c1', billId: 'b1', packageKey: 'x',
    priceApplied: 2200, effectiveDate: '۲۰۲۶-۱۱-۰۱', billMonth: '۲۰۲۶-۱۱'
  });
  assert.equal(rec.effectiveDate, '2026-11-01');
  assert.equal(rec.billDate, '2026-11-01');
});

test('F14 applied CSV neutralizes formula cells and quotes CR', () => {
  const csv = appliedPriceCsv([{
    id: 'a1', customerId: '=cmd', billId: 'b\r1', packageKey: '+x',
    priceApplied: 2200, effectiveDate: '2026-11-01', billMonth: '2026-11'
  }]);
  const line = csv.split('\n')[1];
  assert.ok(line.startsWith("'=cmd,"), line);
  assert.ok(line.includes('"b\r1"'), line);
  assert.ok(line.includes(",'+x,"), line);
});

test('F15 history check compares cents and reads Urdu history amounts', () => {
  const rec = { id: 'a1', customerId: 'c1', billId: 'b1', packageKey: 'x', priceApplied: 0.1 + 0.2, effectiveDate: '2026-11-01', billMonth: '2026-11' };
  assert.equal(checkAppliedPrice(rec, [{ packageKey: 'x', amount: 0.3, effectiveDate: '2026-10-01' }]).status, 'matches');
  const rec2 = { ...rec, priceApplied: 2200 };
  assert.equal(checkAppliedPrice(rec2, [{ packageKey: 'x', amount: '۲۲۰۰', effectiveDate: '۲۰۲۶-۱۰-۰۱' }]).status, 'matches');
});

test('F16 applied text never crashes on a check without expected price', () => {
  const rec = { id: 'a1', customerId: 'c1', billId: 'b1', packageKey: 'x', priceApplied: 2200, effectiveDate: '2026-11-01', billMonth: '2026-11' };
  const text = appliedPriceText(rec, { status: 'disagrees', expected: null });
  assert.ok(text.includes('disagrees with price history'));
  assert.ok(!text.includes('null'));
});

test('F17 applied record keeps numeric ledger ids as text', () => {
  const rec = normalizeAppliedPrice({
    id: 7, customerId: 42, billId: 9, packageKey: 'x',
    priceApplied: 2200, effectiveDate: '2026-11-01', billMonth: '2026-11'
  });
  assert.equal(rec.id, '7');
  assert.equal(rec.customerId, '42');
  assert.equal(rec.billId, '9');
});

test('F18 package label/id resolve Urdu digits, dash/underscore, case, spaces', () => {
  assert.equal(billPackageByLabel('۵Mbps / ۲۰۰GB').id, PKG);
  assert.equal(billPackageByLabel('5Mbps-200GB').id, PKG);
  assert.equal(billPackageByLabel('5Mbps_200GB').id, PKG);
  assert.equal(billPackageById(' 5MBPS-200GB ').id, PKG);
  assert.equal(billPackageById(''), null);
  assert.equal(billPackageByLabel('9Mbps / 999GB'), null);
});

test('F19 effective package + classify read Urdu/comma fee, reject hex/bool', () => {
  assert.equal(effectiveBillPackage({ monthlySellingAmount: '۲۰۰۰', packageSpeed: '' }).id, PKG);
  assert.equal(effectiveBillPackage({ monthlySellingAmount: '2,000', packageSpeed: '' }).id, PKG);
  assert.equal(effectiveBillPackage({ monthlySellingAmount: '0x7d0', packageSpeed: '' }), null);
  assert.equal(classifyPackagePrice('۲۲۰۰'), 'Limited');
  assert.equal(classifyPackagePrice('2,200'), 'Limited');
  assert.equal(classifyPackagePrice(true), '');
  assert.equal(classifyPackagePrice('0x898'), '');
});

test('F20 data limit + snapshot read Urdu/comma/text numbers', () => {
  assert.equal(dataLimitFromPackageLabel('Custom ۲۰۰ GB'), '200 GB');
  assert.equal(dataLimitFromPackageLabel('Custom 1,000 GB'), '1000 GB');
  const snap = createBillPackageSnapshot(PKG);
  assert.deepEqual(
    validateBillPackageSnapshot({ ...snap, nominalPrice: '۲٬۰۰۰', speedMbps: '5' }),
    snap);
  assert.equal(validateBillPackageSnapshot({ ...snap, nominalPrice: '0x7d0' }), null);
  assert.equal(validateBillPackageSnapshot({ ...snap, nominalPrice: 9999 }), null);
});
