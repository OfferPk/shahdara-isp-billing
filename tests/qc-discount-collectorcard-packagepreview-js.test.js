import test from 'node:test';
import assert from 'node:assert/strict';

import {
  validDiscountExpiryDate,
  normalizeDiscountExpiry,
  findDiscountExpiry,
  recordDiscountExpiry,
  removeDiscountExpiry,
  discountExpiriesWithinWindow,
  discountExpiryText,
  discountExpiryHtml,
  discountExpiryCsv,
} from '../discount-expiry.js';
import {
  calculateCollectorCard,
  collectorCardSectionHtml,
} from '../dashboard-collector-card.js';
import {
  buildPackageChangePreview,
  packageChangePreviewSummaryText,
  packageChangePreviewHtml,
  packageChangePreviewCsv,
  findPackageChangePreview,
  recordPackageChangePreview,
  removePackageChangePreview,
} from '../package-change-preview.js';

// Pattern-fake data only: no real customer, amount, or date record.
const REF = new Date('2026-12-19T12:00:00Z');
const TODAY = '2026-12-19';
const note = {
  id: 'DE-1', discountRef: 'PROMO-EID', expiryDate: '2026-12-31',
  affected: 'Mohalla Bani', lastDiscountedBill: 'Dec 2026 bill', noticeDraft: '',
};
const cust = (over = {}) => ({
  id: 'c1', mohalla: 'BANI',
  bills: [{ month: '2026-12', dueAmount: 2000, payments: [{ date: TODAY, amount: 1000, collectedBy: 'Saad' }] }],
  ...over,
});
const card = (customers, assignments = [{ id: 'a1', mohalla: 'BANI', collector: 'Saad' }]) =>
  calculateCollectorCard({ customers }, REF, assignments);
const row = (summary, name = 'Saad') => summary.collectors.find((entry) => entry.name === name);
const prev = (over = {}) => buildPackageChangePreview({
  customerId: 'c1', customerName: 'Ahmed', currentPackage: '10 Mbps',
  proposedPackage: '20 Mbps', currentPrice: 1500, proposedPrice: 2500,
  effectiveDate: '2026-12-01', billMonth: '2026-12', ...over,
});

test('1 discount expiry: Urdu/fullwidth digit date folds canonical', () => {
  assert.equal(normalizeDiscountExpiry({ ...note, expiryDate: '۲۰۲۶-۱۲-۳۱' }).expiryDate, '2026-12-31');
  assert.equal(validDiscountExpiryDate('２０２６-１２-３１'), true);
});

test('2 discount expiry: placeholder fields refused, placeholder draft emptied', () => {
  assert.equal(normalizeDiscountExpiry({ ...note, affected: '-' }), null);
  assert.equal(normalizeDiscountExpiry({ ...note, discountRef: 'N/A' }), null);
  assert.equal(normalizeDiscountExpiry({ ...note, lastDiscountedBill: '—' }), null);
  assert.equal(normalizeDiscountExpiry({ ...note, noticeDraft: '-' }).noticeDraft, '');
});

test('3 discount expiry: numeric id is the same record as its string form', () => {
  const list = recordDiscountExpiry([], { ...note, id: 7 });
  assert.equal(list[0].id, '7');
  assert.equal(findDiscountExpiry(list, '7').id, '7');
  assert.equal(recordDiscountExpiry(list, { ...note, id: '7' }).length, 1);
  assert.equal(removeDiscountExpiry(list, 7).length, 0);
});

test('4 discount expiry: raw half-formed note never prints undefined', () => {
  assert.equal(discountExpiryText({ discountRef: 'PROMO' }), 'No discount expiry note.');
  assert.equal(discountExpiryHtml({}), '<p>No discount expiry note.</p>');
  assert.equal(discountExpiryText({ ...note, expiryDate: '۲۰۲۶-۱۲-۳۱' }).includes('undefined'), false);
});

test('5 discount expiry: CSV formula cells defused and CR quoted', () => {
  const csv = discountExpiryCsv([{ ...note, discountRef: '=SUM(A1:A9)', affected: 'Bani\rMohalla' }]);
  assert.ok(csv.includes("'=SUM(A1:A9)"));
  assert.ok(csv.includes('"Bani\rMohalla"'));
});

test('6 discount expiry: single quote escaped, Urdu-digit window works', () => {
  assert.ok(discountExpiryHtml({ ...note, affected: "O'Brien" }).includes('&#39;'));
  assert.equal(discountExpiriesWithinWindow([note], '۲۰۲۶-۱۲-۰۱', '۲۰۲۶-۱۲-۳۱').length, 1);
});

test('7 collector card: voided spellings excluded, written false stays live', () => {
  const mk = (voided) => cust({
    bills: [{ month: '2026-12', dueAmount: 2000, payments: [{ date: TODAY, amount: 1000, collectedBy: 'Saad', voided }] }],
  });
  assert.equal(row(card([mk('true')])).collectedCents, 0);
  assert.equal(row(card([mk('yes')])).collectedCents, 0);
  assert.equal(row(card([mk(1)])).collectedCents, 0);
  assert.equal(row(card([mk('false')])).collectedCents, 100000);
});

test('8 collector card: Urdu-digit amount counted, junk amount never NaN poison', () => {
  const summary = card([cust({
    bills: [{
      month: '2026-12', dueAmount: 3000,
      payments: [
        { date: TODAY, amount: '۱۰۰۰', collectedBy: 'Saad' },
        { date: TODAY, amount: '-', collectedBy: 'Saad' },
        { date: TODAY, amount: true, collectedBy: 'Saad' },
      ],
    }],
  })]);
  assert.equal(row(summary).collectedCents, 100000);
  assert.equal(row(summary).paymentCount, 1);
  assert.equal(Number.isFinite(summary.totalCents), true);
});

