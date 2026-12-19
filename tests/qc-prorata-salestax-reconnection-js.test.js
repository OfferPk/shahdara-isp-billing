// QC prorata/sales-tax/reconnection JS batch (20 fixes): Urdu-digit and
// comma figures count, placeholder/hex/boolean figures never invent
// money, locked/archived/voided spellings hold ('false' stays live),
// CSV formula guard, duplicate waiver id refused. Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeProrataSheet, prorataPriceCents, prorataSheetCheck, prorataSheetCsv, removeProrataSheet, validProrataDate } from '../prorata-sheet.js';
import { formatSalesTaxAmount, salesTaxCentsForPrice, salesTaxCentsOfBill, salesTaxDashboardRows, salesTaxDashboardTotals, salesTaxForPackage, salesTaxReceiptLine } from '../package-sales-tax.js';
import { addReconnectionFeeWaiver, normalizeReconnectionFee, normalizeReconnectionFeeWaiver, reconnectionFeeCsv, reconnectionFeeHtml, upsertReconnectionFee, validReconnectionFeeDate } from '../reconnection-fees.js';

const sheet = (o = {}) => ({ id: 'PS-1', customerId: 'C-76', customerName: 'Fake Customer', eventType: 'join', eventDate: '2026-11-10', billMonth: '2026-11', monthlyPriceCents: 200000, ...o });
const fee = (o = {}) => ({ id: 'RF-1', customerId: 'CUST-76', customerName: 'Fake Customer', suspensionId: 'SUSP-1', billId: 'BILL-2026-11', billLine: 'Reconnection fee', feeCents: 50000, dateCharged: '2026-11-05', reason: '', ...o });

