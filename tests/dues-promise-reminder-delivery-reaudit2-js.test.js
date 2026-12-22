// Dues promise-tracker / reminder-log / promise-delivery-check
// re-audit 2: 20 counted fixes, each pinned below with pattern-fake
// data only. Compound placeholders, fallback fields, slash/dot
// dates, tatweel/bracket canonical ids, safe written spellings.
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizePromise, normalizePromiseList, findPromise, removePromise, markPromiseDone } from '../promise-tracker.js';
import { normalizeReminder, normalizeReminderList, reminderCountForBill, remindersForCustomer } from '../reminder-log.js';
import { normalizePromiseDeliveryCheckList, findPromiseDeliveryCheck, removePromiseDeliveryCheck } from '../promise-delivery-check.js';

const base = { id: 'P-1', customerId: 'C-1', promise: 'Visit dummy mohalla', dueDate: '2026-12-25' };
const rem = { id: 'PR-1', customerId: 'C-1', billId: 'B-1', date: '2026-12-20', channel: 'whatsapp', draftRef: 'D-1' };
const chk = { id: 'K-1', promiseRef: 'P-1', customer: 'C-1', promiseDate: '2026-12-18', promised: 'Visit', delivered: 'Visited', deliveredDate: '2026-12-19', outcome: 'met', note: 'Dummy note' };
const TAT = 'ـ';

