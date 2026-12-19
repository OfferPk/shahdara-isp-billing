// Add Customer gate/preference/document JS batch — pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeGateAccessInstruction,
  normalizeGateAccessInstructionList,
  recordGateAccessInstruction,
  gateAccessInstructionForCustomer,
  gateAccessInstructionSectionHtml,
  isStrictGateAccessInstructionDate,
} from '../gate-access-instruction.js';
import {
  normalizePreferenceChangeList,
  recordPreferenceChange,
  removePreferenceChange,
  findPreferenceChange,
  addPreferenceChangeNote,
  preferenceChangeCustomers,
  preferenceChangesForCustomer,
  preferenceChangeCsv,
  validPreferenceChangeDate,
} from '../preference-change.js';
import {
  normalizeDocumentReceipt,
  normalizeDocumentReceiptList,
  recordDocumentReceipt,
  documentReceiptCustomers,
  documentReceiptsForCustomer,
  documentReceiptCsv,
  documentReceiptText,
  validDocumentReceiptDate,
} from '../document-receipt.js';

const gate = (o = {}) => ({ id: 'GAI-1', customerId: 'CUST-1', instruction: 'Call first', notedBy: 'Saad', notedDate: '2026-11-06', ...o });
const pref = (o = {}) => ({ id: 'PC-1', customer: 'Fake Customer', preference: 'Message language', oldValue: 'Roman Urdu', newValue: 'Urdu script', date: '2026-11-02', operator: 'Saad', note: '', ...o });
const doc = (o = {}) => ({ id: 'DR-1', customer: 'Fake Customer', documentType: 'CNIC copy', dateReceived: '2026-11-02', receivedBy: 'Saad', ...o });

test('1 gate: placeholder instruction/id/customer refused, placeholder notedBy dropped', () => {
  assert.equal(normalizeGateAccessInstruction(gate({ instruction: 'N/A' })), null);
  assert.equal(normalizeGateAccessInstruction(gate({ instruction: '-' })), null);
  assert.equal(normalizeGateAccessInstruction(gate({ id: 'n/a' })), null);
  assert.equal(normalizeGateAccessInstruction(gate({ customerId: 'not set' })), null);
  assert.equal(normalizeGateAccessInstruction(gate({ notedBy: 'unknown' })).notedBy, '');
});

test('2 gate: fullwidth/ZWSP customerId is the same customer, bidi stripped', () => {
  const list = normalizeGateAccessInstructionList([gate(), gate({ id: 'GAI-2', customerId: 'ＣＵＳＴ\u200b-1', instruction: 'Ring twice' })]);
  assert.equal(list.length, 1);
  assert.equal(normalizeGateAccessInstruction(gate({ instruction: 'Call\u202efirst' })).instruction, 'Callfirst');
  assert.equal(gateAccessInstructionForCustomer([gate()], 'ｃｕｓｔ-1').id, 'GAI-1');
});

test('3 gate: Urdu-digit notedDate folds to ASCII, year 0000 refused', () => {
  assert.equal(normalizeGateAccessInstruction(gate({ notedDate: '۲۰۲۶-۱۱-۰۶' })).notedDate, '2026-11-06');
  assert.equal(isStrictGateAccessInstructionDate('0000-01-01'), false);
  assert.equal(normalizeGateAccessInstruction(gate({ notedDate: '0000-01-01' })), null);
});

test('4 gate: newline/extra-space instruction collapses to one line', () => {
  assert.equal(normalizeGateAccessInstruction(gate({ instruction: 'Call\n  first\tthen knock' })).instruction, 'Call first then knock');
});

test('5 gate: null labels do not crash section, numeric ids match', () => {
  const html = gateAccessInstructionSectionHtml({ id: 123 }, [gate({ customerId: 123 })], null);
  assert.ok(html.includes('Call first'));
  assert.equal(normalizeGateAccessInstruction(gate({ id: 7 })).id, '7');
  assert.equal(normalizeGateAccessInstruction(gate({ id: true })), null);
});

test('6 gate: recording with another customer id never duplicates ids', () => {
  const out = recordGateAccessInstruction([gate()], gate({ customerId: 'CUST-2', instruction: 'Ring twice' }));
  assert.equal(out.length, 1);
  assert.equal(out[0].customerId, 'CUST-1');
});

test('7 gate: length cap never splits a surrogate pair', () => {
  const clean = normalizeGateAccessInstruction(gate({ instruction: 'x'.repeat(199) + '\u{1F600}\u{1F600}' }));
  assert.equal(/[\uD800-\uDBFF]$/.test(clean.instruction), false);
  assert.ok(clean.instruction.endsWith('\u{1F600}'));
});

test('8 preference: same old/new value is not a change', () => {
  assert.deepEqual(recordPreferenceChange([], pref({ oldValue: 'Urdu script', newValue: ' urdu  script ' })), []);
  assert.deepEqual(recordPreferenceChange([], pref({ oldValue: '0300 111', newValue: '0300\u200b111' })), []);
});

