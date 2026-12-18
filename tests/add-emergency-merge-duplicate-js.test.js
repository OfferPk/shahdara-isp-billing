import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeCustomerEmergencyContact,
  customerEmergencyContactForCustomer,
  customerEmergencyContactSectionHtml,
} from '../customer-emergency-contact.js';
import {
  normalizeCustomerRecordMerge,
  normalizeCustomerRecordMergeDues,
  normalizeCustomerRecordMergeList,
  customerRecordMergeDuesReconciles,
  customerRecordMergeMergedHistory,
} from '../customer-record-merge-note.js';
import { findPossibleDuplicateCustomers } from '../duplicate-detection.js';

// Pattern-fake data only.
const ec = (o = {}) => ({ id: 'emc-1', customerId: 'cust-1', name: 'Fake Brother', relationship: 'Brother', phone: '0300 1234567', ...o });
const mg = (o = {}) => ({ id: 'note-1', survivingRecord: 'cust-1', mergedAwayRecord: 'cust-2', operator: 'Fake Operator', approver: 'Fake Approver', mergeDate: '2026-12-18', mergedDues: 3000, ...o });
const cust = (o = {}) => ({ id: 'cust-1', customerNumber: 1, name: 'Fake Person', phone: '0300 1234567', address: 'Pattern Street 1 Shahdara', ...o });

