import test from 'node:test';
import assert from 'node:assert/strict';
import { isProfileFieldFilled, profileCompletionBar, countProfileCompletionFromControls } from '../profile-completion.js';
import {
  latestFieldChangeDateForCustomer, profileFreshnessStampHtml, profileFreshnessStampText,
} from '../profile-freshness-stamp.js';
import {
  normalizeCustomerRecordMerge, normalizeCustomerRecordMergeList,
  normalizeCustomerRecordMergeDues, customerRecordMergeMergedHistory,
  customerRecordMergeCsv,
} from '../customer-record-merge-note.js';

// Pattern-fake data only.
const mg = (o = {}) => ({ id: 'note-1', survivingRecord: 'cust-1', mergedAwayRecord: 'cust-2', operator: 'Fake Operator', approver: 'Fake Approver', mergeDate: '2026-12-18', mergedDues: 3000, ...o });

test('fix1 import-placeholder profile field is unfilled', () => {
  for (const v of ['unknown', 'false', 'true', 'NaN', 'tbd', '--']) assert.equal(isProfileFieldFilled(v), false, v);
  assert.equal(isProfileFieldFilled('Fake Street'), true);
});
test('fix2 fullwidth placeholder profile field is unfilled after NFKC', () => {
  assert.equal(isProfileFieldFilled('ｎｏｔ ｓｅｔ'), false);
  assert.equal(isProfileFieldFilled('ｕｎｋｎｏｗｎ'), false);
});
test('fix3 Urdu placeholder profile field is unfilled', () => {
  assert.equal(isProfileFieldFilled('نامعلوم'), false);
  assert.equal(isProfileFieldFilled('کوئی نہیں'), false);
});
test('fix4 nested placeholder-only array field is unfilled', () => {
  assert.equal(isProfileFieldFilled(['unknown', ['false']]), false);
  assert.equal(isProfileFieldFilled(['unknown', ['Fake']]), true);
});
test('fix5 fullwidth control id counts in the live form counter', () => {
  assert.equal(countProfileCompletionFromControls([{ id: 'ｐｈｏｎｅＩｎｐｕｔ', type: 'tel', value: '03001234567' }]).filled, 1);
});
test('fix6 space-grouped completion counts read as grouped figures', () => {
  assert.deepEqual(profileCompletionBar('1 000', '2 000'), { percent: 50 });
  assert.deepEqual(profileCompletionBar('10 00', '2 000'), { percent: 0 });
});
test('fix7 placeholder freshness customer id matches nothing and renders nothing', () => {
  assert.equal(latestFieldChangeDateForCustomer([{ customerId: 'unknown', date: '2026-12-01' }], 'unknown'), '');
  assert.equal(profileFreshnessStampHtml({ id: 'undefined' }, [{ customerId: 'undefined', date: '2026-12-01' }], []), '');
});
test('fix8 array freshness customer renders nothing', () => {
  assert.equal(profileFreshnessStampHtml([], [], []), '');
});
test('fix9 leading-zero freshness customer id is the same customer', () => {
  assert.equal(latestFieldChangeDateForCustomer([{ customerId: '001', date: '2026-12-01' }], '1'), '2026-12-01');
});
test('fix10 freshness datetime contributes its strict date part', () => {
  assert.equal(latestFieldChangeDateForCustomer([{ customerId: 'cust-1', date: '2026-12-01T10:30:00' }], 'cust-1'), '2026-12-01');
  assert.equal(latestFieldChangeDateForCustomer([{ customerId: 'cust-1', date: '2026-02-30T10:30:00' }], 'cust-1'), '');
});
test('fix11 placeholder freshness labels fall back to defaults', () => {
  assert.equal(profileFreshnessStampText({ date: '' }, { neverChecked: 'undefined' }), 'Not checked yet.');
  assert.equal(profileFreshnessStampText({ date: '2026-12-01' }, { checkedOn: 'undefined {date}' }), 'Checked on 2026-12-01.');
  assert.ok(profileFreshnessStampHtml({ id: 'cust-1' }, [], [], { heading: 'undefined' }).includes('<h4>Profile freshness</h4>'));
});
test('fix12 every freshness template date placeholder is replaced', () => {
  assert.equal(profileFreshnessStampText({ date: '2026-12-01' }, { checkedOn: '{date} / {date}' }), '2026-12-01 / 2026-12-01');
  const html = profileFreshnessStampHtml({ id: 'cust-1' }, [{ customerId: 'cust-1', date: '2026-12-01' }], [], { checkedOn: '{date} / {date}' });
  assert.ok(!html.includes('{date}'), html);
});
test('fix13 placeholder freshness formatter result falls back to ISO date', () => {
  assert.equal(profileFreshnessStampText({ date: '2026-12-01' }, {}, () => 'undefined'), 'Checked on 2026-12-01.');
});
test('fix14 Urdu-digit merge record refs fold, survivor cannot equal merged-away', () => {
  assert.equal(normalizeCustomerRecordMerge(mg({ mergedAwayRecord: 'cust-۱' })), null);
  assert.equal(normalizeCustomerRecordMergeList([mg(), mg({ id: 'note-2', survivingRecord: 'cust-3', mergedAwayRecord: 'cust-۲', recordsMerged: ['cust-3', 'cust-۲'] })]).length, 1);
});
test('fix15 leading-zero numeric merge survivor cannot equal merged-away', () => {
  assert.equal(normalizeCustomerRecordMerge(mg({ survivingRecord: '001', mergedAwayRecord: '1' })), null);
});
test('fix16 placeholder merge id/records/approver refuse', () => {
  assert.equal(normalizeCustomerRecordMerge(mg({ id: 'undefined' })), null);
  assert.equal(normalizeCustomerRecordMerge(mg({ survivingRecord: 'false' })), null);
  assert.equal(normalizeCustomerRecordMerge(mg({ approver: 'tbd' })), null);
});
test('fix17 fullwidth approver cannot self-approve after NFKC', () => {
  assert.equal(normalizeCustomerRecordMerge(mg({ approver: 'Ｆａｋｅ Ｏｐｅｒａｔｏｒ' })), null);
});
test('fix18 duplicate history entry within one record shows once', () => {
  const h = customerRecordMergeMergedHistory(mg(), [
    { reference: 'cust-1', dues: 1000, history: [{ date: '2026-12-01', text: 'Fake A' }, { date: '2026-12-01', text: 'Fake A' }] },
    { reference: 'cust-2', dues: 2000, history: [{ date: '2026-12-01', text: 'Fake A' }] },
  ]);
  assert.equal(h.history.length, 2);
});
test('fix19 space-grouped merge dues read as grouped thousands', () => {
  assert.equal(normalizeCustomerRecordMergeDues('3 000'), 3000);
  assert.equal(normalizeCustomerRecordMergeDues('3\u00A0000'), 3000);
  assert.equal(normalizeCustomerRecordMergeDues('30 00'), null);
});
test('fix20 fullwidth formula merge CSV cell opens as text', () => {
  const csv = customerRecordMergeCsv([mg({ operator: '＝2+2' })]);
  assert.ok(csv.includes("'＝2+2") || csv.includes("'=2+2"), csv);
});
