// Slot7 Customers re-audit 2: completeness + new-customer-tag + sheet.
// 20 counted fixes. Pattern-fake fixtures only, no real customer data.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  customerCompletenessFieldPresent, customerCompletenessFieldLabel,
  scoreCustomerCompleteness, scoreCustomerCompletenessList,
  customerCompletenessSummary, customerCompletenessCsv,
} from '../customer-completeness.js';
import {
  firstMonthWaiverOf, taggedFirstMonths, monthLabel,
  taggedCustomersForMonth, applyTagBatch, FIRST_MONTH_WAIVER_REASON_DEFAULT,
} from '../new-customer-tag.js';
import { tagRowHtml, tagReviewItemHtml, taggedRowHtml } from '../new-customer-tag-sheet.js';

const full = (extra = {}) => ({
  id: 'c1', name: 'Pattern A', phone: '03001112223', mohalla: 'Pattern Area',
  address: 'Pattern Street', package: 'Pattern 10', ...extra,
});
const mk = (id, extra = {}) => ({
  id, name: 'Pattern A', customerNumber: 7, phone: '03001112223',
  mohalla: 'Pattern Area',
  bills: [{ month: '2026-11', firstMonthWaivedAmount: 1500 }], ...extra,
});

// --- customer-completeness (7) ---
test('C1 compound placeholders are not present and name nobody in CSV', () => {
  for (const v of ['Unknown Father', 'Mr. Unknown', 'Unknown Customer', 'نامعلوم شخص']) {
    assert.equal(customerCompletenessFieldPresent(v), false, v);
  }
  const csv = customerCompletenessCsv([
    { id: 'c1', name: 'Unknown Father', present: 4, expected: 5, missingFields: ['phone'], complete: false },
  ]);
  assert.doesNotMatch(csv, /Unknown Father/);
});
test('C2 soft-hyphen and tatweel placeholders are not present', () => {
  assert.equal(customerCompletenessFieldPresent('unk\u00adnown'), false);
  assert.equal(customerCompletenessFieldPresent('unk\u0640nown'), false);
});
test('C3 plus, trailing-dot and space-grouped ids are one customer', () => {
  const list = scoreCustomerCompletenessList([
    full({ id: '+007' }), full({ id: '7.', phone: '' }), full({ id: '0 7', phone: '' }),
  ]);
  assert.equal(list.length, 1);
  assert.equal(list[0].id, '7');
  assert.equal(list[0].score, 100);
});
test('C4 a negative string id is not scored', () => {
  assert.equal(scoreCustomerCompleteness(full({ id: '-7' })), null);
});
test('C5 alphanumeric id separator and leading-zero spellings are one customer', () => {
  const list = scoreCustomerCompletenessList([
    full({ id: 'CUST-007' }), full({ id: 'cust 7', phone: '' }),
  ]);
  assert.equal(list.length, 1);
  assert.equal(list[0].id, 'CUST-007');
});
test('C6 inactive, suspended, archivedAt and isDeleted leave the scored list', () => {
  const list = scoreCustomerCompletenessList([
    full({ id: 'c1', status: 'inactive' }),
    full({ id: 'c2', status: 'Suspended.' }),
    full({ id: 'c3', archivedAt: '2026-01-01' }),
    full({ id: 'c4', isDeleted: true }),
    full({ id: 'c5' }),
  ]);
  assert.deepEqual(list.map((r) => r.id), ['c5']);
});
test('C7 forged missing-field spellings count and forged expected never reads complete', () => {
  const summary = customerCompletenessSummary([
    { id: 'c1', present: 5, expected: 5, missingFields: ['ｐｈｏｎｅ', 'Address.'], complete: true },
    { id: 'c2', present: 10, expected: 10, missingFields: [], complete: true },
  ]);
  assert.equal(summary.completeRecords, 0);
  assert.equal(summary.missingFieldCounts.phone, 1);
  assert.equal(summary.missingFieldCounts.address, 1);
});

