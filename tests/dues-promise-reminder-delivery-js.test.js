// Dues promise-tracker / reminder-log / promise-delivery-check batch:
// 20 counted fixes, each pinned below with pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizePromise, normalizePromiseList } from '../promise-tracker.js';
import { normalizeReminder, normalizeReminderList } from '../reminder-log.js';
import { normalizePromiseDeliveryCheckList } from '../promise-delivery-check.js';

const base = { id: 'P-1', customerId: 'C-1', promise: 'Visit dummy mohalla', dueDate: '2026-12-25' };
const rem = { id: 'PR-1', customerId: 'C-1', billId: 'B-1', date: '2026-12-20', channel: 'whatsapp', draftRef: 'D-1' };
const chk = { id: 'K-1', promiseRef: 'P-1', customer: 'C-1', promiseDate: '2026-12-18', promised: 'Visit', delivered: 'Visited', deliveredDate: '2026-12-19', outcome: 'met', note: 'Dummy note' };
const evil = {}; Object.defineProperty(evil, 'id', { get() { throw new Error('boom'); } });

test('T1 year-0000 promise date refused', () => assert.equal(normalizePromise({ ...base, dueDate: '0000-12-25' }), null));
test('T2 fullwidth-digit promise date folds', () => assert.equal(normalizePromise({ ...base, dueDate: '２０２６-１２-２５' }).dueDate, '2026-12-25'));
test('T3 placeholder promise id refused', () => assert.equal(normalizePromise({ ...base, id: 'undefined' }), null));
test('T4 zero-width/bidi-only promise refused', () => assert.equal(normalizePromise({ ...base, promise: '\u200b\u202e' }), null));
test('T5 Urdu done status kept with completion date', () => {
  const r = normalizePromise({ ...base, status: 'مکمل', completionDate: '2026-12-24' });
  assert.equal(r.status, 'done'); assert.equal(r.completionDate, '2026-12-24');
});
test('T6 getter-throwing promise skipped, sibling kept', () => assert.equal(normalizePromiseList([evil, base]).length, 1));
test('T7 fullwidth id cannot duplicate ASCII id', () => assert.equal(normalizePromiseList([base, { ...base, id: 'Ｐ-１' }]).length, 1));

test('R1 numeric reminder ids preserved as text', () => {
  const r = normalizeReminder({ ...rem, id: 7, customerId: 8, billId: 9 });
  assert.deepEqual([r.id, r.customerId, r.billId], ['7', '8', '9']);
});
test('R2 Urdu-digit reminder date folds', () => assert.equal(normalizeReminder({ ...rem, date: '۲۰۲۶-۱۲-۲۰' }).date, '2026-12-20'));
test('R3 year-0000 reminder date refused', () => assert.equal(normalizeReminder({ ...rem, date: '0000-12-20' }), null));
test('R4 "Whats App" channel maps to whatsapp', () => assert.equal(normalizeReminder({ ...rem, channel: 'Whats App' }).channel, 'whatsapp'));
test('R5 Urdu phone-call channel maps to phone', () => assert.equal(normalizeReminder({ ...rem, channel: 'فون کال' }).channel, 'phone'));
test('R6 placeholder bill reference refused', () => assert.equal(normalizeReminder({ ...rem, billId: 'null' }), null));
test('R7 getter-throwing reminder skipped, sibling kept', () => assert.equal(normalizeReminderList([evil, rem]).length, 1));

test('D1 numeric check id/reference preserved', () => {
  const r = normalizePromiseDeliveryCheckList([{ ...chk, id: 7, promiseRef: 8 }]);
  assert.deepEqual([r[0].id, r[0].promiseRef], ['7', '8']);
});
test('D2 Urdu/fullwidth check dates fold', () => {
  const r = normalizePromiseDeliveryCheckList([{ ...chk, promiseDate: '۲۰۲۶-۱۲-۱۸', deliveredDate: '２０２６-１２-１９' }]);
  assert.deepEqual([r[0].promiseDate, r[0].deliveredDate], ['2026-12-18', '2026-12-19']);
});
test('D3 year-0000 promise date refused', () => assert.equal(normalizePromiseDeliveryCheckList([{ ...chk, promiseDate: '0000-12-18' }]).length, 0));
test('D4 "partially met" outcome maps to partly met', () => assert.equal(normalizePromiseDeliveryCheckList([{ ...chk, outcome: 'partially met' }])[0].outcome, 'partly met'));
test('D5 follow-ups sorted by date', () => {
  const r = normalizePromiseDeliveryCheckList([{ ...chk, followups: [{ date: '2026-12-22', note: 'b' }, { date: '2026-12-20', note: 'a' }] }]);
  assert.deepEqual(r[0].followups.map((f) => f.date), ['2026-12-20', '2026-12-22']);
});
test('D6 zero-width-only note refused', () => assert.equal(normalizePromiseDeliveryCheckList([{ ...chk, note: '\u200b' }]).length, 0));
