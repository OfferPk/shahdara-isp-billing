import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeBirthdayRow, normalizeBirthdayRows, validBirthdayDate,
  validBirthdayMonth, monthName, birthdaysForMonth, birthdayMonthText,
  birthdayMonthsHtml, birthdayMonthCsv,
} from '../birthday-month.js';
import {
  recordCallback, findCallback, markCallbackDone, markCallbackMissed,
  rebookCallback, validCallbackQueueDate, validCallbackQueueTime,
  normalizeCallbackQueueList, callbackQueueCsv,
} from '../callback-queue.js';
import {
  recordFarewellNote, normalizeFarewellNoteList, validFarewellNoteDate,
  foldReturnInvited, farewellNoteCsv,
} from '../farewell-note.js';

// Pattern-fake fixtures only — never a real customer.
const ali = { customer: 'Ali Raza', date: '1990-01-15', mohalla: 'Bani' };
const cb = { id: 'CB-1', customer: 'Ali Raza', requestedDate: '2026-11-08', requestedTime: '10:30', reason: 'Speed drops.', status: 'pending' };
const fw = { id: 'FW-1', customer: 'Ali Raza', date: '2026-11-08', message: 'Wished him well.', returnInvited: 'yes' };

test('1 birthday: placeholder customer refused, placeholder mohalla blank', () => {
  assert.equal(normalizeBirthdayRow({ ...ali, customer: 'N/A' }), null);
  assert.equal(normalizeBirthdayRow({ ...ali, customer: 'unknown' }), null);
  assert.equal(normalizeBirthdayRow({ ...ali, mohalla: 'not set' }).mohalla, '');
});

test('2 birthday: bidi/ZW forge cleaned and duplicate variant dropped', () => {
  assert.equal(normalizeBirthdayRow({ ...ali, customer: 'Ali\u202E  Raza\u200b' }).customer, 'Ali Raza');
  assert.equal(normalizeBirthdayRows([ali, { ...ali, customer: 'ALI  RAZA', date: '1991-05-05' }]).length, 1);
});

test('3 birthday: Urdu/Arabic-digit date and month folded, year 0000 refused', () => {
  assert.equal(normalizeBirthdayRow({ ...ali, date: '۱۹۹۰-۰۱-۱۵' }).date, '1990-01-15');
  assert.equal(validBirthdayMonth('۳'), true);
  assert.equal(monthName('١٢'), 'December');
  assert.equal(validBirthdayDate('0000-02-29'), false);
});

test('4 birthday: archived/deleted row dropped, archived false spelling kept', () => {
  assert.equal(normalizeBirthdayRow({ ...ali, archived: 'true' }), null);
  assert.equal(normalizeBirthdayRow({ ...ali, deleted: true }), null);
  assert.notEqual(normalizeBirthdayRow({ ...ali, archived: 'false' }), null);
});

test('5 birthday: forged month view does not crash or print undefined', () => {
  assert.ok(!birthdayMonthText({}).includes('undefined'));
  assert.ok(!birthdayMonthsHtml([null]).includes('undefined'));
  assert.ok(!birthdayMonthCsv({ monthName: 'January', entries: [null] }).includes('undefined'));
});

test('6 birthday: CSV formula cells neutralised', () => {
  const csv = birthdayMonthCsv(birthdaysForMonth([{ customer: '=cmd', date: '1990-01-15', mohalla: '@x\ry' }], 1));
  assert.ok(csv.includes("'=cmd"));
  assert.ok(csv.includes("'@x y"));
});

test('7 callback: placeholder id/customer/reason refused, numeric id accepted', () => {
  assert.equal(recordCallback([], { ...cb, id: 'N/A' }).length, 0);
  assert.equal(recordCallback([], { ...cb, customer: 'unknown' }).length, 0);
  assert.equal(recordCallback([], { ...cb, reason: 'not set' }).length, 0);
  assert.equal(recordCallback([], { ...cb, id: 7 })[0].id, '7');
});

test('8 callback: bidi/ZW/newline forge cleaned', () => {
  const out = recordCallback([], { ...cb, customer: 'Ali\u202E  Raza', reason: 'Speed\u200b drops\nnow.' });
  assert.equal(out[0].customer, 'Ali Raza');
  assert.equal(out[0].reason, 'Speed drops now.');
});

