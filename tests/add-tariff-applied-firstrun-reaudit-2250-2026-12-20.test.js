/**
 * add-tariff-applied-firstrun-reaudit-2250-2026-12-20.test.js — Add
 * Customer tariff/applied-price/first-run re-audit (Slot 4, 22:50 PKT).
 * 20 probe-verified fixes: archived/free/status spellings, identity
 * fold (stored id never rewritten), placeholder ids, slash bill-month
 * rate lock, bill-style fee suffixes, throwing getters, placeholder
 * notice/record fields, slash/datetime + absurd-year dates, package
 * key punctuation, placeholder business setup, surrogate-safe cap,
 * fullwidth phone, fresh-count fold and shortcut fold.
 * Pattern-fake data only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyBulkTariffUpdate, buildTariffNoticeQueue, buildTariffNoticeText,
  buildTariffPreview, listTariffMatches, tariffEffectiveMonth,
  tariffNoticeCopyText, validateTariffNewRate
} from '../bulk-tariff-updater.js';
import {
  appliedPricesForCustomer, checkAppliedPrice, findAppliedPrice,
  normalizeAppliedPrice, normalizeAppliedPriceList, validAppliedDate
} from '../applied-price.js';
import {
  businessSetupChecklist, emptyBusinessHtml, isFreshBusiness,
  sanitizeBusinessName, shortcutActionFromUrl, validateOwnerPhone
} from '../first-run.js';

const REF = new Date('2026-10-15T12:00:00+05:00');
const PKG = '5mbps-200gb';
const cust = (o = {}) => ({
  id: 'c1', customerNumber: 1, name: 'Pattern Fake', phone: '03001234567',
  mohalla: 'Pattern Mohalla', serviceStatus: 'active', archived: false,
  isFreeConnection: false, packageSpeed: '5Mbps / 200GB',
  monthlySellingAmount: 2000, monthlyPriceSchedule: [],
  billingStartMonth: '2026-10', packageHistory: [], bills: [], ...o
});
const rec = (o = {}) => ({
  id: 'a1', customerId: 'c1', billId: 'b1', packageKey: '5mbps-200gb',
  packageLabel: '5Mbps / 200GB', priceApplied: 2000,
  effectiveDate: '2026-10-01', billDate: '2026-10', ...o
});

test('1 archived spellings never tariff-update', () => {
  for (const v of ['yes', 'true', 1, 'archived', 'haan']) {
    assert.equal(listTariffMatches({ customers: [cust({ archived: v })] }, { packageId: PKG }).rows.length, 0, String(v));
  }
  assert.equal(listTariffMatches({ customers: [cust({ archived: 'no' })] }, { packageId: PKG }).rows.length, 1);
});

test('2 FREE spellings are skipped and counted, never charged', () => {
  for (const v of ['yes', 'haan', 'FREE.', 1, 'free', 'muft']) {
    const r = listTariffMatches({ customers: [cust({ isFreeConnection: v })] }, { packageId: PKG });
    assert.deepEqual([r.rows.length, r.freeSkipped], [0, 1], String(v));
  }
});

test('3 active status spellings match, gone spellings do not', () => {
  for (const v of ['Active', 'ACTIVE ', ' active.', 'فعال']) {
    assert.equal(listTariffMatches({ customers: [cust({ serviceStatus: v })] }, { packageId: PKG }).rows.length, 1, v);
  }
  for (const v of ['disconnected.', 'suspended', 'inactive']) {
    assert.equal(listTariffMatches({ customers: [cust({ serviceStatus: v })] }, { packageId: PKG }).rows.length, 0, v);
  }
});

test('4 same customer under id 9 / 09 updates once, stored id kept', () => {
  const state = { customers: [cust({ id: 9 }), cust({ id: '09', customerNumber: 2 }), cust({ id: ' 9 ', customerNumber: 3 })] };
  const { rows } = listTariffMatches(state, { packageId: PKG });
  assert.deepEqual(rows.map((r) => r.customerId), [9]);
  const queue = buildTariffNoticeQueue([
    { customerId: 9, customerNumber: 1, name: 'Pattern Fake', phone: '03001234567', packageLabel: 'x', oldRate: 2000, newRate: 2200, effectiveMonth: '2026-11' },
    { customerId: '09', customerNumber: 1, name: 'Pattern Fake', phone: '03001234567', packageLabel: 'x', oldRate: 2000, newRate: 2200, effectiveMonth: '2026-11' }
  ]);
  assert.equal(queue.length, 1);
});

test('5 placeholder customer id never matches', () => {
  const state = { customers: [cust({ id: 'unknown' }), cust({ id: 'N/A', customerNumber: 2 }), cust({ id: '-', customerNumber: 3 })] };
  assert.equal(listTariffMatches(state, { packageId: PKG }).rows.length, 0);
});

test('6 slash/datetime bill month keeps the rate lock', () => {
  assert.equal(tariffEffectiveMonth(cust({ bills: [{ month: '2026/10' }] }), REF), '2026-11');
  assert.equal(tariffEffectiveMonth(cust({ bills: [{ month: '2026-10-01' }] }), REF), '2026-11');
  assert.equal(tariffEffectiveMonth(cust({ bills: [{ month: '2026-09' }] }), REF), '2026-10');
});

test('7 bill-style fee suffixes read as the fee, garbage still refused', () => {
  assert.equal(validateTariffNewRate('2,200/-', 2000), 2200);
  assert.equal(validateTariffNewRate('2200 PKR', 2000), 2200);
  assert.equal(validateTariffNewRate('Rs. 2,200 only', 2000), 2200);
  assert.equal(validateTariffNewRate('۲۲۰۰ روپے', 2000), 2200);
  assert.throws(() => validateTariffNewRate('2200abc', 2000), /greater than zero/);
  assert.throws(() => validateTariffNewRate(true, 2000), /greater than zero/);
});

test('8 throwing getter skips one row, batch and rollback survive', () => {
  const bad = {};
  Object.defineProperty(bad, 'id', { get() { throw new Error('boom'); } });
  assert.equal(listTariffMatches({ customers: [bad, cust()] }, { packageId: PKG }).rows.length, 1);
  const c = cust();
  Object.defineProperty(c, 'bills', { get() { throw new Error('boom'); } });
  assert.equal(buildTariffPreview({ customers: [c] }, { packageId: PKG, newRate: 2200 }, REF).rows.length, 1);
  // A refused fee writes nothing at all.
  const state = { customers: [cust()] };
  assert.throws(() => applyBulkTariffUpdate(state, { packageId: PKG, newRate: 'garbage' }, REF), /greater than zero/);
  assert.equal(state.customers[0].monthlySellingAmount, 2000);
});

test('9 placeholder name/package/number never reach the notice', () => {
  const text = buildTariffNoticeText({ name: 'unknown', packageLabel: 'N/A', oldRate: 2000, newRate: 2200, effectiveMonth: '2026-11' });
  assert.ok(text.startsWith('Assalam o Alaikum! '));
  assert.ok(!text.includes('unknown') && !text.includes('N/A'));
  assert.equal(tariffNoticeCopyText([{ customerNumber: 'unknown', name: 'N/A', text: 'hi' }]), 'hi');
});

test('10 placeholder applied-price ids are no record', () => {
  assert.equal(normalizeAppliedPrice(rec({ id: 'unknown' })), null);
  assert.equal(normalizeAppliedPrice(rec({ customerId: 'N/A' })), null);
  assert.equal(normalizeAppliedPrice(rec({ billId: '-' })), null);
  assert.equal(normalizeAppliedPrice(rec({ packageKey: 'unknown', packageLabel: 'unknown' })), null);
});

test('11 applied identity folds 9 / 09, stored id kept', () => {
  assert.equal(normalizeAppliedPriceList([rec({ id: 9 }), rec({ id: '09' }), rec({ id: ' 9 ' })]).length, 1);
  assert.equal(findAppliedPrice([rec({ id: '09' })], 9).id, '09');
  assert.equal(appliedPricesForCustomer([rec({ customerId: '09' })], 9).length, 1);
});

test('12 slash/datetime applied dates normalize, absurd years refused', () => {
  assert.equal(normalizeAppliedPrice(rec({ effectiveDate: '2026/10/01' })).effectiveDate, '2026-10-01');
  assert.equal(normalizeAppliedPrice(rec({ effectiveDate: '2026-10-01T10:00:00' })).effectiveDate, '2026-10-01');
  assert.equal(validAppliedDate('9999-12-31'), false);
  assert.equal(validAppliedDate('0001-01-01'), false);
  assert.equal(normalizeAppliedPrice(rec({ effectiveDate: '9999-12-31' })), null);
});

test('13 applied amount suffix/prefix shapes read, bool/hex refused', () => {
  assert.equal(normalizeAppliedPrice(rec({ priceApplied: '2,000/-' })).priceApplied, 2000);
  assert.equal(normalizeAppliedPrice(rec({ priceApplied: 'Rs 2,000' })).priceApplied, 2000);
  assert.equal(normalizeAppliedPrice(rec({ priceApplied: '2000 PKR' })).priceApplied, 2000);
  assert.equal(normalizeAppliedPrice(rec({ priceApplied: true })), null);
  assert.equal(normalizeAppliedPrice(rec({ priceApplied: '0x7d0' })), null);
});

test('14 package key punctuation still matches price history', () => {
  const check = checkAppliedPrice(rec(), [{ packageKey: '5Mbps / 200GB!', amount: 2000, effectiveDate: '2026-09-01' }]);
  assert.equal(check.status, 'matches');
  assert.equal(normalizeAppliedPrice(rec({ packageLabel: 'unknown' })).packageLabel, '');
});

test('15 throwing getter in record/history skips safely', () => {
  const bad = {};
  Object.defineProperty(bad, 'id', { get() { throw new Error('boom'); } });
  assert.equal(normalizeAppliedPriceList([bad, rec()]).length, 1);
  const h = { packageKey: '5mbps-200gb', effectiveDate: '2026-09-01' };
  Object.defineProperty(h, 'amount', { get() { throw new Error('boom'); } });
  assert.equal(checkAppliedPrice(rec(), [h]).status, 'unverifiable');
});

test('16 placeholder business setup is never done or displayed', () => {
  for (const v of ['UNKNOWN!', 'نامعلوم', 'unkn\u0640own', 'ｎ／ａ', 'not set.', 'TBD', '- -']) {
    assert.equal(sanitizeBusinessName(v), 'Shahdara Fiber Net', v);
  }
  const list = businessSetupChecklist({
    digitalSettings: { ownerAccountTitle: 'UNKNOWN!', ownerPhone: 'unknown' },
    receiptFooter: { footerText: 'نامعلوم' }
  });
  assert.deepEqual(list.steps.map((s) => s.done), [false, false, false]);
  assert.ok(!emptyBusinessHtml({ checklist: { steps: [{ label: 'unknown', detail: 'N/A', done: true }] } }).includes('unknown'));
});

test('17 business name cap never splits a surrogate pair', () => {
  const s = sanitizeBusinessName('a'.repeat(99) + '\u{1F600}xyz');
  assert.ok(s.isWellFormed());
  assert.ok(s.endsWith('\u{1F600}'));
});

test('18 fullwidth/ALM owner phone validates, placeholder is empty', () => {
  assert.deepEqual(validateOwnerPhone('０３００１２３４５６７'), { valid: true, normalized: '03001234567', reason: null });
  assert.equal(validateOwnerPhone('0300\u061C1234567').valid, true);
  assert.equal(validateOwnerPhone('unknown!').reason, 'empty');
});

test('19 checklist getter safe and fresh count folds zero spellings', () => {
  const settings = {};
  Object.defineProperty(settings, 'ownerPhone', { get() { throw new Error('boom'); } });
  assert.equal(businessSetupChecklist({ digitalSettings: settings }).doneCount, 0);
  for (const v of ['00', '０', '0.0']) assert.equal(isFreshBusiness({ customerCount: v }), true, v);
  assert.equal(isFreshBusiness({ customerCount: '01' }), false);
});

test('20 shortcut underscore/encoded/fullwidth forms resolve', () => {
  assert.equal(shortcutActionFromUrl('./#add_customer'), 'add-customer');
  assert.equal(shortcutActionFromUrl('./#add%2Dcustomer'), 'add-customer');
  assert.equal(shortcutActionFromUrl('./#ＡＤＤ-ＣＵＳＴＯＭＥＲ'), 'add-customer');
  assert.equal(shortcutActionFromUrl('./#unknown-thing'), null);
});
