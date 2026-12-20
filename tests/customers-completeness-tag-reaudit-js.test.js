// Slot7 Customers re-audit: completeness + new-customer-tag + sheet.
// 20 counted fixes. Pattern-fake fixtures only, no real customer data.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  customerCompletenessFieldPresent, scoreCustomerCompleteness,
  scoreCustomerCompletenessList, customerCompletenessSummary,
} from '../customer-completeness.js';
import {
  firstMonthWaiverOf, taggedFirstMonths, taggedCustomersForMonth, applyTagBatch,
  FIRST_MONTH_WAIVER_REASON_DEFAULT,
} from '../new-customer-tag.js';
import { tagRowHtml, taggedRowHtml } from '../new-customer-tag-sheet.js';

const full = (extra = {}) => ({
  id: 'c1', name: 'Pattern A', phone: '03001112223', mohalla: 'Pattern Area',
  address: 'Pattern Street', package: 'Pattern 10', ...extra,
});
const taggedState = (customers) => ({ customers });

// --- customer-completeness (7) ---
test('C1 placeholder punctuation/fullwidth/Urdu-stop variants are not present', () => {
  for (const v of ['(unknown)', 'unknown!', 'ｕｎｋｎｏｗｎ', 'نامعلوم۔', 'not available', '??', 'n/a.']) {
    assert.equal(customerCompletenessFieldPresent(v), false, v);
  }
});
test('C2 signed and Urdu/fullwidth zero strings are not present', () => {
  for (const v of ['+0', '-0', '۰', '０', '٠.٠٠']) {
    assert.equal(customerCompletenessFieldPresent(v), false, v);
  }
});
test('C3 hash/leading-zero id is the same customer once in list and summary', () => {
  const list = scoreCustomerCompletenessList([
    full({ id: '#007' }), full({ id: '7', phone: '', address: '' }),
  ]);
  assert.equal(list.length, 1);
  assert.equal(list[0].id, '7');
  assert.equal(list[0].score, 100);
  const summary = customerCompletenessSummary([
    { id: '#007', present: 5, expected: 5, missingFields: [], complete: true },
    { id: '007', present: 3, expected: 5, missingFields: ['phone', 'address'], complete: false },
  ]);
  assert.equal(summary.totalRecords, 1);
  assert.equal(summary.completeRecords, 1);
});
test('C4 placeholder name falls back to the real customerName alias', () => {
  const scored = scoreCustomerCompleteness(full({ name: 'unknown.', customerName: 'Pattern B' }));
  assert.equal(scored.name, 'Pattern B');
  assert.equal(scored.complete, true);
});
test('C5 archived/deleted flag and status variants leave the scored list', () => {
  const list = scoreCustomerCompletenessList([
    full({ id: 'c1', archived: 'on' }),
    full({ id: 'c2', deleted: 'yes.' }),
    full({ id: 'c3', status: 'Archived.' }),
    full({ id: 'c4', status: 'ｄｅｌｅｔｅｄ' }),
    full({ id: 'c5' }),
  ]);
  assert.deepEqual(list.map((r) => r.id), ['c5']);
});
test('C6 a real mergedInto leaves the list, a placeholder mergedInto stays', () => {
  const list = scoreCustomerCompletenessList([
    full({ id: 'c1', mergedInto: 'c9' }),
    full({ id: 'c2', mergedInto: '(unknown)' }),
  ]);
  assert.deepEqual(list.map((r) => r.id), ['c2']);
});
test('C7 damaged/forged scored rows never crash or read complete', () => {
  const throwing = { id: 'c1' };
  Object.defineProperty(throwing, 'expected', { get() { throw new Error('damaged'); } });
  assert.equal(customerCompletenessSummary([throwing]).totalRecords, 0);
  const forged = customerCompletenessSummary([
    { id: 'c2', present: 5, expected: 5, missingFields: 'phone', complete: true },
  ]);
  assert.equal(forged.completeRecords, 0);
});

