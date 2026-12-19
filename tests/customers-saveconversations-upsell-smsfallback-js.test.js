/**
 * customers-saveconversations-upsell-smsfallback-js.test.js
 * Customers list JS batch (20 fixes): placeholder, duplicate,
 * Urdu-digit, enum/status fold, strict-money and CSV-formula guards
 * across save-conversations (Plan 58), upsell-optimizer (SISP-59)
 * and sms-fallback (SISP-76). Pattern-fake data only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validSaveDate, normalizeSaveConversation, filterSaveConversations,
  saveSummaryText, saveCsv,
} from '../save-conversations.js';
import {
  buildUpsellCandidates, buildUpsellSummary, buildUpgradeOfferText,
  countSlowSpeedComplaints, currentPackageInfo, isSlowSpeedText,
  nextUpgradeTier, onTimePaidStreak,
} from '../upsell-optimizer.js';
import { calculatePaymentAllocations } from '../core.js';
import {
  normalizeSmsPhone, buildSmsReceiptBody, buildSmsReminderBody, buildSmsUrl,
} from '../sms-fallback.js';

const base = { id: 'save-1', customerId: 'c1', customerName: 'Ayesha  Khan', conversationDate: '2026-11-01', exitReason: 'price', offer: 'package_change', outcome: 'still_deciding', note: 'note' };
const cust = (o = {}) => ({ id: 'c1', customerNumber: 1, name: 'Test  Customer', phone: '03001234567', mohalla: 'BARRIAN', serviceStatus: 'active', archived: false, isFreeConnection: false, packageSpeed: '5Mbps / 200GB', monthlySellingAmount: 2000, monthlyPriceSchedule: [], bills: [], incidents: [], ...o });
const ticket = (id, customerId = 'c1', o = {}) => ({ id, customerId, faultPreset: 'Slow Speed / High Attenuation', customFault: '', note: '', status: 'Resolved', ...o });
const REF = new Date('2026-10-15T12:00:00+05:00');

test('1 save: placeholder id/customer/link refused', () => {
  assert.equal(normalizeSaveConversation({ ...base, id: '-' }), null);
  assert.equal(normalizeSaveConversation({ ...base, customerId: 'N/A' }), null);
  assert.equal(normalizeSaveConversation({ ...base, outcome: 'accepted_stayed', fulfilledChangeLink: '—' }), null);
});
test('2 save: offer/outcome/reason fold, filter fold', () => {
  const r = normalizeSaveConversation({ ...base, offer: ' Package Change ', outcome: 'STILL-DECIDING', exitReason: ' Price ' });
  assert.equal(r.offer, 'package_change'); assert.equal(r.outcome, 'still_deciding'); assert.equal(r.exitReason, 'price');
  assert.equal(filterSaveConversations([base], { offer: 'PACKAGE CHANGE', outcome: 'All' }).length, 1);
});
test('3 save: Urdu-digit date folds, year 0000 and impossible refused', () => {
  assert.equal(validSaveDate('۲۰۲۶-۱۱-۰۱'), '2026-11-01');
  assert.equal(validSaveDate('0000-01-01'), null);
  assert.equal(normalizeSaveConversation({ ...base, conversationDate: '۲۰۲۶-۰۲-۳۰' }), null);
});
test('4 save: junk-typed date/reason refused, not silently blank', () => {
  assert.equal(normalizeSaveConversation({ ...base, conversationDate: 20261101 }), null);
  assert.equal(normalizeSaveConversation({ ...base, exitReason: 7 }), null);
});
test('5 save: customer name extra spaces collapse', () => {
  assert.equal(normalizeSaveConversation(base).customerName, 'Ayesha Khan');
});
test('6 save: CSV formula guard and CR quoting', () => {
  const csv = saveCsv([{ ...base, customerName: '=2+5', note: '@SUM(A1)\rnext' }]);
  assert.ok(csv.includes("'=2+5")); assert.ok(csv.includes('"\'@SUM(A1)\rnext"'));
});
test('7 save: forged summary never prints', () => {
  assert.equal(saveSummaryText({ total: 3, saved: 99, lost: -1, deciding: 'x' }), 'No save conversations recorded.');
  assert.equal(saveSummaryText({ total: '3', saved: 1, lost: 1, deciding: 1 }), 'No save conversations recorded.');
});
test('8 upsell: archived/free spelling, serviceStatus fold, false stays live', () => {
  assert.equal(buildUpsellCandidates({ customers: [cust({ archived: 'true' })] }, { tickets: [ticket('T1')] }, REF).length, 0);
  assert.equal(buildUpsellCandidates({ customers: [cust({ isFreeConnection: 'yes' })] }, { tickets: [ticket('T1')] }, REF).length, 0);
  assert.equal(buildUpsellCandidates({ customers: [cust({ serviceStatus: ' Active ' })] }, { tickets: [ticket('T1')] }, REF).length, 1);
  assert.equal(buildUpsellCandidates({ customers: [cust({ archived: 'false' })] }, { tickets: [ticket('T1')] }, REF).length, 1);
});
test('9 upsell: blank/placeholder customer id never counts', () => {
  assert.equal(countSlowSpeedComplaints({ id: '', incidents: [] }, { complaints: [{ id: 'X', customerId: '', issueCategory: 'slow' }], tickets: [ticket('T1', '')] }).total, 0);
  assert.equal(buildUpsellCandidates({ customers: [cust({ id: '-' })] }, { tickets: [ticket('T1', '-')] }, REF).length, 0);
});
test('10 upsell: duplicate complaint/ticket/incident ids dedupe', () => {
  const c = countSlowSpeedComplaints(cust({ incidents: [{ id: 'i1', note: 'slow' }, { id: 'i1', note: 'slow' }] }), {
    complaints: [{ id: 'CMP1', customerId: 'c1', issueCategory: 'slow' }, { id: 'CMP1', customerId: 'c1', issueCategory: 'slow' }],
    tickets: [ticket('T1'), ticket('T1')],
  });
  assert.deepEqual(c, { total: 3, register: 1, tickets: 1, incidents: 1 });
});
test('11 upsell: duplicate customers and forged summary gains dedupe', () => {
  assert.equal(buildUpsellCandidates({ customers: [cust(), cust()] }, { tickets: [ticket('T1')] }, REF).length, 1);
  assert.deepEqual(buildUpsellSummary([
    { customerId: 'c1', gainPerMonth: 1000 }, { customerId: 'c1', gainPerMonth: 1000 },
    { customerId: 'c2', gainPerMonth: '0x3e8' }, { customerId: 'c3', gainPerMonth: -50 },
    { customerId: 'c4', gainPerMonth: true },
  ]), { count: 1, totalGainPerMonth: 1000 });
});
test('12 upsell: strict fee, Urdu-digit fee read', () => {
  assert.notEqual(currentPackageInfo(cust({ packageSpeed: '3Mbps / 300GB', monthlySellingAmount: '0x7d0' })).fee, 2000);
  assert.equal(currentPackageInfo(cust({ monthlySellingAmount: true })).fee, 2000);
  assert.equal(currentPackageInfo(cust({ monthlySellingAmount: '۱۶۰۰' })).fee, 1600);
  assert.equal(currentPackageInfo(cust({ monthlySellingAmount: ' 1600 ' })).fee, 1600);
});
test('13 upsell: forged tier/offer amounts never print', () => {
  assert.equal(nextUpgradeTier(5, -100), null);
  assert.equal(nextUpgradeTier(0, 1000), null);
  assert.equal(nextUpgradeTier(5, '0x7d0'), null);
  const t = buildUpgradeOfferText({ customerName: '  Test   Customer ', currentLabel: '5Mbps', currentFee: -2000, targetLabel: '15Mbps', targetPrice: '0xbb8', gainPerMonth: NaN });
  assert.ok(!t.includes('Rs -') && !t.includes('NaN') && t.includes('Test Customer!') && t.includes('Rs 0'));
});
test('14 upsell: streak Urdu-digit month, strict due, one bill per month', () => {
  const bill = (month, due, payments = []) => ({ id: `b-${month}`, month, dueAmount: due, status: 'pending', payments });
  const pay = (id, amt) => ({ id, date: '2026-07-05', amount: amt, method: 'Cash' });
  const c1 = cust({ bills: [bill('۲۰۲۶-۰۷', 2000, [pay('p1', 2000)]), bill('2026-08', 2000, [pay('p2', 2000)]), bill('2026-09', 2000, [pay('p3', 2000)])] });
  assert.equal(onTimePaidStreak(c1, calculatePaymentAllocations({ customers: [c1] }), '2026-10'), 3);
  const c2 = cust({ bills: [bill('2026-07', '0x7d0', [pay('p1', 2000)]), bill('2026-08', 2000, [pay('p2', 2000)]), bill('2026-09', 2000, [pay('p3', 2000)])] });
  assert.equal(onTimePaidStreak(c2, calculatePaymentAllocations({ customers: [c2] }), '2026-10'), 2);
});
test('15 upsell: keyword word boundary', () => {
  assert.equal(isSlowSpeedText('customer went shopping'), false);
  assert.equal(isSlowSpeedText('speedtest theek hai'), false);
  assert.equal(isSlowSpeedText('net slow hai'), true);
  assert.equal(isSlowSpeedText('buffering hoti hai'), true);
});
test('16 upsell: fault preset fold and customerId space trim', () => {
  assert.equal(countSlowSpeedComplaints(cust(), { tickets: [ticket('T1', ' c1 ', { faultPreset: ' slow speed / high attenuation ' })] }).tickets, 1);
});
test('17 sms: strict money, blank/hex/bool/negative never a figure, Urdu digits fold', () => {
  assert.ok(!buildSmsReceiptBody({ customerName: 'Ali', amount: '', balanceDue: '' }).includes('Rs 0'));
  assert.ok(!buildSmsReceiptBody({ customerName: 'Ali', amount: '0xbb8', balanceDue: true }).includes('Rs 3,000'));
  assert.ok(!buildSmsReceiptBody({ customerName: 'Ali', amount: -500, balanceDue: -100 }).includes('Rs -'));
  assert.ok(!buildSmsReminderBody({ customerName: 'Ali', balanceDue: -100 }).includes('Rs -'));
  const body = buildSmsReceiptBody({ customerName: 'Ali', amount: '۳۰۰۰', balanceDue: '۱۵۰۰' });
  assert.ok(body.includes('Rs 3,000') && body.includes('Baqaya: Rs 1,500'));
});
test('18 sms: placeholder/control name and segments stripped', () => {
  const b = buildSmsReceiptBody({ customerName: '-', amount: 1000, balanceDue: 0, receiptNumber: 'R1\nINJECT' });
  assert.ok(!b.includes('Alaikum -') && !b.includes('\n'));
  const r = buildSmsReminderBody({ customerName: 'N/A', balanceDue: 1000, dueText: '5th\nINJECT' });
  assert.ok(!r.includes('N/A,') && !r.includes('\n'));
});
test('19 sms: direct body capped at one segment', () => {
  const u = buildSmsUrl('0300-1234567', 'x'.repeat(300));
  assert.equal(u.valid, true);
  assert.ok(u.body.length <= 160);
  assert.ok(decodeURIComponent(u.url.split('?body=')[1]).length <= 160);
});
test('20 sms: Urdu-digit phone normalizes', () => {
  const norm = normalizeSmsPhone('۰۳۰۰۱۲۳۴۵۶۷');
  assert.equal(norm.valid, true);
  assert.equal(norm.intlDigits, '923001234567');
});
