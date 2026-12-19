import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COLLECTION_PROMISES_STORAGE_KEY,
  getCollectionPromises,
  saveCollectionPromise,
  fulfillCollectionPromise,
  rescheduleCollectionPromise,
  getAllPaymentsFromState,
  getPendingActionsSummary,
  generatePendingActionsDigest,
  markAllReceiptsSharedInQueue,
  calculateDaysDifference,
  formatDisplayDate,
} from '../nav-pending-actions.js';
import {
  validDashboardWidgetOrderDay,
  normalizeDashboardWidgetOrderPreference,
  normalizeDashboardWidgetOrderPreferenceList,
  dashboardWidgetOrderCsv,
} from '../dashboard-widget-order.js';
import {
  sanitizeDashboardLabelScript,
  resolveDashboardLabelLanguage,
  setDashboardLabelScript,
  applyDashboardLabels,
  dashboardUrduLabelMap,
} from '../dashboard-urdu-labels.js';

// Pattern-fake data only.
const KEY = COLLECTION_PROMISES_STORAGE_KEY;
const store = (init = {}) => {
  const m = new Map(Object.entries(init));
  return {
    getItem: k => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: k => m.delete(k),
  };
};

test('1 promises list drops damaged/duplicate/placeholder rows, keeps valid sorted', () => {
  const s = store({ [KEY]: JSON.stringify([null, 'x',
    { id: 'p2', customerId: 'C2', promisedDate: '2026-12-20', status: 'pending' },
    { id: 'p1', customerId: 'C1', promisedDate: '2026-12-19', status: 'pending' },
    { id: 'p1', customerId: 'C1', promisedDate: '2026-12-19', status: 'pending' },
    { id: 'N/A', customerId: 'C3', promisedDate: '2026-12-19', status: 'pending' }]) });
  const list = getCollectionPromises(s);
  assert.deepEqual(list.map(p => p.id), ['p1', 'p2']);
});

test('2 promised amount is strict money: Urdu folds, boolean/hex is not money', () => {
  const s = store();
  assert.equal(saveCollectionPromise({ id: 'a', customerId: 'C1', promisedDate: '2026-12-20', promisedAmount: '۵۰۰' }, s).promisedAmount, 500);
  assert.equal(saveCollectionPromise({ id: 'b', customerId: 'C1', promisedDate: '2026-12-20', promisedAmount: true }, s).promisedAmount, 0);
  assert.equal(saveCollectionPromise({ id: 'c', customerId: 'C1', promisedDate: '2026-12-20', promisedAmount: '0x10' }, s).promisedAmount, 0);
});

test('3 promised date folds Urdu digits, impossible day and placeholder customer refused', () => {
  const s = store();
  assert.equal(saveCollectionPromise({ id: 'a', customerId: 'C1', promisedDate: '۲۰۲۶-۱۲-۲۰' }, s).promisedDate, '2026-12-20');
  assert.equal(saveCollectionPromise({ id: 'b', customerId: 'C1', promisedDate: '2026-02-30' }, s), null);
  assert.equal(saveCollectionPromise({ id: 'c', customerId: 'N/A', promisedDate: '2026-12-20' }, s), null);
});

test('4 save folds id/customer/status, folded id updates instead of duplicating', () => {
  const s = store();
  const r = saveCollectionPromise({ id: ' p1\u202e ', customerId: ' C1 ', promisedDate: '2026-12-20', status: ' Pending ' }, s);
  assert.equal(r.id, 'p1');
  assert.equal(r.customerId, 'C1');
  assert.equal(r.status, 'pending');
  saveCollectionPromise({ id: 'p1', customerId: 'C1', promisedDate: '2026-12-21', status: 'pending' }, s);
  assert.equal(getCollectionPromises(s).length, 1);
});

test('5 terminal promises never resurrect, folded id lookup works, impossible reschedule refused', () => {
  const s = store({ [KEY]: JSON.stringify([
    { id: 'p1', customerId: 'C1', promisedDate: '2026-12-19', status: 'cancelled' },
    { id: 'p2', customerId: 'C2', promisedDate: '2026-12-19', status: 'pending' }]) });
  assert.equal(rescheduleCollectionPromise('p1', '2026-12-25', s), null);
  assert.equal(fulfillCollectionPromise('p1', 'pay1', s), null);
  assert.equal(fulfillCollectionPromise(' p2\u202e ', 'pay2', s).status, 'fulfilled');
  const s2 = store({ [KEY]: JSON.stringify([{ id: 'p9', customerId: 'C9', promisedDate: '2026-12-19', status: 'pending' }]) });
  assert.equal(rescheduleCollectionPromise('p9', '2026-02-30', s2), null);
});

