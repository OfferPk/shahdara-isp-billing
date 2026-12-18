import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeCustomerEmergencyContact,
  normalizeCustomerEmergencyContactList,
  recordCustomerEmergencyContact,
  customerEmergencyContactForCustomer,
  removeCustomerEmergencyContact,
  customerEmergencyContactSectionHtml,
} from '../customer-emergency-contact.js';
import {
  customerDeleteCleanCheck,
  customerDeleteRefusalText,
} from '../customer-delete-clean-check.js';
import {
  normalizeCustomerRecordMerge,
  normalizeCustomerRecordMergeDues,
  normalizeCustomerRecordMergeList,
  recordCustomerRecordMerge,
  customerRecordMergeMergedHistory,
  customerRecordMergeCsv,
} from '../customer-record-merge-note.js';

// Pattern-fake fixtures only: made-up ids/names and the ascending-digit
// 03012345678 number family, never a real customer or number.
const contact = (overrides = {}) => ({
  id: 'EMC-1', customerId: 'CUST-1', name: 'Contact One',
  relationship: 'Brother', phone: '03012345678', ...overrides,
});
const cleanCustomer = (overrides = {}) => ({ id: 'CUST-1', bills: [], manualBaqaya: [], ...overrides });
const merge = (overrides = {}) => ({
  id: 'CRM-1', survivingRecord: 'CUST-1', mergedAwayRecord: 'CUST-2',
  recordsMerged: ['CUST-1', 'CUST-2'], fieldsCarriedOver: ['Phone'],
  operator: 'Saad', approver: 'Owner', mergeDate: '2026-11-06',
  mergedDues: 3000, ...overrides,
});

test('fix 1: Urdu and Arabic-Indic digit emergency phone is stored as ASCII digits', () => {
  assert.equal(normalizeCustomerEmergencyContact(contact({ phone: '۰۳۰۱۲۳۴۵۶۷۸' })).phone, '03012345678');
  assert.equal(normalizeCustomerEmergencyContact(contact({ phone: '٠٣٠١٢٣٤٥٦٧٨' })).phone, '03012345678');
  assert.equal(normalizeCustomerEmergencyContact(contact({ phone: '+۹۲ ۳۰۱ ۲۳۴۵۶۷۸' })).phone, '+92 301 2345678');
});

test('fix 2: an uncallable emergency phone is refused, not saved', () => {
  for (const phone of ['call-me', '123', '0301+2345678', '++923012345678', '0301-ABC-5678', '()']) {
    assert.equal(normalizeCustomerEmergencyContact(contact({ phone })), null, phone);
  }
  assert.equal(normalizeCustomerEmergencyContact(contact({ phone: '+92 (301) 234-5678' })).phone, '+92 (301) 234-5678');
  assert.equal(recordCustomerEmergencyContact([], contact({ phone: 'call-me' })).length, 0);
});

test('fix 3: reusing another customer contact id is refused, never silently dropped on reload', () => {
  const before = [contact()];
  const after = recordCustomerEmergencyContact(before, contact({ customerId: 'CUST-2', name: 'Contact Two' }));
  assert.deepEqual(after, before);
  assert.equal(normalizeCustomerEmergencyContactList(after).length, 1);
  // Replacing the same customer with its own id still works.
  const replaced = recordCustomerEmergencyContact(before, contact({ name: 'Contact Two' }));
  assert.equal(replaced[0].name, 'Contact Two');
});

test('fix 4: numeric contact and customer ids match their string spelling', () => {
  const stored = normalizeCustomerEmergencyContact(contact({ id: 7, customerId: 101 }));
  assert.deepEqual([stored.id, stored.customerId], ['7', '101']);
  assert.equal(customerEmergencyContactForCustomer([stored], 101).name, 'Contact One');
  assert.equal(customerEmergencyContactForCustomer([stored], '101').name, 'Contact One');
  assert.deepEqual(removeCustomerEmergencyContact([stored], 101), []);
});