// --- new-customer-tag (7) ---
test('T1 placeholder variants blank in waiver reason and tagged identity', () => {
  assert.equal(
    firstMonthWaiverOf({ firstMonthWaivedAmount: 1500, firstMonthWaivedReason: 'unknown.' }).reason,
    FIRST_MONTH_WAIVER_REASON_DEFAULT,
  );
  const row = taggedCustomersForMonth(taggedState([{
    id: 'c1', name: '(unknown)', phone: '+92-300-0000000', mohalla: 'نامعلوم۔', area: 'Pattern Area',
    bills: [{ month: '2026-11', firstMonthWaivedAmount: 1500 }],
  }]), '2026-11')[0];
  assert.equal(row.name, '');
  assert.equal(row.phone, '');
  assert.equal(row.area, 'Pattern Area');
});
test('T2 archived/deleted flag and status variants leave the tagged view', () => {
  const mk = (id, extra) => ({
    id, name: 'Pattern A', bills: [{ month: '2026-11', firstMonthWaivedAmount: 1500 }], ...extra,
  });
  const rows = taggedCustomersForMonth(taggedState([
    mk('c1', { archived: 'on' }), mk('c2', { deleted: 'yes.' }),
    mk('c3', { status: 'Archived.' }), mk('c4', { mergedInto: 'c9' }), mk('c5', {}),
  ]), '2026-11');
  assert.deepEqual(rows.map((r) => r.customerId), ['c5']);
});
test('T3 applyTagBatch refuses a deleted/archived-variant customer by name', () => {
  assert.throws(
    () => applyTagBatch(taggedState([{ id: 'c1', name: 'Pattern A', customerNumber: 1, deleted: 'on', bills: [] }]), ['c1']),
    /deleted/i,
  );
  assert.throws(
    () => applyTagBatch(taggedState([{ id: 'c1', name: 'Pattern A', customerNumber: 1, archived: 'yes.', bills: [] }]), ['c1']),
    /archived/i,
  );
});
test('T4 Urdu-digit and padded tagged months fold and dedupe', () => {
  const months = taggedFirstMonths({
    bills: [
      { month: '۲۰۲۶-۱۱', firstMonthWaivedAmount: 1500 },
      { month: '2026-11 ', firstMonthWaivedAmount: 1500 },
    ],
  });
  assert.deepEqual(months.map((m) => m.month), ['2026-11']);
});
test('T5 a sub-paisa waiver string is not a real tag', () => {
  assert.equal(firstMonthWaiverOf({ firstMonthWaivedAmount: '1500.555' }), null);
  assert.equal(firstMonthWaiverOf({ firstMonthWaivedAmount: 1500.555 }), null);
});
test('T6 an invalid calendar stamp drops and the reason reads as one line', () => {
  const waiver = firstMonthWaiverOf({
    firstMonthWaivedAmount: 1500, firstMonthWaivedAt: '2026-02-30T00:00:00Z',
    firstMonthWaivedReason: 'First\nmonth\u0001 free',
  });
  assert.equal(waiver.at, null);
  assert.equal(waiver.reason, 'First month free');
});
test('T7 hash/leading-zero duplicate customers show once in the tagged view', () => {
  const mk = (id) => ({
    id, customerNumber: 7, name: 'Pattern A',
    bills: [{ month: '2026-11', firstMonthWaivedAmount: 1500 }],
  });
  const rows = taggedCustomersForMonth(taggedState([mk('#007'), mk(7), mk('007')]), '2026-11');
  assert.equal(rows.length, 1);
});

// --- new-customer-tag-sheet (6) ---
test('S1 placeholder variants blank in sheet name, area and month label', () => {
  const html = tagRowHtml({
    customerId: 'c1', name: 'unknown.', area: '(unknown)', phone: '03001112223',
    canTag: true, waivedAmount: 1500, targetMonth: '2026-11', monthLabel: 'نامعلوم۔',
  });
  assert.match(html, />Customer</);
  assert.doesNotMatch(html, /\(unknown\)|نامعلوم/);
  assert.match(html, /2026-11/);
});
test('S2 array/object-forged sheet fields name nobody', () => {
  const html = tagRowHtml({
    customerId: ['c1'], customerNumber: [7], name: ['Pattern A'],
    area: { toString: () => 'Pattern Area' }, canTag: true,
    waivedAmount: 1500, targetMonth: '2026-11',
  });
  assert.match(html, />Customer</);
  assert.doesNotMatch(html, /Pattern A|Pattern Area|#7/);
  assert.match(html, /data-nct-select=""/);
});
test('S3 control and invisible-format characters strip from sheet text', () => {
  const html = tagRowHtml({
    customerId: 'c1', name: 'Pattern\u0001\u061C\u2061A', canTag: true,
    waivedAmount: 1500, targetMonth: '2026-11',
  });
  assert.match(html, /PatternA/);
  assert.doesNotMatch(html, /[\u0001\u061C\u2061]/);
});
test('S4 an international dashed placeholder phone drops from sheet meta', () => {
  const html = taggedRowHtml({
    customerId: 'c1', name: 'Pattern A', phone: '+92-300-0000000', area: 'Pattern Area',
    month: '2026-11', waivedAmount: 1500,
  });
  assert.doesNotMatch(html, /\+92-300-0000000/);
  assert.match(html, /Pattern Area/);
});
test('S5 a getter-throw sheet row renders as a plain customer row', () => {
  const row = { customerId: 'c1', canTag: true, waivedAmount: 1500, targetMonth: '2026-11' };
  Object.defineProperty(row, 'name', { get() { throw new Error('damaged'); } });
  const html = tagRowHtml(row);
  assert.match(html, />Customer</);
});
test('S6 sheet customer number canonicalises and a placeholder id blanks', () => {
  const html = tagRowHtml({
    customerId: 'unknown.', customerNumber: '#007', name: 'Pattern A',
    canTag: true, waivedAmount: 1500, targetMonth: '2026-11',
  });
  assert.match(html, /#7</);
  assert.match(html, /data-nct-select=""/);
});