test("6 archived 'false' stays live, voided 'true' and archived 'true' stay out", () => {
  const state = { customers: [
    { id: 'C1', name: 'Fake One', archived: 'false', bills: [{ month: '2026-12', dueAmount: 1000, payments: [
      { id: 'pay1', amount: 500, date: '2026-12-19' },
      { id: 'pay2', amount: 500, date: '2026-12-19', voided: 'true' }] }] },
    { id: 'C2', name: 'Fake Two', archived: 'true', bills: [{ month: '2026-12', dueAmount: 1000, payments: [
      { id: 'pay3', amount: 500, date: '2026-12-19' }] }] },
  ] };
  assert.deepEqual(getAllPaymentsFromState(state).map(p => p.id), ['pay1']);
});

test('7 payments dedupe duplicate/placeholder ids, Urdu amount folds, boolean is 0', () => {
  const state = { customers: [{ id: 'C1', name: 'Fake One', bills: [
    { month: '2026-12', dueAmount: 1000, payments: [
      { id: 'pay1', amount: '۵۰۰', date: '2026-12-19' },
      { id: 'pay1', amount: 500, date: '2026-12-19' },
      { id: 'N/A', amount: 500, date: '2026-12-19' },
      { id: 'pay2', amount: true, date: '2026-12-19' }] },
  ] }] };
  const pays = getAllPaymentsFromState(state);
  assert.equal(pays.length, 2);
  assert.equal(pays[0].amount, 500);
  assert.equal(pays[1].amount, 0);
});

test('8 summary counts folded status/date, date helpers strict', () => {
  const s = store({ [KEY]: JSON.stringify([
    { id: 'p1', customerId: 'C1', customerName: 'Fake One', promisedDate: '۲۰۲۶-۱۲-۱۸', promisedAmount: 500, status: 'Pending' }]) });
  const sum = getPendingActionsSummary({ customers: [] }, { storage: s, todayString: '2026-12-19', referenceDate: new Date('2026-12-19T00:00:00Z') });
  assert.equal(sum.counts.promisesDue, 1);
  assert.equal(sum.promisesDue[0].daysOverdue, 1);
  assert.equal(calculateDaysDifference('2026-02-30', '2026-12-19'), 0);
  assert.equal(formatDisplayDate('۲۰۲۶-۱۲-۱۹'), '19 Dec 2026');
  assert.equal(formatDisplayDate('2026-02-30'), '');
});

test('9 balance counts a duplicate bill month once, voided payment is not paid', () => {
  const bill = { month: '2026-12', dueAmount: 1000, payments: [
    { id: 'pay1', amount: 400, date: '2026-12-10' },
    { id: 'pay2', amount: 600, date: '2026-12-10', voided: true }] };
  const s = store({ [KEY]: JSON.stringify([
    { id: 'p1', customerId: 'C1', customerName: 'Fake One', promisedDate: '2026-12-19', promisedAmount: 600, status: 'pending' }]) });
  const state = { customers: [{ id: 'C1', name: 'Fake One', bills: [bill, JSON.parse(JSON.stringify(bill))] }] };
  const sum = getPendingActionsSummary(state, { storage: s, todayString: '2026-12-19', referenceDate: new Date('2026-12-19T00:00:00Z') });
  assert.equal(sum.promisesDue[0].currentBalance, 600);
});

test('10 digest survives damaged summary, flattens name newline, boolean amount reads 0', () => {
  const empty = generatePendingActionsDigest(null);
  assert.equal(typeof empty, 'string');
  assert.equal(empty.includes('NaN'), false);
  assert.equal(empty.includes('undefined'), false);
  const sum = { todayDate: '2026-12-19', counts: { total: 1, unsharedReceipts: 1, promisesDue: 0, offlineQueue: 0 },
    unsharedReceipts: [{ customerName: 'Fake\nInjected', customerNumber: 1, amount: true, method: 'cash', customerPhone: '' }],
    promisesDue: [] };
  const d = generatePendingActionsDigest(sum);
  assert.equal(d.includes('\nInjected'), false);
  assert.ok(d.includes('Rs. 0'));
});