test('fix 1: placeholder emergency id/customer/name refused, Urdu placeholder relationship cleared', () => {
  assert.equal(normalizeCustomerEmergencyContact(ec({ customerId: 'unknown' })), null);
  assert.equal(normalizeCustomerEmergencyContact(ec({ id: 'null' })), null);
  assert.equal(normalizeCustomerEmergencyContact(ec({ name: 'نامعلوم' })), null);
  assert.equal(normalizeCustomerEmergencyContact(ec({ relationship: 'نامعلوم' })).relationship, '');
  assert.equal(customerEmergencyContactSectionHtml({ id: 'unknown' }, []), '');
});
test('fix 2: unbalanced bracket phone refused, balanced kept', () => {
  assert.equal(normalizeCustomerEmergencyContact(ec({ phone: '(0300 1234567' })), null);
  assert.equal(normalizeCustomerEmergencyContact(ec({ phone: '0300) 1234567' })), null);
  assert.notEqual(normalizeCustomerEmergencyContact(ec({ phone: '(0300) 1234567' })), null);
});
test('fix 3: fullwidth emergency id lookup folds to the same customer', () => {
  assert.notEqual(customerEmergencyContactForCustomer([ec({ customerId: 'C1' })], 'Ｃ１'), null);
});
test('fix 4: current emergency phone renders dir=ltr', () => {
  assert.ok(customerEmergencyContactSectionHtml({ id: 'cust-1' }, [ec()]).includes('<span class="emc-meta" dir="ltr">'));
});
test('fix 5: merge year 0000 refused, Urdu-digit merge date canonical', () => {
  assert.equal(normalizeCustomerRecordMerge(mg({ mergeDate: '0000-01-01' })), null);
  assert.equal(normalizeCustomerRecordMerge(mg({ mergeDate: '۲۰۲۶-۱۲-۱۸' })).mergeDate, '2026-12-18');
});
test('fix 6: invisible/bidi merge text stripped (self-approval and survivor==away cannot hide)', () => {
  assert.equal(normalizeCustomerRecordMerge(mg({ approver: 'Fake\u200B Operator' })), null);
  assert.equal(normalizeCustomerRecordMerge(mg({ mergedAwayRecord: 'cust\u200B-1' })), null);
  assert.ok(!normalizeCustomerRecordMerge(mg({ operator: 'Fake\u202E Operator' })).operator.includes('\u202E'));
});
test('fix 7: numeric merge id/records accepted as string spellings', () => {
  assert.equal(normalizeCustomerRecordMerge(mg({ id: 7, survivingRecord: 101, mergedAwayRecord: 102, recordsMerged: [101, 102] })).survivingRecord, '101');
});
test('fix 8: merge dues accept fullwidth digits and Urdu thousands separator', () => {
  assert.equal(normalizeCustomerRecordMergeDues('３０００'), 3000);
  assert.equal(normalizeCustomerRecordMergeDues('۳٬۰۰۰'), 3000);
});
test('fix 9: placeholder merge operator/approver refused', () => {
  assert.equal(normalizeCustomerRecordMerge(mg({ approver: 'unknown' })), null);
  assert.equal(normalizeCustomerRecordMerge(mg({ operator: 'نامعلوم' })), null);
});
test('fix 10: a third recordsMerged reference is refused', () => {
  assert.equal(normalizeCustomerRecordMerge(mg({ recordsMerged: ['cust-1', 'cust-2', 'cust-3'] })), null);
});
test('fix 11: stored merge cycle dropped, genuine chain kept', () => {
  assert.equal(normalizeCustomerRecordMergeList([mg(), mg({ id: 'note-2', survivingRecord: 'cust-2', mergedAwayRecord: 'cust-1', recordsMerged: ['cust-2', 'cust-1'] })]).length, 1);
  assert.equal(normalizeCustomerRecordMergeList([mg(), mg({ id: 'note-3', survivingRecord: 'cust-3', mergedAwayRecord: 'cust-1', recordsMerged: ['cust-3', 'cust-1'] })]).length, 2);
});
test('fix 12: duplicate supplied merge record, first spelling wins', () => {
  assert.equal(customerRecordMergeDuesReconciles(mg(), [
    { reference: 'cust-1', dues: 1000 }, { reference: 'cust-1', dues: 9999 }, { reference: 'cust-2', dues: 2000 },
  ]).expected, 3000);
});
test('fix 13: merged dues sum past safe integer refused in reconcile and history', () => {
  const big = Number.MAX_SAFE_INTEGER;
  assert.equal(customerRecordMergeDuesReconciles(mg({ mergedDues: big }), [
    { reference: 'cust-1', dues: big }, { reference: 'cust-2', dues: 2 },
  ]).expected, null);
  assert.equal(customerRecordMergeMergedHistory(mg({ mergedDues: big }), [
    { reference: 'cust-1', dues: big, history: [] }, { reference: 'cust-2', dues: 2, history: [] },
  ]), null);
});
test('fix 14: merge history Urdu date canonical, impossible date blanked', () => {
  const h = customerRecordMergeMergedHistory(mg(), [
    { reference: 'cust-1', dues: 1000, history: [{ date: '۲۰۲۶-۱۲-۰۱', text: 'Fake A' }, { date: '2026-02-30', text: 'Fake B' }] },
    { reference: 'cust-2', dues: 2000, history: [] },
  ]);
  assert.ok(h.history.some(e => e.date === '2026-12-01'));
  assert.ok(h.history.every(e => e.date !== '2026-02-30'));
});
test('fix 15: duplicate check survives null/array rows and a null draft', () => {
  assert.equal(findPossibleDuplicateCustomers([null, [], cust()], { customerId: 'cust-9', name: 'Fake Person' }).length, 1);
  assert.equal(findPossibleDuplicateCustomers([cust()], null).length, 0);
});
test('fix 16: duplicate exclude id folds Urdu/fullwidth spellings', () => {
  assert.equal(findPossibleDuplicateCustomers([cust({ id: 7 })], { customerId: '۷', name: 'Fake Person' }).length, 0);
  assert.equal(findPossibleDuplicateCustomers([cust({ id: 'C1' })], { customerId: 'ｃ１', name: 'Fake Person' }).length, 0);
});
test('fix 17: short phone and short CNIC never exact-match', () => {
  assert.equal(findPossibleDuplicateCustomers([cust({ phone: '123' })], { name: 'Other Fake', phone: '123' }).length, 0);
  assert.equal(findPossibleDuplicateCustomers([cust({ cnic: '12345' })], { name: 'Other Fake', cnic: '12345' }).length, 0);
});
test('fix 18: placeholder name and generic short address never exact-match', () => {
  assert.equal(findPossibleDuplicateCustomers([cust({ name: 'unknown' })], { name: 'unknown' }).length, 0);
  assert.equal(findPossibleDuplicateCustomers([cust({ address: 'Shahdara' })], { name: 'Other Fake', address: 'Shahdara' }).length, 0);
});
test('fix 19: duplicate rows warn once; deleted/merged skipped, archived still checked', () => {
  assert.equal(findPossibleDuplicateCustomers([cust(), cust()], { name: 'Fake Person' }).length, 1);
  assert.equal(findPossibleDuplicateCustomers([cust({ deleted: true }), cust({ id: 'cust-2', status: 'merged' })], { name: 'Fake Person' }).length, 0);
  assert.equal(findPossibleDuplicateCustomers([cust({ archived: true })], { name: 'Fake Person' }).length, 1);
});
test('fix 20: zero-width name joins exact; Urdu customer number sorts', () => {
  assert.ok(findPossibleDuplicateCustomers([cust({ name: 'FakePerson' })], { name: 'Fake\u200BPerson' })
    .some(m => m.reasons.some(r => r.field === 'name' && r.type === 'exact')));
  const r = findPossibleDuplicateCustomers(
    [cust({ id: 'cust-2', customerNumber: '۱۲' }), cust({ id: 'cust-3', customerNumber: 3 })],
    { name: 'Fake Person' });
  assert.equal(r[0].customer.id, 'cust-3');
});
