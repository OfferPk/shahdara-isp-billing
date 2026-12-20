import test from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../dormant-checkin.js';
import * as E from '../exit-reasons.js';
import * as F from '../farewell-note.js';

// Slot 7 Customers re-audit 2026-12-20 17:50 PKT: dormant-checkin +
// exit-reasons + farewell-note, 20 counted fixes. Pattern-fake only.
function boom() {
  const o = {};
  for (const k of ['id', 'customerId', 'customer']) {
    Object.defineProperty(o, k, { get() { throw new Error('boom'); } });
  }
  return o;
}

test('1 dormant fullwidth date folds to strict date', () => {
  assert.equal(D.normalizeDormantCustomer({ id: 'D-1', customerId: 'C-1', contactDate: '２０２６-０１-０５' }).contactDate, '2026-01-05');
});
test('2 dormant disguised placeholder refused, mohalla cleared', () => {
  assert.equal(D.normalizeDormantCustomer({ id: 'D-1', customerId: 'un\u0640known' }), null);
  assert.equal(D.normalizeDormantCustomer({ id: 'ｎ/ａ', customerId: 'C-1' }), null);
  assert.equal(D.normalizeDormantCustomer({ id: 'D-1', customerId: 'C-1', mohalla: 'un\u00adknown' }).mohalla, '');
});
test('3 dormant absurd year refused in date and today', () => {
  assert.equal(D.normalizeDormantCustomer({ id: 'D-1', customerId: 'C-1', contactDate: '9999-01-05' }).contactDate, '');
  assert.equal(D.dormantIsDormant({ id: 'D-1', customerId: 'C-1', paidUp: true }, {}, '9999-01-05'), false);
});
test('4 dormant numeric id and customerId accepted', () => {
  assert.equal(D.normalizeDormantCustomer({ id: 7, customerId: 42 }).customerId, '42');
});
test('5 dormant canonical id match, stored id unchanged', () => {
  const list = [{ id: 'D-01', customerId: 'C-01', paidUp: true, contactDate: '2025-01-01' }];
  assert.equal(D.findDormantCustomer(list, 'd 1').customerId, 'C-01');
  assert.equal(D.removeDormantCustomer(list, 'D1').length, 0);
  assert.equal(D.normalizeDormantCustomerList([...list, { id: 'D-2', customerId: 'c 1' }]).length, 1);
});
test('6 dormant throwing-getter row skipped', () => {
  assert.equal(D.normalizeDormantCustomerList([boom(), { id: 'D-1', customerId: 'C-1' }]).length, 1);
});
test('7 dormant paidUp and silenceDays fullwidth fold, absurd silence capped', () => {
  assert.equal(D.normalizeDormantCustomer({ id: 'D-1', customerId: 'C-1', paidUp: 'ｙｅｓ' }).paidUp, true);
  assert.equal(D.normalizeDormantSettings({ silenceDays: '４５' }).silenceDays, 45);
  assert.equal(D.normalizeDormantSettings({ silenceDays: 999999 }).silenceDays, 90);
});
test('8 exit fullwidth date and month fold', () => {
  assert.equal(E.validExitDate('２０２６-０１-０５'), '2026-01-05');
  assert.equal(E.validExitMonth('２０２６-０１'), '2026-01');
});
test('9 exit absurd year refused in date and month', () => {
  assert.equal(E.validExitDate('9999-01-05'), null);
  assert.equal(E.validExitMonth('9999-01'), null);
});
test('10 exit disguised reason recognised', () => {
  assert.equal(E.normalizeExitRecord({ customerId: 'C-1', reason: 'repeated\u200bfaults' }).reason, 'repeated_faults');
  assert.equal(E.normalizeExitRecord({ customerId: 'C-1', reason: 'ｐｒｉｃｅ' }).reason, 'price');
  assert.equal(E.normalizeExitRecord({ customerId: 'C-1', reason: 'moving\u0640 house' }).reason, 'moving_house');
});
test('11 exit fullwidth placeholder customerId refused', () => {
  assert.equal(E.normalizeExitRecord({ customerId: 'ｕｎｋｎｏｗｎ', reason: 'price' }), null);
});
test('12 exit canonical customer match, stored id unchanged', () => {
  assert.equal(E.normalizeExitRecordList([{ customerId: 'C-01', reason: 'price' }, { customerId: 'c 1', reason: 'other' }]).length, 1);
  assert.equal(E.findExitRecord([{ customerId: 'C-01', reason: 'price' }], 'c1').customerId, 'C-01');
  assert.equal(E.removeExitRecord([{ customerId: 'C-01', reason: 'price' }], 'C 1').length, 0);
});
test('13 exit throwing-getter record and departed row skipped', () => {
  assert.equal(E.normalizeExitRecordList([boom(), { customerId: 'C-1', reason: 'price' }]).length, 1);
  assert.equal(E.buildMonthlyExitView([], [boom(), { id: 'C-9' }], '2026-01').noReason.total, 1);
});
test('14 exit disguised mohalla alias resolves', () => {
  assert.equal(E.canonicalExitMohalla('Mohalla ba\u0640ni').label, 'BANII');
  assert.equal(E.canonicalExitMohalla('ｍｏｈａｌｌａ bani').label, 'BANII');
});
test('15 farewell fullwidth date folds', () => {
  assert.equal(F.normalizeFarewellNote({ id: 'F-1', customer: 'C-1', date: '２０２６-０１-０５', message: 'Allah hafiz' }).date, '2026-01-05');
});
test('16 farewell absurd and tiny year refused', () => {
  assert.equal(F.normalizeFarewellNote({ id: 'F-1', customer: 'C-1', date: '9999-01-05', message: 'Allah hafiz' }), null);
  assert.equal(F.validFarewellNoteDate('0001-01-05'), false);
});
test('17 farewell disguised placeholder customer and message refused', () => {
  assert.equal(F.normalizeFarewellNote({ id: 'F-1', customer: 'un\u0640known', date: '2026-01-05', message: 'Allah hafiz' }), null);
  assert.equal(F.normalizeFarewellNote({ id: 'F-1', customer: 'C-1', date: '2026-01-05', message: 'ｎ/ａ' }), null);
});
test('18 farewell canonical id and customer match, stored id unchanged', () => {
  const list = [{ id: 'F-01', customer: 'C-01', date: '2026-01-05', message: 'Allah hafiz' }];
  assert.equal(F.findFarewellNote(list, 'f 1').id, 'F-01');
  assert.equal(F.removeFarewellNote(list, 'F1').length, 0);
  assert.equal(F.normalizeFarewellNoteList([...list, { id: 'f 1', customer: 'C-2', date: '2026-02-01', message: 'x y' }]).length, 1);
  assert.equal(F.farewellNotesForCustomer(list, 'c 1').length, 1);
});
test('19 farewell explicit no disguised is honoured', () => {
  assert.equal(F.foldReturnInvited('ｎｏ'), false);
  assert.equal(F.foldReturnInvited('no\u0640'), false);
  assert.equal(F.foldReturnInvited('ｎｏｔ ｉｎｖｉｔｅｄ'), false);
});
test('20 farewell throwing-getter row skipped', () => {
  assert.equal(F.normalizeFarewellNoteList([boom(), { id: 'F-1', customer: 'C-1', date: '2026-01-05', message: 'Allah hafiz' }]).length, 1);
});