test('T1 compound placeholder promise refused, pure Urdu kept', () => {
  assert.equal(normalizePromise({ ...base, id: 'undefined / null' }), null);
  assert.equal(normalizePromise({ ...base, promise: 'n/a - undefined' }), null);
  assert.notEqual(normalizePromise({ ...base, promise: 'کل وزٹ ہوگا' }), null);
});
test('T2 fallback fields rescue a placeholder primary', () => {
  const r = normalizePromise({ id: 'undefined', promiseId: 'P-9', customer_id: 'C-9', text: 'Visit', promisedBy: '2026-12-25' });
  assert.equal(r.id, 'P-9'); assert.equal(r.customerId, 'C-9'); assert.equal(r.promise, 'Visit');
});
test('T3 slash/dot single-digit promise dates canonical, impossible refused', () => {
  assert.equal(normalizePromise({ ...base, dueDate: '2026/12/5' }).dueDate, '2026-12-05');
  assert.equal(normalizePromise({ ...base, dueDate: '2026.12.06' }).dueDate, '2026-12-06');
  assert.equal(normalizePromise({ ...base, dueDate: '2026/2/30' }), null);
});
test('T4 tatweel promise id dedupes and looks up', () => {
  assert.equal(normalizePromiseList([base, { ...base, id: `P${TAT}-1` }]).length, 1);
  assert.equal(findPromise([base], `P${TAT}-1`).id, 'P-1');
});
test('T5 safe status spellings, undone and not done stay open', () => {
  assert.equal(normalizePromise({ ...base, status: 'Done.' }).status, 'done');
  assert.equal(normalizePromise({ ...base, status: 'ｄｏｎｅ' }).status, 'done');
  assert.equal(normalizePromise({ ...base, status: 'ہو گیا۔' }).status, 'done');
  assert.equal(normalizePromise({ ...base, status: 'undone' }).status, 'open');
  assert.equal(normalizePromise({ ...base, status: 'not done' }).status, 'open');
});
test('T6 bracket/trailing-dot promise ids canonical', () => {
  const r = normalizePromise({ ...base, id: '[P-1]', customerId: '(C-1).' });
  assert.equal(r.id, 'P-1'); assert.equal(r.customerId, 'C-1');
  assert.equal(removePromise([base], '[P-1].').length, 0);
});
test('T7 absurd promise year refused, 2100 kept, slash completion date', () => {
  assert.equal(normalizePromise({ ...base, dueDate: '9999-12-25' }), null);
  assert.notEqual(normalizePromise({ ...base, dueDate: '2100-12-25' }), null);
  assert.equal(markPromiseDone([base], 'P-1', '2026/12/24')[0].status, 'done');
});
test('R1 compound placeholder reminder refused, Urdu bill kept', () => {
  assert.equal(normalizeReminder({ ...rem, customerId: 'null / undefined' }), null);
  assert.notEqual(normalizeReminder({ ...rem, billId: 'دسمبر بل' }), null);
});
test('R2 fallback fields rescue a placeholder primary', () => {
  const r = normalizeReminder({ id: 'n/a', reminderId: 'PR-9', customer_id: 'C-9', billRef: 'B-9', sentDate: '2026-12-20', via: 'sms', templateRef: 'D-9' });
  assert.equal(r.id, 'PR-9'); assert.equal(r.billId, 'B-9');
  assert.equal(r.channel, 'sms'); assert.equal(r.draftRef, 'D-9');
});
test('R3 slash/dot reminder dates canonical, impossible and absurd refused', () => {
  assert.equal(normalizeReminder({ ...rem, date: '2026/12/5' }).date, '2026-12-05');
  assert.equal(normalizeReminder({ ...rem, date: '2026.12.06' }).date, '2026-12-06');
  assert.equal(normalizeReminder({ ...rem, date: '2026/2/30' }), null);
  assert.equal(normalizeReminder({ ...rem, date: '9999-12-20' }), null);
});
test('R4 safe channel spellings, ambiguous phrase refused', () => {
  assert.equal(normalizeReminder({ ...rem, channel: 'SMS.' }).channel, 'sms');
  assert.equal(normalizeReminder({ ...rem, channel: 'ｓｍｓ' }).channel, 'sms');
  assert.equal(normalizeReminder({ ...rem, channel: 'call' }).channel, 'phone');
  assert.equal(normalizeReminder({ ...rem, channel: 'واٹس ایپ۔' }).channel, 'whatsapp');
  assert.equal(normalizeReminder({ ...rem, channel: 'whatsapp group' }), null);
});
test('R5 tatweel reminder id dedupes, tatweel bill counts', () => {
  assert.equal(normalizeReminderList([rem, { ...rem, id: `PR${TAT}-1` }]).length, 1);
  assert.equal(reminderCountForBill([rem], `B${TAT}-1`), 1);
});
test('R6 bracket bill canonical, fullwidth customer query finds', () => {
  assert.equal(normalizeReminder({ ...rem, billId: '[B-1].' }).billId, 'B-1');
  assert.equal(remindersForCustomer([rem], 'Ｃ-１').length, 1);
});
test('R7 compound placeholder draft dropped, Urdu draft kept', () => {
  assert.equal(normalizeReminder({ ...rem, draftRef: 'undefined - n/a' }).draftRef, '');
  assert.equal(normalizeReminder({ ...rem, draftRef: 'اردو مسودہ' }).draftRef, 'اردو مسودہ');
});
test('D1 compound placeholder check refused, Urdu customer kept', () => {
  assert.equal(normalizePromiseDeliveryCheckList([{ ...chk, promiseRef: 'undefined / null' }]).length, 0);
  assert.equal(normalizePromiseDeliveryCheckList([{ ...chk, customer: 'ڈمی گاہک' }]).length, 1);
});
test('D2 fallback fields rescue a placeholder primary', () => {
  const r = normalizePromiseDeliveryCheckList([{ id: 'n/a', checkId: 'K-9', promiseId: 'P-9', customerId: 'C-9', promisedDate: '2026-12-18', promisedText: 'Visit', deliveredText: 'Visited', deliveryDate: '2026-12-19', result: 'met', remarks: 'Note' }])[0];
  assert.equal(r.id, 'K-9'); assert.equal(r.promiseRef, 'P-9');
  assert.equal(r.customer, 'C-9'); assert.equal(r.outcome, 'met');
});
test('D3 slash/dot check and followup dates canonical, impossible and absurd refused', () => {
  const r = normalizePromiseDeliveryCheckList([{ ...chk, promiseDate: '2026/12/18', deliveredDate: '2026.12.19', followups: [{ date: '2026/12/20', note: 'Called' }] }])[0];
  assert.equal(r.promiseDate, '2026-12-18'); assert.equal(r.deliveredDate, '2026-12-19');
  assert.equal(r.followups[0].date, '2026-12-20');
  assert.equal(normalizePromiseDeliveryCheckList([{ ...chk, deliveredDate: '2026/2/30' }]).length, 0);
  assert.equal(normalizePromiseDeliveryCheckList([{ ...chk, promiseDate: '9999-12-18', deliveredDate: '9999-12-19' }]).length, 0);
});
test('D4 safe outcome spellings, unmet and not met refused', () => {
  assert.equal(normalizePromiseDeliveryCheckList([{ ...chk, outcome: 'Met.' }])[0].outcome, 'met');
  assert.equal(normalizePromiseDeliveryCheckList([{ ...chk, outcome: 'ｍｅｔ' }])[0].outcome, 'met');
  assert.equal(normalizePromiseDeliveryCheckList([{ ...chk, outcome: 'مکمل۔' }])[0].outcome, 'met');
  assert.equal(normalizePromiseDeliveryCheckList([{ ...chk, outcome: 'unmet' }]).length, 0);
  assert.equal(normalizePromiseDeliveryCheckList([{ ...chk, outcome: 'not met' }]).length, 0);
});
test('D5 tatweel promise reference dedupes, bracket/tatweel lookup', () => {
  assert.equal(normalizePromiseDeliveryCheckList([chk, { ...chk, id: 'K-2', promiseRef: `P${TAT}-1` }]).length, 1);
  assert.equal(findPromiseDeliveryCheck([chk], '[K-1].').id, 'K-1');
  assert.equal(removePromiseDeliveryCheck([chk], `K${TAT}-1`).length, 0);
});
test('D6 followup fallback fields, compound placeholder note dropped', () => {
  const r = normalizePromiseDeliveryCheckList([{ ...chk, followups: [
    { followupDate: '2026-12-20', text: 'Called dummy' },
    { date: '2026-12-21', note: 'undefined - n/a' },
  ] }])[0];
  assert.equal(r.followups.length, 1);
  assert.equal(r.followups[0].note, 'Called dummy');
});