test('fix 5: zero-width and bidi-override characters never pass as a contact name', () => {
  assert.equal(normalizeCustomerEmergencyContact(contact({ name: '​‮' })), null);
  assert.equal(normalizeCustomerEmergencyContact(contact({ name: '‮Contact One​' })).name, 'Contact One');
});

test('fix 6: a null labels argument renders the section instead of crashing the profile', () => {
  const html = customerEmergencyContactSectionHtml({ id: 'CUST-1' }, [], null);
  assert.match(html, /Emergency contact/);
  assert.match(html, /id="emcForm"/);
});

test('fix 7: phone input stays left-to-right with tel input mode in Urdu layout', () => {
  const html = customerEmergencyContactSectionHtml({ id: 'CUST-1' }, [contact()], {});
  assert.match(html, /<input id="emcPhone" type="tel" inputmode="tel" autocomplete="tel" dir="ltr"/);
  assert.match(html, /<input id="emcName" type="text" autocomplete="name"/);
});

test('fix 8: advance or credit money still on the account blocks the clean check', () => {
  const dues = customerDeleteCleanCheck(cleanCustomer(), { duesCents: -50000, baqayaOutstandingCents: 0 });
  assert.equal(dues.clean, false);
  assert.ok(dues.reasons.includes('has-dues'));
  assert.match(customerDeleteRefusalText(dues), /PKR 500 advance is still on the account/);
  const baqaya = customerDeleteCleanCheck(cleanCustomer(), { duesCents: 0, baqayaOutstandingCents: -500 });
  assert.equal(baqaya.clean, false);
  assert.ok(baqaya.reasons.includes('has-baqaya'));
});

test('fix 9: an unknown baqaya figure refuses instead of reading as zero', () => {
  for (const figure of [null, undefined, '500', true]) {
    const check = customerDeleteCleanCheck(cleanCustomer(), { duesCents: 0, baqayaOutstandingCents: figure });
    assert.equal(check.clean, false, String(figure));
    assert.ok(check.reasons.includes('baqaya-unknown'));
  }
  const text = customerDeleteRefusalText(
    customerDeleteCleanCheck(cleanCustomer(), { duesCents: 0, baqayaOutstandingCents: null }));
  assert.match(text, /could not be worked out/);
});

test('fix 10: a corrupt bills, payments, or baqaya shape is unreadable, never empty', () => {
  const figures = { duesCents: 0, baqayaOutstandingCents: 0 };
  for (const customer of [
    cleanCustomer({ bills: { a: 1 } }),
    cleanCustomer({ bills: [null] }),
    cleanCustomer({ bills: [{ payments: 'x' }] }),
    cleanCustomer({ manualBaqaya: 'x' }),
    cleanCustomer({ manualBaqaya: [42] }),
  ]) {
    const check = customerDeleteCleanCheck(customer, figures);
    assert.equal(check.clean, false);
    assert.ok(check.reasons.includes('record-unreadable'));
  }
  // A missing list still reads as empty.
  assert.equal(customerDeleteCleanCheck({ id: 'CUST-1' }, figures).clean, true);
});

test('fix 11: refusal text names baqaya money even when no entry was counted', () => {
  const text = customerDeleteRefusalText(
    customerDeleteCleanCheck(cleanCustomer(), { duesCents: 0, baqayaOutstandingCents: 50000 }));
  assert.match(text, /PKR 500 manual baqaya is still on the account/);
  assert.match(text, /Clear the account first/);
});

test('fix 12: merged dues accept Urdu digits and grouped thousands', () => {
  assert.equal(normalizeCustomerRecordMergeDues('۳۰۰۰'), 3000);
  assert.equal(normalizeCustomerRecordMergeDues('3,000'), 3000);
  assert.equal(normalizeCustomerRecordMergeDues('۱۲,۵۰۰'), 12500);
  assert.equal(normalizeCustomerRecordMergeDues('30,00'), null);
  assert.equal(normalizeCustomerRecordMergeDues('Rs 3000'), null);
});