test('9 preference: placeholder customer/preference/operator refused', () => {
  assert.deepEqual(recordPreferenceChange([], pref({ customer: 'N/A' })), []);
  assert.deepEqual(recordPreferenceChange([], pref({ preference: '-' })), []);
  assert.deepEqual(recordPreferenceChange([], pref({ operator: 'unknown' })), []);
  assert.deepEqual(recordPreferenceChange([], pref({ newValue: 'not set' })), []);
});

test('10 preference: duplicate id case/fullwidth variant deduped, find/remove canonical', () => {
  const list = normalizePreferenceChangeList([pref(), pref({ id: 'ｐｃ-1', date: '2026-11-09' })]);
  assert.equal(list.length, 1);
  assert.equal(findPreferenceChange(list, 'pc-1').id, 'PC-1');
  assert.deepEqual(removePreferenceChange(list, 'PC-1 '), []);
});

test('11 preference: Urdu-digit date folds, year 0000 refused', () => {
  const out = recordPreferenceChange([], pref({ date: '۲۰۲۶-۱۱-۰۲' }));
  assert.equal(out[0].date, '2026-11-02');
  assert.equal(validPreferenceChangeDate('0000-06-15'), false);
});

test('12 preference: CSV formula cells guarded, phone/negative untouched', () => {
  const csv = preferenceChangeCsv([pref({ customer: '=2+5', oldValue: '03001234567', newValue: '-200.00', note: '@SUM(A1)' })]);
  assert.ok(csv.includes('"\'=2+5"'));
  assert.ok(csv.includes('"03001234567"'));
  assert.ok(csv.includes('"-200.00"'));
  assert.ok(csv.includes('"\'@SUM(A1)"'));
});

test('13 preference: exact duplicate follow-up is not appended twice', () => {
  const once = addPreferenceChangeNote([pref()], 'PC-1', '۲۰۲۶-۱۱-۰۸', 'Confirmed.');
  assert.equal(once[0].followups[0].date, '2026-11-08');
  const twice = addPreferenceChangeNote(once, 'PC-1', '2026-11-08', ' Confirmed. ');
  assert.equal(twice[0].followups.length, 1);
});

test('14 preference: customer spelling variants are one customer', () => {
  const list = [pref(), pref({ id: 'PC-2', customer: 'Fake\u200b  Customer', date: '2026-11-03' })];
  assert.deepEqual(preferenceChangeCustomers(list), ['Fake Customer']);
  assert.equal(preferenceChangesForCustomer(list, 'fake customer').length, 2);
});

test('15 document: placeholder customer/type/receiver refused', () => {
  assert.equal(normalizeDocumentReceipt(doc({ customer: 'N/A' })), null);
  assert.equal(normalizeDocumentReceipt(doc({ documentType: '-' })), null);
  assert.equal(normalizeDocumentReceipt(doc({ receivedBy: 'unknown' })), null);
  assert.equal(normalizeDocumentReceipt(doc({ id: 'none' })), null);
});

test('16 document: duplicate id variant and duplicate receipt deduped', () => {
  assert.equal(normalizeDocumentReceiptList([doc(), doc({ id: 'ｄｒ-1' })]).length, 1);
  assert.equal(recordDocumentReceipt([doc()], doc({ id: 'DR-2' })).length, 1);
  assert.equal(recordDocumentReceipt([doc()], doc({ id: 'DR-2', dateReceived: '2026-11-03' })).length, 2);
});

test('17 document: Urdu-digit date folds, year 0000 refused', () => {
  assert.equal(normalizeDocumentReceipt(doc({ dateReceived: '۲۰۲۶-۱۱-۰۲' })).dateReceived, '2026-11-02');
  assert.equal(validDocumentReceiptDate('0000-01-01'), false);
});

test('18 document: CSV formula cells guarded', () => {
  const csv = documentReceiptCsv([doc({ customer: '+Fake', documentType: '=CNIC' })]);
  assert.ok(csv.includes('"\'=CNIC"'));
  assert.ok(csv.includes('"\'+Fake"'));
});

test('19 document: customer variants merge, newline type collapses', () => {
  const list = [doc(), doc({ id: 'DR-2', customer: 'Fake\u200b Customer', documentType: 'Connection\nform', dateReceived: '2026-11-03' })];
  assert.deepEqual(documentReceiptCustomers(list), ['Fake Customer']);
  assert.equal(documentReceiptsForCustomer(list, 'FAKE  CUSTOMER').length, 2);
  assert.ok(documentReceiptText(list[1]).includes('Connection form'));
  assert.equal(documentReceiptText(list[1]).includes('\n'), false);
});

test('20 document: numeric id folds, bool id and bidi forge refused/stripped', () => {
  assert.equal(normalizeDocumentReceipt(doc({ id: 42 })).id, '42');
  assert.equal(normalizeDocumentReceipt(doc({ id: true })), null);
  assert.equal(normalizeDocumentReceipt(doc({ documentType: 'CNIC\u202ecopy' })).documentType, 'CNICcopy');
});