test('9 callback: Urdu-digit date/time folded, year 0000 refused', () => {
  assert.equal(validCallbackQueueDate('۲۰۲۶-۱۱-۰۸'), true);
  assert.equal(validCallbackQueueTime('۱۰:۳۰'), true);
  assert.equal(recordCallback([], { ...cb, requestedDate: '۲۰۲۶-۱۱-۰۸', requestedTime: '۱۰:۳۰' })[0].requestedTime, '10:30');
  assert.equal(validCallbackQueueDate('0000-01-01'), false);
});

test('10 callback: duplicate id case/ZW variant refused, find is canonical', () => {
  assert.equal(recordCallback([cb], { ...cb, id: 'cb-1', reason: 'Other.' }).length, 1);
  assert.equal(findCallback([cb], ' CB-1 ').id, 'CB-1');
  assert.equal(normalizeCallbackQueueList([cb, { ...cb, id: 'CB\u200b-1' }]).length, 1);
});

test('11 callback: cancelled/archived status dropped, no-answer spacing folds missed', () => {
  assert.equal(recordCallback([], { ...cb, status: 'cancelled' }).length, 0);
  assert.equal(recordCallback([], { ...cb, status: 'archived' }).length, 0);
  assert.equal(recordCallback([], { ...cb, status: 'no  answer' })[0].status, 'missed');
});

test('12 callback: done is terminal and unchanged mark returns same list', () => {
  const doneList = markCallbackDone([cb], 'CB-1');
  assert.equal(rebookCallback(doneList, 'CB-1', '2026-11-12', '11:00')[0].status, 'done');
  assert.equal(markCallbackMissed(doneList, 'CB-1')[0].status, 'done');
  assert.equal(markCallbackDone(doneList, 'CB-9'), doneList);
});

test('13 callback: CSV formula cells neutralised', () => {
  assert.ok(callbackQueueCsv([{ ...cb, customer: '=cmd', reason: '+x' }]).includes('"\'=cmd"'));
});

test('14 farewell: placeholder refused, numeric id accepted', () => {
  assert.equal(recordFarewellNote([], { ...fw, id: 'N/A' }).length, 0);
  assert.equal(recordFarewellNote([], { ...fw, customer: 'unknown' }).length, 0);
  assert.equal(recordFarewellNote([], { ...fw, message: 'not set' }).length, 0);
  assert.equal(recordFarewellNote([], { ...fw, id: 7 })[0].id, '7');
});

test('15 farewell: bidi/ZW/newline forge cleaned', () => {
  const out = recordFarewellNote([], { ...fw, customer: 'Ali\u202E  Raza', message: 'Wished\u200b him\nwell.' });
  assert.equal(out[0].customer, 'Ali Raza');
  assert.equal(out[0].message, 'Wished him well.');
});

test('16 farewell: Urdu-digit date folded, year 0000 refused', () => {
  assert.equal(validFarewellNoteDate('۲۰۲۶-۱۱-۰۸'), true);
  assert.equal(recordFarewellNote([], { ...fw, date: '۲۰۲۶-۱۱-۰۸' })[0].date, '2026-11-08');
  assert.equal(validFarewellNoteDate('0000-01-01'), false);
});

test('17 farewell: one note per move-out and duplicate id case variant dropped', () => {
  assert.equal(recordFarewellNote([fw], { ...fw, id: 'FW-2', message: 'Again.' }).length, 1);
  assert.equal(normalizeFarewellNoteList([fw, { ...fw, id: 'fw-1', date: '2026-11-09' }]).length, 1);
});

test('18 farewell: return-invited numeric/spacing/bidi forge folds correctly', () => {
  assert.equal(foldReturnInvited(0), false);
  assert.equal(foldReturnInvited(1), true);
  assert.equal(foldReturnInvited('not  invited'), false);
  assert.equal(foldReturnInvited('false\u202E'), false);
});

test('19 farewell: CSV formula cells neutralised', () => {
  assert.ok(farewellNoteCsv([{ ...fw, customer: '=cmd', message: '@x' }]).includes('"\'=cmd"'));
});