// --- new-customer-tag (7) ---
test('T1 compound and invisible placeholders blank in reason and identity', () => {
  assert.equal(
    firstMonthWaiverOf({ firstMonthWaivedAmount: 1500, firstMonthWaivedReason: 'Unknown Father' }).reason,
    FIRST_MONTH_WAIVER_REASON_DEFAULT,
  );
  const row = taggedCustomersForMonth({ customers: [
    mk('c1', { name: 'unk\u00adnown', mohalla: 'نامعلوم\u0640' }),
  ] }, '2026-11')[0];
  assert.equal(row.name, '');
  assert.equal(row.area, '');
});
test('T2 slash, dot and single-digit months fold and dedupe', () => {
  const months = taggedFirstMonths({
    bills: [
      { month: '2026/11', firstMonthWaivedAmount: 1500 },
      { month: '2026.11', firstMonthWaivedAmount: 1500 },
      { month: '2026-1', firstMonthWaivedAmount: 100 },
    ],
  });
  assert.deepEqual(months.map((m) => m.month), ['2026-11', '2026-01']);
  assert.equal(monthLabel('2026/1'), 'Jan 2026');
  assert.equal(taggedCustomersForMonth({ customers: [
    mk('c1', { bills: [{ month: '2026/11', firstMonthWaivedAmount: 1500 }] }),
  ] }, '2026.11').length, 1);
});
test('T3 plus, trailing-dot and space-grouped duplicate customers show once', () => {
  const rows = taggedCustomersForMonth(
    { customers: [mk('+007'), mk('7.'), mk('0 7')] }, '2026-11');
  assert.equal(rows.length, 1);
});
test('T4 inactive, archivedAt, isDeleted and deleted-string leave the tagged view', () => {
  const rows = taggedCustomersForMonth({ customers: [
    mk('c1', { status: 'inactive' }), mk('c2', { archivedAt: '2026-01-01' }),
    mk('c3', { isDeleted: 'yes' }), mk('c4', { deleted: 'deleted' }), mk('c5'),
  ] }, '2026-11');
  assert.deepEqual(rows.map((r) => r.customerId), ['c5']);
});
test('T5 getter-throwing and array-forged records never crash the tagged view', () => {
  const damaged = mk('c2');
  Object.defineProperty(damaged, 'name', { get() { throw new Error('damaged'); } });
  const rows = taggedCustomersForMonth(
    { customers: [damaged, mk('c3', { name: ['Pattern'] }), ['forged']] }, '2026-11');
  assert.equal(rows.length, 2);
  assert.equal(rows[0].name, '');
  const bill = {};
  Object.defineProperty(bill, 'firstMonthWaivedAmount', { get() { throw new Error('damaged'); } });
  assert.equal(firstMonthWaiverOf(bill), null);
});
test('T6 fullwidth-currency, plus and space-grouped waiver amounts read', () => {
  assert.equal(firstMonthWaiverOf({ firstMonthWaivedAmount: 'Ｒｓ 1 500' }).amount, 1500);
  assert.equal(firstMonthWaiverOf({ firstMonthWaivedAmount: '+1500' }).amount, 1500);
});
test('T7 placeholder phone blanks, hash/Urdu numbers sort, error names nobody placeholder', () => {
  const rows = taggedCustomersForMonth({ customers: [
    mk('c2', { customerNumber: '#010' }),
    mk('c1', { customerNumber: '۲', phone: '0092-300-0000000' }),
  ] }, '2026-11');
  assert.deepEqual(rows.map((r) => r.customerId), ['c1', 'c2']);
  assert.equal(rows[0].phone, '');
  assert.throws(
    () => applyTagBatch({ customers: [mk('c1', { name: 'Unknown Father', deleted: true })] }, ['c1']),
    (err) => !/Unknown Father/.test(err.message) && /deleted/i.test(err.message),
  );
});

// --- sheet + field fold (6) ---
test('S1 compound and tatweel placeholders blank on the sheet', () => {
  const html = tagRowHtml({
    customerId: 'c1', name: 'Unknown Father', area: 'Mr Unknown', canTag: false,
    cannotTagReason: 'Unknown Father', targetMonth: '2026-11', waivedAmount: 1500,
  });
  assert.match(html, />Customer</);
  assert.doesNotMatch(html, /Unknown/);
  const tatweel = tagRowHtml({
    customerId: 'c1', name: 'unk\u0640nown', canTag: true,
    targetMonth: '2026-11', waivedAmount: 1500,
  });
  assert.match(tatweel, />Customer</);
});
test('S2 slash and single-digit months render canonical on the sheet', () => {
  const html = taggedRowHtml({
    customerId: 'c1', name: 'Pattern A', month: '2026/1', waivedAmount: 1500,
  });
  assert.match(html, /data-nct-untag-month="2026-01"/);
  const review = tagReviewItemHtml({
    customerId: 'c1', name: 'Pattern A', month: '2026/11', waivedAmount: '1 500',
  });
  assert.match(review, /2026-11/);
});
test('S3 space-grouped and fullwidth-currency amounts display on the sheet', () => {
  const html = tagRowHtml({
    customerId: 'c1', name: 'Pattern A', canTag: true,
    targetMonth: '2026-11', waivedAmount: 'Ｒｓ 1 500',
  });
  assert.match(html, /PKR 1,500/);
});
test('S4 plus number canonicalises and a fullwidth id folds for selection', () => {
  const html = tagRowHtml({
    customerId: 'ｃ１', customerNumber: '+007', name: 'Pattern A', canTag: true,
    targetMonth: '2026-11', waivedAmount: 1500,
  });
  assert.match(html, /#7</);
  assert.match(html, /data-nct-select="c1"/);
});
test('S5 a dotted placeholder phone drops from sheet meta', () => {
  const html = taggedRowHtml({
    customerId: 'c1', name: 'Pattern A', phone: '0300.0000000',
    area: 'Pattern Area', month: '2026-11', waivedAmount: 1500,
  });
  assert.doesNotMatch(html, /0300\.0000000/);
  assert.match(html, /Pattern Area/);
});
test('S6 field label folds and a currency-zero value is not present', () => {
  assert.equal(customerCompletenessFieldLabel('ｐｈｏｎｅ.'), 'Phone');
  assert.equal(customerCompletenessFieldPresent('Rs 0'), false);
  assert.equal(customerCompletenessFieldPresent('0 PKR'), false);
  const html = tagRowHtml({
    customerId: 'c1', name: 'Pattern A', canTag: true, targetMonth: '2026-11',
    monthLabel: 'Unknown Father', waivedAmount: 1500,
  });
  assert.match(html, /2026-11/);
  assert.doesNotMatch(html, /Unknown/);
});