test('9 collector card: null customer/bill/payment rows never crash the card', () => {
  const summary = card([null, cust({
    bills: [null, {
      month: '2026-12', dueAmount: 2000,
      payments: [null, { date: TODAY, amount: 500, collectedBy: 'Saad' }],
    }],
  })]);
  assert.equal(row(summary).collectedCents, 50000);
});

test('10 collector card: archived/free false-string live, true-string skipped', () => {
  assert.equal(row(card([cust({ archived: 'false' })])).collectedCents, 100000);
  assert.equal(row(card([cust({ archived: 'true' })]))?.collectedCents ?? 0, 0);
  const freeFalse = card([cust({
    isFreeConnection: 'false',
    bills: [{ month: '2026-12', dueAmount: 2000, payments: [] }],
  })]);
  assert.equal(row(freeFalse).openDuesCents, 200000);
});

test('11 collector card: double-spaced collector name matches the roster row', () => {
  const summary = calculateCollectorCard(
    { customers: [cust({ bills: [{ month: '2026-12', dueAmount: 2000, payments: [{ date: TODAY, amount: 1000, collectedBy: 'Saad  Khan' }] }] })] },
    REF,
    [{ id: 'a1', mohalla: 'BANI', collector: 'Saad Khan' }],
  );
  assert.equal(summary.collectors.length, 1);
  assert.equal(summary.collectors[0].collectedCents, 100000);
});

test('12 collector card: Urdu-digit and datetime payment dates count as today', () => {
  const mk = (date) => cust({
    bills: [{ month: '2026-12', dueAmount: 2000, payments: [{ date, amount: 1000, collectedBy: 'Saad' }] }],
  });
  assert.equal(row(card([mk('۲۰۲۶-۱۲-۱۹')])).collectedCents, 100000);
  assert.equal(row(card([mk('2026-12-19T09:30:00')])).collectedCents, 100000);
});

test('13 collector card: Urdu due counted, boolean amount and month 13 never fake due', () => {
  const urdu = card([cust({ bills: [{ month: '۲۰۲۶-۱۲', dueAmount: '۲۰۰۰', payments: [] }] })]);
  const bool = card([cust({ bills: [{ month: '2026-12', dueAmount: true, payments: [] }] })]);
  const badMonth = card([cust({ bills: [{ month: '2026-13', dueAmount: 2000, payments: [] }] })]);
  assert.equal(row(urdu).openDuesCents, 200000);
  assert.equal(row(bool).openDuesCents, 0);
  assert.equal(row(badMonth).openDuesCents, 0);
});

test('14 collector card: unassigned money row shows even at count zero, NaN sanitized', () => {
  const html = collectorCardSectionHtml({
    collectors: [{ name: 'Saad', collectedCents: NaN, paymentCount: NaN, openDuesCents: NaN, roundMohallas: [] }],
    unassignedCents: 50000, unassignedCount: 0,
  });
  assert.ok(html.includes('No collector recorded'));
  assert.equal(html.includes('NaN'), false);
});

test('15 package preview: Urdu-digit price, date, and month fold canonical', () => {
  const preview = prev({ proposedPrice: '۲۵۰۰', effectiveDate: '۲۰۲۶-۱۲-۰۱', billMonth: '۲۰۲۶-۱۲' });
  assert.equal(preview.status, 'ready');
  assert.equal(preview.proposedPrice, 2500);
  assert.equal(preview.effectiveDate, '2026-12-01');
  assert.equal(preview.billMonth, '2026-12');
});

test('16 package preview: placeholder package and price are missing, never zero', () => {
  const preview = prev({ proposedPackage: '-', proposedPrice: '-' });
  assert.equal(preview.status, 'incomplete');
  assert.ok(preview.reasons.includes('package-missing'));
  assert.ok(preview.reasons.includes('proposed-price-missing'));
});

test('17 package preview: boolean price is not PKR 1, Rs/comma price parses', () => {
  assert.ok(prev({ proposedPrice: true }).reasons.includes('proposed-price-missing'));
  assert.equal(prev({ proposedPrice: 'Rs 2,500' }).proposedPrice, 2500);
});

test('18 package preview: raw incomplete/ready preview never crashes or prints undefined', () => {
  assert.equal(packageChangePreviewSummaryText({ status: 'incomplete' }).includes('undefined'), false);
  assert.equal(packageChangePreviewHtml({ status: 'incomplete' }).includes('undefined'), false);
  assert.equal(packageChangePreviewHtml({ status: 'ready' }).includes('undefined'), false);
});

test('19 package preview: CSV formula cells defused and CR quoted', () => {
  const csv = packageChangePreviewCsv({ ...prev(), customerName: '=SUM(A1:A9)\rX' });
  assert.ok(csv.includes("'=SUM"));
  assert.ok(csv.includes('"\'=SUM(A1:A9)\rX"'));
});

test('20 package preview: numeric customerId canonical, placeholder id never recorded', () => {
  const preview = prev({ customerId: 7 });
  const list = recordPackageChangePreview([], preview);
  assert.equal(preview.customerId, '7');
  assert.equal(findPackageChangePreview(list, '7').customerId, '7');
  assert.equal(removePackageChangePreview(list, 7).length, 0);
  assert.equal(recordPackageChangePreview([], prev({ customerId: '-' })).length, 0);
});
