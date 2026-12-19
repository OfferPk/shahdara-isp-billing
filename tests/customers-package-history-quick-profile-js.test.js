import test from 'node:test';
import assert from 'node:assert/strict';

// Customers list journey: quick profile -> package history ->
// package price history. Pattern-fake fixtures only; no real
// customer data anywhere in this file.
import {
  validPriceDate, billDateForPrice, normalizePriceRevision,
  priceOnDate, priceHistoryCsv,
} from '../package-price-history.js';
import {
  validPackageHistoryDay, normalizePackageHistoryEntry,
  packageHistorySegmentsFor, packageHistorySegmentText,
} from '../package-history-view.js';
import {
  formatPakistaniPhone, markReceiptShared, isReceiptShared,
  getSharedReceipts, renderReceiptSharedBadgeHtml,
  renderQuickProfileCardHtml, calculateCustomerQuickProfile,
  RECEIPT_SHARED_STORAGE_KEY,
} from '../nav-quick-profile.js';

const rev = (o = {}) => ({ packageKey: '5mbps', packageLabel: '5 Mbps', amount: 2500, effectiveDate: '2026-11-01', note: '', ...o });
const ch = (o = {}) => ({ date: '2026-03-01', oldPackage: '5 Mbps', newPackage: '15 Mbps', oldMonthlyRate: 2000, newMonthlyRate: 3000, staffName: '', ...o });
const store = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};

test('P1 urdu-digit price date, bill month and amount read as figures', () => {
  assert.equal(validPriceDate('۲۰۲۶-۱۱-۰۱'), '2026-11-01');
  assert.equal(billDateForPrice('۲۰۲۶-۱۱'), '2026-11-01');
  assert.equal(normalizePriceRevision(rev({ amount: '۲۵۰۰' })).amount, 2500);
});
test('P2 hex, scientific and comma amounts are refused, never reinterpreted', () => {
  assert.equal(normalizePriceRevision(rev({ amount: '0x10' })), null);
  assert.equal(normalizePriceRevision(rev({ amount: '1e3' })), null);
  assert.equal(normalizePriceRevision(rev({ amount: '2,500' })), null);
});
test('P3 placeholder package key refuses the revision', () => {
  assert.equal(normalizePriceRevision(rev({ packageKey: '—', packageLabel: '' })), null);
  assert.equal(normalizePriceRevision(rev({ packageKey: 'n/a', packageLabel: '' })), null);
});
test('P4 bidi and zero-width controls never enter key or note', () => {
  assert.equal(normalizePriceRevision(rev({ packageKey: '5\u202embps' })).packageKey, '5mbps');
  assert.equal(normalizePriceRevision(rev({ note: 'a\u200bb' })).note, 'ab');
});
test('P5 empty amount/date aliases fall back; empty key still refuses', () => {
  assert.equal(normalizePriceRevision({ label: '5 Mbps', amount: '', price: 2500, effectiveDate: '', date: '2026-11-01' }).amount, 2500);
  assert.equal(normalizePriceRevision({ packageKey: '', label: '5 Mbps', amount: 2500, effectiveDate: '2026-11-01' }), null);
});
test('P6 csv defuses formula cells and quotes carriage returns', () => {
  assert.ok(priceHistoryCsv([rev({ note: '=cmd' })]).includes("'=cmd"));
  assert.ok(priceHistoryCsv([rev({ note: 'a\rb' })]).includes('"a\rb"'));
});
test('P7 same-date correction: latest recorded price applies', () => {
  assert.equal(priceOnDate([rev({ amount: 2700 }), rev({ amount: 2500 })], '5mbps', '2026-11-02'), 2500);
});
test('P8 whitespace around bill month and date is trimmed', () => {
  assert.equal(billDateForPrice(' 2026-11 '), '2026-11-01');
  assert.equal(validPriceDate(' 2026-11-01 '), '2026-11-01');
});