test('1 prorata Urdu-digit date/month canonicalise and charge 21 days', () => {
  const s = normalizeProrataSheet(sheet({ eventDate: '۲۰۲۶-۱۱-۱۰', billMonth: '۲۰۲۶-۱۱' }));
  assert.equal(s.eventDate, '2026-11-10'); assert.equal(s.billMonth, '2026-11'); assert.equal(s.daysCharged, 21);
  assert.equal(validProrataDate('۲۰۲۶-۱۱-۱۰'), true);
});
test('2 prorata price text: Urdu/comma rupees and Urdu cents, hex refused', () => {
  assert.equal(prorataPriceCents({ monthlyPrice: '۲٬۰۰۰' }), 200000);
  assert.equal(prorataPriceCents({ monthlyPriceCents: '۲۰۰۰۰۰' }), 200000);
  assert.equal(prorataPriceCents({ monthlyPrice: '0x7d0' }), null);
});
test('3 prorata daysCharged Urdu counts; boolean/hex never fake a day count', () => {
  assert.equal(normalizeProrataSheet(sheet({ eventType: 'leave', daysCharged: '۲۱' })).daysCharged, 21);
  assert.equal(normalizeProrataSheet(sheet({ daysCharged: true })).daysCharged, 21);
  assert.equal(normalizeProrataSheet(sheet({ eventType: 'leave', daysCharged: '0xa' })).daysCharged, 10);
});
test('4 prorata locked spellings hold; written false stays editable', () => {
  assert.equal(normalizeProrataSheet(sheet({ locked: 'true', billId: 'B-1' })).locked, true);
  assert.equal(normalizeProrataSheet(sheet({ locked: 'false', billId: 'B-1' })).locked, false);
  assert.equal(removeProrataSheet([sheet({ locked: 'yes', billId: 'B-1' })], 'PS-1'), null);
});
test('5 prorata placeholder ids refused; event type case/space canonical', () => {
  assert.equal(normalizeProrataSheet(sheet({ id: '—' })), null);
  assert.equal(normalizeProrataSheet(sheet({ customerId: 'N/A' })), null);
  assert.equal(normalizeProrataSheet(sheet({ eventType: ' Join ' })).eventType, 'join');
});
test('6 prorata stored amount as Urdu text stays recorded and mismatch flags', () => {
  const s = normalizeProrataSheet(sheet({ amountCents: '۱۲۳۴۵۶' }));
  assert.equal(s.amountCents, 123456); assert.equal(prorataSheetCheck(s).matches, false);
});
test('7 prorata CSV formula guard on name and note', () => {
  const csv = prorataSheetCsv([sheet({ customerName: '=2+5', note: '@SUM(A1)' })]);
  assert.ok(csv.includes('"\'=2+5"')); assert.ok(csv.includes('"\'@SUM(A1)"'));
});
test('8 sales-tax price Urdu/comma counts; hex/placeholder null', () => {
  assert.equal(salesTaxCentsForPrice('۱٬۵۰۰'), 29300);
  assert.equal(salesTaxCentsForPrice('0x5dc'), null);
  assert.equal(salesTaxCentsForPrice('—'), null);
});
test('9 sales-tax bill cents and format read Urdu/comma text; hex null', () => {
  assert.equal(salesTaxCentsOfBill({ salesTaxCents: '۱۹٬۵۰۰' }), 19500);
  assert.equal(salesTaxCentsOfBill({ salesTaxCents: '0x4c2c' }), null);
  assert.equal(formatSalesTaxAmount('۱۹۵۰۰'), 'PKR 195');
});
test('10 first-month-waived Urdu amount suppresses the tax line', () => {
  assert.equal(salesTaxReceiptLine({ salesTaxCents: 19500, firstMonthWaivedAmount: '۱٬۰۰۰' }), null);
});
test('11 archived spelling excluded; written false stays listed', () => {
  const rows = salesTaxDashboardRows([
    { id: '1', name: 'A Fake', archived: 'true', monthlySellingAmount: 1000 },
    { id: '2', name: 'B Fake', archived: 'false', monthlySellingAmount: 1000 },
  ], '2026-11');
  assert.deepEqual(rows.map((r) => r.customerId), ['2']);
});
test('12 dashboard finds live bill: Urdu month, voided skipped, false live', () => {
  const rows = salesTaxDashboardRows([{ id: '1', name: 'A Fake', monthlySellingAmount: 1000, bills: [
    { month: '2026-11', salesTaxCents: 19500, voided: 'true' },
    { month: '۲۰۲۶-۱۱', salesTaxCents: 31200, voided: 'false' },
  ] }], '2026-11');
  assert.equal(rows[0].billTaxCents, 31200);
});
test('13 dashboard totals count text cents; null rows are not customers', () => {
  assert.deepEqual(salesTaxDashboardTotals([{ taxCents: '۱۹۵۰۰', billTaxCents: '19,500' }, null, { taxCents: null, billTaxCents: null }]),
    { derivedTotalCents: 19500, chargedTotalCents: 19500, customerCount: 2, taxedCustomerCount: 1, noPackageCount: 1 });
});
test('14 package id fullwidth/space/case resolves', () => {
  assert.equal(salesTaxForPackage('５mbps-200gb').taxCents, 39000);
  assert.equal(salesTaxForPackage(' 5MBPS-200GB ').taxCents, 39000);
});
test('15 reconnection fee text counts; boolean/hex cents refused', () => {
  assert.equal(normalizeReconnectionFee(fee({ feeCents: undefined, feeAmount: '۵۰۰' })).feeCents, 50000);
  assert.equal(normalizeReconnectionFee(fee({ feeCents: true })), null);
  assert.equal(normalizeReconnectionFee(fee({ feeCents: '0xc350' })), null);
  assert.equal(normalizeReconnectionFee(fee({ feeCents: '۵۰۰۰۰' })).feeCents, 50000);
});
test('16 reconnection placeholder suspension/approval/reason refused', () => {
  assert.equal(normalizeReconnectionFee(fee({ suspensionId: '—' })), null);
  assert.equal(normalizeReconnectionFeeWaiver({ id: 'W1', feeId: 'RF-1', approvalId: 'N/A', reason: '—', date: '2026-11-06' }), null);
  const list = upsertReconnectionFee([], fee());
  assert.equal(upsertReconnectionFee(list, fee({ id: 'RF-2', reason: '—' })).length, 1);
});
test('17 reconnection Urdu-digit date canonicalises', () => {
  assert.equal(validReconnectionFeeDate('۲۰۲۶-۱۱-۰۵'), true);
  assert.equal(normalizeReconnectionFee(fee({ dateCharged: '۲۰۲۶-۱۱-۰۵' })).dateCharged, '2026-11-05');
});
test('18 reconnection CSV formula guard on reason and bill line', () => {
  const csv = reconnectionFeeCsv([fee({ reason: '=cmd', billLine: '@SUM(A1)' })], []);
  assert.ok(csv.includes("'=cmd")); assert.ok(csv.includes("'@SUM(A1)"));
});
test('19 reconnection object id refused; waived written false shows no WAIVED', () => {
  assert.equal(normalizeReconnectionFee(fee({ id: {} })), null);
  assert.ok(!reconnectionFeeHtml(fee(), 'false').includes('WAIVED'));
});
test('20 duplicate waiver id for another fee refused, not silently dropped later', () => {
  const fees = [fee(), fee({ id: 'RF-2', suspensionId: 'SUSP-2' })];
  const w1 = addReconnectionFeeWaiver(fees, [], { id: 'W1', feeId: 'RF-1', approvalId: 'A1', reason: 'Goodwill', date: '2026-11-06' });
  assert.equal(addReconnectionFeeWaiver(fees, w1, { id: 'W1', feeId: 'RF-2', approvalId: 'A2', reason: 'Goodwill', date: '2026-11-06' }).length, 1);
});