test('fix 13: merged dues past the safe-integer range are refused, never stored imprecisely', () => {
  assert.equal(normalizeCustomerRecordMergeDues('9'.repeat(400)), null);
  assert.equal(normalizeCustomerRecordMergeDues('9007199254740993'), null);
  assert.equal(normalizeCustomerRecordMergeDues(9007199254740993), null);
  assert.equal(normalizeCustomerRecordMergeDues(3000), 3000);
});

test('fix 14: the operator cannot approve their own merge', () => {
  assert.equal(normalizeCustomerRecordMerge(merge({ approver: 'saad' })), null);
  assert.equal(recordCustomerRecordMerge([], merge({ approver: ' Saad ' })).length, 0);
  assert.equal(recordCustomerRecordMerge([], merge()).length, 1);
});

test('fix 15: a stored merge list never double-counts a note or a merged-away record', () => {
  const list = normalizeCustomerRecordMergeList([merge(), merge(), merge({ id: 'CRM-2' }),
    merge({ id: 'crm-1', mergedAwayRecord: 'CUST-9', recordsMerged: ['CUST-1', 'CUST-9'] })]);
  assert.equal(list.length, 1);
  assert.equal(list[0].id, 'CRM-1');
});

test('fix 16: a refused merge returns the cleaned list, not the raw stored entries', () => {
  const after = recordCustomerRecordMerge([{ bad: true }, merge()], merge({ approver: '' }));
  assert.equal(after.length, 1);
  assert.equal(after[0].id, 'CRM-1');
  const duplicate = recordCustomerRecordMerge([merge()], merge({ id: 'crm-1', mergedDues: 5000 }));
  assert.equal(duplicate.length, 1);
  assert.equal(duplicate[0].mergedDues, 3000);
});

test('fix 17: a record already merged away cannot become a survivor and reverse the merge', () => {
  const first = recordCustomerRecordMerge([], merge());
  const cycle = recordCustomerRecordMerge(first, merge({
    id: 'CRM-2', survivingRecord: 'CUST-2', mergedAwayRecord: 'CUST-1',
    recordsMerged: ['CUST-2', 'CUST-1'],
  }));
  assert.equal(cycle.length, 1);
  // A genuine chain (survivor later merged into a third record) still records.
  const chain = recordCustomerRecordMerge(first, merge({
    id: 'CRM-3', survivingRecord: 'CUST-3', mergedAwayRecord: 'CUST-1',
    recordsMerged: ['CUST-3', 'CUST-1'],
  }));
  assert.equal(chain.length, 2);
});

test('fix 18: newlines inside merge names and references collapse to one line', () => {
  const clean = normalizeCustomerRecordMerge(merge({ operator: 'Saad\nKhan', approver: 'Owner\tOne' }));
  assert.equal(clean.operator, 'Saad Khan');
  assert.equal(clean.approver, 'Owner One');
});

test('fix 19: merged history refuses a partial dues total when a record is missing', () => {
  assert.equal(customerRecordMergeMergedHistory(merge(),
    [{ reference: 'CUST-1', dues: 2000, history: [] }]), null);
  assert.equal(customerRecordMergeMergedHistory(merge(), [
    { reference: 'CUST-1', dues: 2000, history: [] },
    { reference: 'CUST-2', dues: 'unknown', history: [] },
  ]), null);
  const full = customerRecordMergeMergedHistory(merge(), [
    { reference: 'CUST-1', dues: 2000, history: [] },
    { reference: 'CUST-2', dues: 1000, history: [] },
  ]);
  assert.equal(full.dues, 3000);
});

test('fix 20: merge CSV cells open as text, never as spreadsheet formulas', () => {
  const csv = customerRecordMergeCsv([merge({ operator: '=2+5', approver: '@SUM(A1)' })]);
  assert.ok(csv.includes("'=2+5"));
  assert.ok(csv.includes("'@SUM(A1)"));
  assert.ok(!csv.includes(',=2+5'));
});
