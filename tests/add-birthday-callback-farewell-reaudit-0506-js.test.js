import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeBirthdayRow, normalizeBirthdayRows, validBirthdayDate } from '../birthday-month.js';
import { recordCallback, normalizeCallbackQueueList, callbackQueueCsv, validCallbackQueueTime } from '../callback-queue.js';
import { normalizeFarewellNote, validFarewellNoteDate } from '../farewell-note.js';

// Pattern-fake/dummy fixtures only — never a real customer. Old IDs are never rewritten.
const ali = { customer: 'Ali Raza', date: '1990-03-05', mohalla: 'Mohalla Dummy' };
const cb = { id: 'CB-1', customer: 'Ali Raza', requestedDate: '2026-12-22', requestedTime: '10:30', reason: 'Call about dummy package', status: 'pending' };
const fw = { id: 'FW-1', customer: 'Ali Raza', date: '2026-12-20', message: 'Wished him well dummy.', returnInvited: 'yes' };

test('B1 birthday: punctuated placeholder customer refused, mohalla emptied', () => {
  assert.equal(normalizeBirthdayRow({ ...ali, customer: '(none)' }), null);
  assert.equal(normalizeBirthdayRow({ ...ali, mohalla: 'N/A.' }).mohalla, '');
});
test('B2 birthday: slash/dot date canonicalised, strict validator unchanged', () => {
  assert.equal(normalizeBirthdayRow({ ...ali, date: '1990/03/05' }).date, '1990-03-05');
  assert.equal(normalizeBirthdayRow({ ...ali, date: '1990.03.05' }).date, '1990-03-05');
  assert.equal(validBirthdayDate('1990/03/05'), false);
});
test('B3 birthday: throwing-getter row dropped, rest kept', () => {
  const bad = {}; Object.defineProperty(bad, 'customer', { get() { throw new Error('x'); } });
  const rows = normalizeBirthdayRows([bad, ali]);
  assert.equal(rows.length, 1); assert.equal(rows[0].customer, 'Ali Raza');
});
test('B4 birthday: control characters stripped from customer/mohalla', () => {
  const row = normalizeBirthdayRow({ ...ali, customer: 'Ali\u0007 Raza', mohalla: 'Mohalla\u0000 Dummy' });
  assert.equal(row.customer, 'Ali Raza'); assert.equal(row.mohalla, 'Mohalla Dummy');
});
test('B5 birthday: fullwidth placeholder refused/emptied', () => {
  assert.equal(normalizeBirthdayRow({ ...ali, customer: 'ｎｏｎｅ' }), null);
  assert.equal(normalizeBirthdayRow({ ...ali, mohalla: 'ｕｎｋｎｏｗｎ' }).mohalla, '');
});
test('B6 birthday: absurd year refused', () => {
  assert.equal(normalizeBirthdayRow({ ...ali, date: '1899-03-05' }), null);
  assert.equal(normalizeBirthdayRow({ ...ali, date: '2101-03-05' }), null);
});
test('B7 birthday: fullwidth duplicate customer dropped, first kept', () => {
  assert.equal(normalizeBirthdayRows([ali, { ...ali, customer: 'Ａｌｉ Ｒａｚａ', date: '1991-03-05' }]).length, 1);
});
test('C8 callback: zero/negative/non-integer id refused', () => {
  for (const id of [0, -2, 1.5, '0']) assert.equal(recordCallback([], { ...cb, id }).length, 0);
});
test('C9 callback: slash/dot date and dot time canonicalised, strict validator unchanged', () => {
  const rows = recordCallback([], { ...cb, requestedDate: '2026/12/22', requestedTime: '9.05' });
  assert.equal(rows[0].requestedDate, '2026-12-22'); assert.equal(rows[0].requestedTime, '09:05');
  assert.equal(validCallbackQueueTime('9:05'), false);
});
test('C10 callback: throwing-getter entry dropped, rest kept', () => {
  const bad = {}; Object.defineProperty(bad, 'id', { get() { throw new Error('x'); } });
  assert.equal(normalizeCallbackQueueList([bad, cb]).length, 1);
});
test('C11 callback: deleted/archived flag dropped', () => {
  assert.equal(recordCallback([], { ...cb, deleted: true }).length, 0);
  assert.equal(recordCallback([], { ...cb, archived: 'true' }).length, 0);
});
test('C12 callback: punctuated placeholder customer/reason refused', () => {
  assert.equal(recordCallback([], { ...cb, customer: '(unknown)' }).length, 0);
  assert.equal(recordCallback([], { ...cb, reason: 'N/A.' }).length, 0);
});
test('C13 callback: punctuated/fullwidth status folds, archived. dropped', () => {
  assert.equal(recordCallback([], { ...cb, status: 'done.' })[0].status, 'done');
  assert.equal(recordCallback([], { ...cb, status: 'ｄｏｎｅ' })[0].status, 'done');
  assert.equal(recordCallback([], { ...cb, status: 'archived.' }).length, 0);
});
test('C14 callback: CSV pipe/percent formula guard', () => {
  const csv = callbackQueueCsv([{ ...cb, customer: '|dummy', reason: '%dummy' }]);
  assert.ok(csv.includes("'|dummy")); assert.ok(csv.includes("'%dummy"));
});
test('F15 farewell: zero/negative/non-integer id refused', () => {
  for (const id of [0, -2, 1.5, '0']) assert.equal(normalizeFarewellNote({ ...fw, id }), null);
});
test('F16 farewell: slash/dot date canonicalised, strict validator unchanged', () => {
  assert.equal(normalizeFarewellNote({ ...fw, date: '2026/12/20' }).date, '2026-12-20');
  assert.equal(normalizeFarewellNote({ ...fw, date: '2026.12.20' }).date, '2026-12-20');
  assert.equal(validFarewellNoteDate('2026/12/20'), false);
});
test('F17 farewell: deleted flag / archived status dropped', () => {
  assert.equal(normalizeFarewellNote({ ...fw, deleted: true }), null);
  assert.equal(normalizeFarewellNote({ ...fw, status: 'archived' }), null);
});
test('F18 farewell: punctuated placeholder customer/message refused', () => {
  assert.equal(normalizeFarewellNote({ ...fw, customer: '(none)' }), null);
  assert.equal(normalizeFarewellNote({ ...fw, message: 'N/A.' }), null);
});
test('F19 farewell: control characters stripped', () => {
  const row = normalizeFarewellNote({ ...fw, customer: 'Ali\u0007 Raza', message: 'Wished\u0000 him well dummy.' });
  assert.equal(row.customer, 'Ali Raza'); assert.equal(row.message, 'Wished him well dummy.');
});
test('F20 farewell: punctuated/fullwidth returnInvited no folds false', () => {
  assert.equal(normalizeFarewellNote({ ...fw, returnInvited: 'no.' }).returnInvited, false);
  assert.equal(normalizeFarewellNote({ ...fw, returnInvited: 'ｎｏ' }).returnInvited, false);
});