test('V1 garbage datetime suffix is undated, real time still counts', () => {
  assert.equal(validPackageHistoryDay('2026-03-01XYZ'), null);
  assert.equal(validPackageHistoryDay('2026-03-01T99:99'), null);
  assert.equal(validPackageHistoryDay('2026-03-01T10:30:00'), '2026-03-01');
});
test('V2 urdu-digit history date and rate read as figures', () => {
  assert.equal(validPackageHistoryDay('۲۰۲۶-۰۳-۰۱'), '2026-03-01');
  assert.equal(normalizePackageHistoryEntry(ch({ oldMonthlyRate: '۲۰۰۰' })).oldPriceCents, 200000);
});
test('V3 array, hex and scientific rates are not figures', () => {
  assert.equal(normalizePackageHistoryEntry(ch({ oldMonthlyRate: ['2000'] })).oldPriceCents, null);
  assert.equal(normalizePackageHistoryEntry(ch({ oldMonthlyRate: '0x10' })).oldPriceCents, null);
  assert.equal(normalizePackageHistoryEntry(ch({ oldMonthlyRate: '1e3' })).oldPriceCents, null);
});
test('V4 inner-whitespace package spelling makes no false gap', () => {
  const view = packageHistorySegmentsFor({
    packageHistory: [
      ch({ date: '2026-01-01', oldPackage: '3 Mbps', newPackage: '5  Mbps', oldMonthlyRate: 1000, newMonthlyRate: 2000 }),
      ch({ oldPackage: '5 Mbps' }),
    ],
    currentPackageLabel: '15 Mbps', currentPackagePrice: 3000,
  });
  assert.equal(view.segments.length, 3);
});
test('V5 placeholder current package is not a period', () => {
  assert.equal(packageHistorySegmentsFor({ packageHistory: [], currentPackageLabel: '—', currentPackagePrice: 3000 }).segments.length, 0);
});
test('V6 array entry is refused, never counted undated', () => {
  assert.equal(normalizePackageHistoryEntry([]), null);
  assert.equal(packageHistorySegmentsFor({ packageHistory: [[]], currentPackageLabel: '15 Mbps', currentPackagePrice: 3000 }).undatedCount, 0);
});
test('V7 label template prototype placeholders never expand', () => {
  const out = packageHistorySegmentText(
    { packageLabel: '5 Mbps', priceCents: 200000, price: 2000, startDate: '2026-03-01', isCurrent: true },
    (v) => `PKR ${v}`,
    { since: 'since {constructor} {date}' },
  );
  assert.ok(!out.includes('function'));
});
test('V8 damaged segment price and date read as not recorded', () => {
  const out = packageHistorySegmentText({ packageLabel: '5 Mbps', priceCents: undefined, startDate: 'garbage', endDate: '2026-03-01', isCurrent: false });
  assert.ok(out.includes('price not recorded'));
  assert.ok(!out.includes('garbage'));
});

test('Q1 urdu-digit phone formats like the same ascii number', () => {
  assert.equal(formatPakistaniPhone('۰۳۰۰۱۲۳۴۵۶۷'), '0300-1234567');
});
test('Q2 placeholder phone reads as no phone saved', () => {
  assert.equal(formatPakistaniPhone('—'), 'No phone saved');
  assert.equal(formatPakistaniPhone('n/a'), 'No phone saved');
});
test('Q3 prototype receipt ids refused; constructor never reads shared', () => {
  assert.equal(markReceiptShared('__proto__', {}, store()), null);
  const s = store(); s.setItem(RECEIPT_SHARED_STORAGE_KEY, '{}');
  assert.equal(isReceiptShared('constructor', s), null);
});
test('Q4 damaged shared map reads empty and unshared', () => {
  const s = store(); s.setItem(RECEIPT_SHARED_STORAGE_KEY, '[1,2]');
  assert.equal(Object.keys(getSharedReceipts(s)).length, 0);
  assert.equal(isReceiptShared('r1', s), null);
});
test('Q5 shared metadata amount and method are normalized', () => {
  const record = markReceiptShared('r1', { amount: '-50', method: 'evil' }, store());
  assert.equal(record.amount, null);
  assert.equal(record.method, 'whatsapp');
});
test('Q6 invalid sharedAt never renders Invalid Date', () => {
  assert.ok(!renderReceiptSharedBadgeHtml(true, { sharedAt: 'garbage', method: 'whatsapp' }).includes('Invalid'));
});
test('Q7 damaged profile figures still render, never NaN', () => {
  const html = renderQuickProfileCardHtml({ id: 'c1', customerNumber: 1, name: 'Fake One', area: 'Area A', statusBadge: 'ACTIVE', currentMonthStatus: 'PAID' });
  assert.ok(html.includes('PKR'));
  assert.ok(!html.includes('NaN'));
});
test('Q8 stored javascript: action urls are omitted', () => {
  const html = renderQuickProfileCardHtml({
    id: 'c1', customerNumber: 1, name: 'Fake One', area: 'Area A', statusBadge: 'ACTIVE',
    currentMonthStatus: 'PAID', totalOutstandingPkr: 0, monthlyRate: 1000, formattedPhone: 'x',
    whatsappUrl: 'javascript:alert(1)', phoneUrl: 'javascript:alert(2)',
  });
  assert.ok(!html.includes('javascript:'));
});
test('Q9 damaged customer fields never throw and never misread', () => {
  const p = calculateCustomerQuickProfile(
    { id: 'c1', name: 'Fake One', area: 123, mohalla: 45, address: 67, bills: 'nope', monthlySellingAmount: '-500', status: 'Offline', archived: 'false' },
    { customers: [] }, { storage: store() },
  );
  assert.equal(p.area, '123');
  assert.equal(p.monthlyRate, 0);
  assert.equal(p.statusBadge, 'OFFLINE');
  assert.equal(p.archived, false);
});
test('Q10 landline number never becomes a wa.me link', () => {
  const p = calculateCustomerQuickProfile(
    { id: 'c1', name: 'Fake One', phone: '04235712345', bills: [] },
    { customers: [] }, { storage: store() },
  );
  assert.equal(p.whatsappUrl, null);
});