test('11 bulk mark-shared counts unique usable receipts once', () => {
  const s = store();
  assert.equal(markAllReceiptsSharedInQueue(
    [{ paymentId: 'pay1' }, { paymentId: 'pay1' }, { paymentId: 'N/A' }, { paymentId: ' pay2 ' }], s), 2);
});

test('12 widget day refuses year 0000, folds Urdu digits', () => {
  assert.equal(validDashboardWidgetOrderDay('0000-01-01'), false);
  assert.equal(validDashboardWidgetOrderDay('۲۰۲۶-۱۲-۱۹'), true);
});

test('13 widget placeholder operator refused, bidi folds, placeholder widget out', () => {
  assert.equal(normalizeDashboardWidgetOrderPreference(
    { id: 'D1', operator: 'N/A', widgets: ['Overdue list'], dateSet: '2026-12-19' }), null);
  const p = normalizeDashboardWidgetOrderPreference(
    { id: ' D1\u202e ', operator: ' Fake Op ', widgets: ['Overdue list', 'N/A', 'Overdue\u202e list'], dateSet: '2026-12-19' });
  assert.equal(p.id, 'D1');
  assert.equal(p.widgets.length, 1);
});

test('14 widget case-variant duplicate id deduped in list', () => {
  const list = normalizeDashboardWidgetOrderPreferenceList([
    { id: 'D1', operator: 'Fake Op', widgets: ['Overdue list'], dateSet: '2026-12-19' },
    { id: 'd1', operator: 'Fake Op', widgets: ['Collections today'], dateSet: '2026-12-19' },
  ]);
  assert.equal(list.length, 1);
});

test('15 widget CSV formula cells guarded', () => {
  const csv = dashboardWidgetOrderCsv([
    { id: 'D1', operator: '=2+2', widgets: ['@SUM(A1)'], dateSet: '2026-12-19', status: 'active' }]);
  assert.ok(csv.includes("'=2+2"));
  assert.ok(csv.includes("'@SUM(A1)"));
});

test('16 label script sanitize folds bidi/zero-width marks', () => {
  assert.equal(sanitizeDashboardLabelScript('urdu\u202e'), 'urdu');
  assert.equal(sanitizeDashboardLabelScript('\u200broman'), 'roman');
});

test('17 label language resolve folds UR/urdu app language', () => {
  assert.equal(resolveDashboardLabelLanguage('roman', 'UR'), 'ur');
  assert.equal(resolveDashboardLabelLanguage(null, ' urdu '), 'ur');
});

test('18 whitespace-padded leaf label and keyed key still switch', () => {
  const leaf = { id: '', children: [], textContent: ' Billing dashboard ', getAttribute: () => null, setAttribute() {}, removeAttribute() {} };
  const keyed = { id: '', children: [], textContent: 'Billing dashboard', getAttribute: n => (n === 'data-i18n' ? ' dash_title ' : null), setAttribute() {}, removeAttribute() {} };
  const dash = { querySelectorAll: sel => (sel === '[data-i18n]' ? [keyed] : [leaf]) };
  const changed = applyDashboardLabels({ getElementById: () => dash }, 'urdu', 'en');
  assert.ok(changed >= 1);
  assert.equal(leaf.textContent, dashboardUrduLabelMap().get('Billing dashboard'));
});

test('19 refused label store returns null, never claims a kept choice', () => {
  const bad = { getItem: () => null, setItem: () => { throw new Error('full'); }, removeItem: () => { throw new Error('full'); } };
  assert.equal(setDashboardLabelScript(bad, 'urdu'), null);
});

test('20 damaged page/element never throws in label apply', () => {
  assert.equal(applyDashboardLabels({ getElementById: () => { throw new Error('x'); } }, 'urdu', 'en'), 0);
  const el = { id: '', children: [], textContent: 'Billing dashboard', getAttribute: () => { throw new Error('x'); }, setAttribute() {}, removeAttribute() {} };
  const dash = { querySelectorAll: sel => (sel === '[data-i18n]' ? [el] : []) };
  assert.equal(applyDashboardLabels({ getElementById: () => dash }, 'urdu', 'en'), 0);
});
