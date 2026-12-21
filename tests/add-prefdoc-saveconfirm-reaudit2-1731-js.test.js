import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizePreferenceChangeList, recordPreferenceChange, findPreferenceChange,
  addPreferenceChangeNote, preferenceChangesForCustomer,
} from '../preference-change.js';
import {
  normalizeDocumentReceiptList, recordDocumentReceipt, findDocumentReceipt,
  documentReceiptsForCustomer,
} from '../document-receipt.js';
import {
  normalizeSaveConfirmationSummary, saveConfirmationSummaryLines, saveConfirmationSummaryKey,
} from '../save-confirmation-summary.js';

// Pattern-fake fixtures only, never a real customer.
const p = { id: 'PC-1', customer: 'Dummy Customer', preference: 'Language', oldValue: 'Urdu', newValue: 'English', date: '2026-12-20', operator: 'Dummy Op' };
const d = { id: 'DR-1', customer: 'Dummy Customer', documentType: 'CNIC copy', dateReceived: '2026-12-20', receivedBy: 'Dummy Receiver' };
const s = { customerId: 'CUST-1', customerName: 'Dummy Customer', mohalla: 'Dummy Mohalla', amount: 1000, amountWords: 'One thousand', method: 'Cash', billMonth: '2026-12' };

test('1 punctuated placeholder refused in all three modules', () => {
  assert.equal(normalizePreferenceChangeList([{ ...p, customer: '(unknown)' }]).length, 0);
  assert.equal(normalizeDocumentReceiptList([{ ...d, documentType: '[not set]' }]).length, 0);
  assert.equal(normalizeSaveConfirmationSummary({ ...s, customerName: '(unknown)' }), null);
});
test('2 compound placeholder refused in all three modules', () => {
  assert.equal(normalizePreferenceChangeList([{ ...p, preference: 'not recorded yet' }]).length, 0);
  assert.equal(normalizeDocumentReceiptList([{ ...d, receivedBy: 'to be confirmed' }]).length, 0);
  assert.equal(normalizeSaveConfirmationSummary({ ...s, method: 'pending verification' }), null);
});
test('3 extended invisible marks are cleaned in all three modules', () => {
  assert.equal(normalizePreferenceChangeList([{ ...p, customer: 'Dummy\u034F Customer' }])[0].customer, 'Dummy Customer');
  assert.equal(normalizeDocumentReceiptList([{ ...d, documentType: 'CNIC\uFE0F copy' }])[0].documentType, 'CNIC copy');
  assert.equal(normalizeSaveConfirmationSummary({ ...s, customerName: 'Dummy\u061D Customer' }).customerName, 'Dummy Customer');
});
test('4 digit-script dates, month and amount fold to canonical figures', () => {
  assert.equal(normalizePreferenceChangeList([{ ...p, date: '२०२६-१२-२०' }])[0].date, '2026-12-20');
  assert.equal(normalizeDocumentReceiptList([{ ...d, dateReceived: '২০২৬-১২-২০' }])[0].dateReceived, '2026-12-20');
  const out = normalizeSaveConfirmationSummary({ ...s, billMonth: '२०२६-१२', amount: '१०००' });
  assert.equal(out.billMonth, '2026-12');
  assert.equal(out.amount, 1000);
});
test('5 bracket, unicode-minus, spaced and datetime dates store canonically', () => {
  assert.equal(normalizePreferenceChangeList([{ ...p, date: '[2026-12-20]' }])[0].date, '2026-12-20');
  assert.equal(normalizeDocumentReceiptList([{ ...d, dateReceived: '2026\u221212\u221220' }])[0].dateReceived, '2026-12-20');
  assert.equal(normalizeSaveConfirmationSummary({ ...s, billMonth: '2026 \u2212 12' }).billMonth, '2026-12');
  assert.equal(normalizePreferenceChangeList([{ ...p, date: '2026-12-20T10:00:00Z' }])[0].date, '2026-12-20');
});
test('6 canonical id lookup and key: hash and zero-pad match, stored id unchanged', () => {
  assert.equal(findPreferenceChange([p], '# pc-001').id, 'PC-1');
  assert.equal(findDocumentReceipt([d], '#dr-001').id, 'DR-1');
  assert.equal(
    saveConfirmationSummaryKey(normalizeSaveConfirmationSummary({ ...s, customerId: '# cust-001' })),
    saveConfirmationSummaryKey(normalizeSaveConfirmationSummary(s)),
  );
});
test('7 zero and negative ids are refused or emptied, numeric ids still kept', () => {
  assert.equal(normalizePreferenceChangeList([{ ...p, id: 0 }]).length, 0);
  assert.equal(normalizeDocumentReceiptList([{ ...d, id: -1 }]).length, 0);
  assert.equal(normalizeSaveConfirmationSummary({ ...s, customerId: 0 }).customerId, '');
  assert.equal(normalizeSaveConfirmationSummary({ ...s, customerId: -1 }).customerId, '');
  assert.equal(normalizePreferenceChangeList([{ ...p, id: 7 }])[0].id, '7');
});
test('8 gone fields are refused in all three modules', () => {
  assert.equal(normalizePreferenceChangeList([{ ...p, isDeleted: true }]).length, 0);
  assert.equal(normalizePreferenceChangeList([{ ...p, status: '(deleted)' }]).length, 0);
  assert.equal(normalizeDocumentReceiptList([{ ...d, deletedAt: '2026-12-21' }]).length, 0);
  assert.equal(normalizeSaveConfirmationSummary({ ...s, isDeleted: true }), null);
});
test('9 single-object list, follow-up and leg shapes still load', () => {
  assert.equal(normalizePreferenceChangeList(p).length, 1);
  assert.equal(normalizeDocumentReceiptList(d).length, 1);
  assert.equal(normalizePreferenceChangeList([{ ...p, followups: { date: '2026-12-21', note: 'Confirmed' } }])[0].followups.length, 1);
  assert.equal(normalizeSaveConfirmationSummary({ ...s, legs: { amount: 500, method: 'Easypaisa' } }).legs.length, 1);
});
test('10 snake_case field aliases load in all three modules', () => {
  assert.equal(normalizePreferenceChangeList([{ id: 'PC-1', customer: 'Dummy Customer', preference: 'Language', old_value: 'Urdu', new_value: 'English', date: '2026-12-20', operator: 'Dummy Op' }]).length, 1);
  assert.equal(normalizeDocumentReceiptList([{ id: 'DR-1', customer: 'Dummy Customer', document_type: 'CNIC copy', date_received: '2026-12-20', received_by: 'Dummy Receiver' }]).length, 1);
  const out = normalizeSaveConfirmationSummary({ customer_id: 'CUST-1', customer_name: 'Dummy Customer', mohalla: 'Dummy Mohalla', amount: 1000, amount_words: 'One thousand', method: 'Cash', bill_month: '2026-12' });
  assert.equal(out.customerName, 'Dummy Customer');
  assert.equal(out.billMonth, '2026-12');
});
test('11 accent-fold same value, duplicate receipt and placeholder are refused', () => {
  assert.equal(normalizePreferenceChangeList([{ ...p, oldValue: 'Café', newValue: 'cafe' }]).length, 0);
  assert.equal(normalizeDocumentReceiptList([
    { ...d, customer: 'Café Dummy' },
    { ...d, id: 'DR-2', customer: 'cafe dummy' },
  ]).length, 1);
  assert.equal(normalizeSaveConfirmationSummary({ ...s, customerName: 'unknówn' }), null);
});
test('12 throwing getter element and follow-up never break the list', () => {
  const a = [p, 'x']; Object.defineProperty(a, '1', { get() { throw new Error('x'); } });
  const b = [d, 'x']; Object.defineProperty(b, '1', { get() { throw new Error('x'); } });
  const followups = [{ date: '2026-12-21', note: 'Confirmed' }, 'x'];
  Object.defineProperty(followups, '1', { get() { throw new Error('x'); } });
  assert.equal(normalizePreferenceChangeList(a).length, 1);
  assert.equal(normalizeDocumentReceiptList(b).length, 1);
  assert.equal(normalizePreferenceChangeList([{ ...p, followups }])[0].followups.length, 1);
});
test('13 bracketed paste shapes store unwrapped in all three modules', () => {
  assert.equal(normalizePreferenceChangeList([{ ...p, customer: '[Dummy Customer]' }])[0].customer, 'Dummy Customer');
  assert.equal(normalizeDocumentReceiptList([{ ...d, documentType: '(CNIC copy)' }])[0].documentType, 'CNIC copy');
  const out = normalizeSaveConfirmationSummary({ ...s, customerName: '[Dummy Customer]', method: '(Cash)' });
  assert.equal(out.customerName, 'Dummy Customer');
  assert.equal(out.method, 'Cash');
});
test('14 trailing punctuation same value and duplicate are not a change or a second receipt', () => {
  assert.equal(normalizePreferenceChangeList([{ ...p, oldValue: 'Urdu.', newValue: 'Urdu' }]).length, 0);
  assert.equal(normalizeDocumentReceiptList([d, { ...d, id: 'DR-2', documentType: 'CNIC copy.' }]).length, 1);
  assert.equal(normalizeSaveConfirmationSummary({ ...s, method: 'Cash.' }).method, 'Cash');
});
test('15 follow-up aliases, placeholder drop and canonical annotate date and id', () => {
  const entry = normalizePreferenceChangeList([{ ...p, followups: [
    { note: 'Confirmed', notedDate: '[2026-12-21]' },
    { text: '(unknown)', date: '2026-12-21' },
  ] }])[0];
  assert.deepEqual(entry.followups, [{ date: '2026-12-21', note: 'Confirmed' }]);
  assert.equal(addPreferenceChangeNote([p], '#pc-001', '2026\u221212\u221221', 'Confirmed')[0].followups.length, 1);
});
test('16 punctuated or compound optional text reads as empty or Unassigned', () => {
  assert.equal(normalizePreferenceChangeList([{ ...p, note: '(unknown)' }])[0].note, '');
  const out = normalizeSaveConfirmationSummary({ ...s, mohalla: '(unknown)', amountWords: 'not recorded yet' });
  assert.equal(out.mohalla, 'Unassigned');
  assert.equal(out.amountWords, '');
});
test('17 canonical duplicate record and identical split leg stay one', () => {
  assert.equal(recordPreferenceChange([p], { ...p, id: '#pc-001', date: '2026-12-21' }).length, 1);
  assert.equal(recordDocumentReceipt([d], { ...d, id: 'DR-2', customer: '[Dummy Customer]' }).length, 1);
  const out = normalizeSaveConfirmationSummary({ ...s, legs: [
    { amount: 500, method: 'Easypaisa' },
    { amount: 500, method: 'Easypaisa' },
  ] });
  assert.equal(out.legs.length, 1);
});
test('18 customer lookup by bracket, accent and punctuation spelling', () => {
  assert.equal(preferenceChangesForCustomer([p], '[dummy customer]').length, 1);
  assert.equal(documentReceiptsForCustomer([d], 'DUMMY CUSTOMER.').length, 1);
  const lines = saveConfirmationSummaryLines({ customerName: '[Dummy Customer]', amount: 1000, method: 'Cash', billLabel: 'December 2026 bill' });
  assert.equal(lines[0].value, 'Dummy Customer');
});
test('19 advance flag, overpayment choice and leg method spellings are honoured', () => {
  const adv = normalizeSaveConfirmationSummary({ ...s, advance: 'yes', advanceTargetMonth: '2027-01' });
  assert.equal(adv.advance, true);
  assert.equal(adv.billLabel, 'Advance credit for January 2027');
  const out = normalizeSaveConfirmationSummary({ ...s, overpaymentExtraCents: 50000, overpaymentChoice: '(advance)' });
  assert.equal(out.overpaymentChoice, 'advance');
  const leg = normalizeSaveConfirmationSummary({ ...s, legs: [{ amount: 500, paymentMethod: 'Easypaisa' }] });
  assert.equal(leg.legs[0].method, 'Easypaisa');
});
test('20 amount paste shapes and numeric same value are canonical', () => {
  assert.equal(normalizeSaveConfirmationSummary({ ...s, amount: '[1,000]' }).amount, 1000);
  assert.equal(normalizeSaveConfirmationSummary({ ...s, amount: 'PKR 1,000' }).amount, 1000);
  assert.equal(normalizePreferenceChangeList([{ ...p, oldValue: '1,000', newValue: '1000' }]).length, 0);
});
