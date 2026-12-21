// Dues promise/disputed/history re-audit 2 JS batch — 20 counted fixes.
// Pattern-fake data only; no real customer data.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../collection-promise.js';
import * as D from '../disputed-balance.js';
import * as H from '../history-running-balance.js';

const pr = (o = {}) => ({ id: 'CP-101', customer: 'Fake One', amountPromised: 1500, promisedDate: '2026-11-06', collector: 'Fake Collector', ...o });
const cs = (o = {}) => ({ id: 'DS-1', customerId: 'C-101', customerName: 'Fake One', billId: 'B-1', billMonth: '2026-11', status: 'open', disputedAmount: 400, ...o });
const split = (o = {}, cases = [cs()]) => D.splitBillBalance({ total: 1500, customerId: 'C-101', billId: 'B-1', billMonth: '2026-11', cases, ...o });
const en = (o = {}) => ({ type: 'charge', amountCents: 150000, runningBalanceCents: 150000, date: '2026-11-01', ref: 'B-1', ...o });

test('1 promise gone in either field, haan flag, trashed excluded', () => {
  assert.equal(P.normalizeCollectionPromise(pr({ status: 'paid', state: 'deleted' })), null);
  assert.equal(P.normalizeCollectionPromise(pr({ status: 'open', state: 'حذف' })), null);
  assert.equal(P.normalizeCollectionPromise(pr({ deleted: 'haan' })), null);
  assert.equal(P.normalizeCollectionPromise(pr({ trashed: true })), null);
  assert.equal(P.normalizeCollectionPromise(pr({ status: 'trashed' })), null);
  assert.notEqual(P.normalizeCollectionPromise(pr({ status: 'paid', state: 'open' })), null);
});
test('2 promise punctuated/Urdu placeholder refused or cleaned', () => {
  assert.equal(P.normalizeCollectionPromise(pr({ id: '(unknown)' })), null);
  assert.equal(P.normalizeCollectionPromise(pr({ customer: '[n/a]' })), null);
  assert.equal(P.normalizeCollectionPromise(pr({ customer: 'نامعلوم۔' })), null);
  assert.equal(P.normalizeCollectionPromise(pr({ collector: 'معلوم نہیں' })).collector, '');
  assert.equal(P.normalizeCollectionPromise(pr({ collector: 'unknown!' })).collector, '');
});
test('3 promise dot/slash/datetime dates canonical, bad time refused', () => {
  assert.equal(P.normalizeCollectionPromise(pr({ promisedDate: '2026.11.06' })).promisedDate, '2026-11-06');
  assert.equal(P.normalizeCollectionPromise(pr({ promisedDate: '2026/11/06' })).promisedDate, '2026-11-06');
  assert.equal(P.normalizeCollectionPromise(pr({ promisedDate: '2026-11-06 10:30' })).promisedDate, '2026-11-06');
  assert.equal(P.normalizeCollectionPromise(pr({ promisedDate: '2026-11-06t25:00' })), null);
  assert.equal(P.collectionPromiseStatus(pr(), '2026.11.07'), 'unkept');
  assert.equal(P.recordCollectionPromisePayment([pr()], 'CP-101', '2026/11/05', 1500)[0].paidDate, '2026-11-05');
});
test('4 promise currency/plus amounts read, grouped still strict', () => {
  assert.equal(P.normalizeCollectionPromise(pr({ amountPromised: 'Rs. 1,500' })).amountPromised, 1500);
  assert.equal(P.normalizeCollectionPromise(pr({ amountPromised: '1500 PKR' })).amountPromised, 1500);
  assert.equal(P.normalizeCollectionPromise(pr({ amountPromised: '+1500' })).amountPromised, 1500);
  assert.equal(P.normalizeCollectionPromise(pr({ paidDate: '2026-11-05', amountPaid: 'روپے 1,500' })).amountPaid, 1500);
  assert.equal(P.normalizeCollectionPromise(pr({ amountPromised: 'Rs. 1.005' })), null);
});
test('5 promise placeholder does not hide fallback identity fields', () => {
  const r = P.normalizeCollectionPromise(pr({ id: 'n/a', promiseId: 'CP-202', customer: 'unknown', customerId: 'C-202', collector: '-', collectorName: 'Fake Two' }));
  assert.equal(r.id, 'CP-202');
  assert.equal(r.customer, 'C-202');
  assert.equal(r.collector, 'Fake Two');
});
test('6 promise trailing-dot/tatweel id canonical duplicate/find/remove', () => {
  assert.equal(P.normalizeCollectionPromiseList([pr(), pr({ id: 'CP-101.', amountPromised: 1 })]).length, 1);
  assert.equal(P.findCollectionPromise([pr()], 'cp-101.').id, 'CP-101');
  assert.equal(P.removeCollectionPromise([pr()], 'CP-101.').length, 0);
  assert.equal(P.collectionPromisesForCustomer([pr({ customer: 'Fake One.' })], 'fake one').length, 1);
});
test('7 promise CSV pipe/percent formula defused', () => {
  const csv = P.collectionPromiseCsv([pr({ customer: '|Fake', collector: '%Fake' })], '2026-11-05');
  assert.ok(csv.includes("'|Fake"));
  assert.ok(csv.includes("'%Fake"));
});
test('8 disputed gone/open/resolved read from both fields, haan, trashed', () => {
  assert.equal(split({}, [cs({ status: 'open', state: 'deleted' })]).caseCount, 0);
  assert.equal(split({}, [cs({ deleted: 'haan' })]).caseCount, 0);
  assert.equal(split({}, [cs({ trashed: true })]).caseCount, 0);
  assert.equal(split({}, [cs({ status: '', state: 'open' })]).caseCount, 1);
  assert.equal(split({}, [cs({ status: 'open', state: 'resolved' })]).caseCount, 0);
});
test('9 disputed punctuated/Urdu placeholder handled', () => {
  assert.equal(split({ customerId: '(unknown)' }, [cs({ customerId: '(unknown)' })]).caseCount, 0);
  assert.equal(D.openCasesForBill([cs({ billId: '[n/a]' })], { customerId: 'C-101', billId: 'B-1', billMonth: '2026-11' }).length, 1);
  assert.equal(D.splitBillList([{ customerId: 'C-101', customerName: 'نامعلوم', billId: 'B-1', billMonth: '2026-11', total: 1500 }], [cs()]).rows[0].customerName, 'C-101');
});
test('10 disputed dot/slash/full-date month and dot due date canonical', () => {
  assert.equal(split({ billMonth: '2026.11' }, [cs({ billId: '', billMonth: '2026/11' })]).caseCount, 1);
  assert.equal(split({ billMonth: '2026-11-01' }, [cs({ billId: '', billMonth: '2026-11' })]).caseCount, 1);
  assert.equal(split({ billMonth: '2026.13' }, [cs({ billId: '', billMonth: '2026-13' })]).caseCount, 0);
  const draft = D.buildDisputedReminderDraft({ customerName: 'Fake One', dueDate: '2026.11.06', split: split() });
  assert.ok(draft.text.includes('6 Nov'));
});
test('11 disputed currency/plus amounts read', () => {
  const s = D.splitBillBalance({ total: 'Rs. 1,500', customerId: 'C-101', billId: 'B-1', billMonth: '2026-11', cases: [cs({ disputedAmount: '+400 PKR' })] });
  assert.equal(s.totalCents, 150000);
  assert.equal(s.disputedCents, 40000);
  assert.ok(D.formatDisputedAmount('روپے 400').includes('400'));
  assert.equal(D.splitBillBalance({ total: 'Rs. 1.005', customerId: 'C-101', billId: 'B-1', cases: [cs()] }), null);
});
test('12 disputed placeholder does not hide fallback fields', () => {
  const s = split({ customerId: 'n/a', customer: 'C-101', billId: '-', bill: 'B-1' },
    [cs({ customerId: 'unknown', customer: 'C-101', billId: 'n/a', bill: 'B-1', disputedAmount: 'n/a', amount: 400 })]);
  assert.equal(s.caseCount, 1);
  assert.equal(s.disputedCents, 40000);
  const rows = D.splitBillList([{ customerId: 'C-101', customerName: 'unknown', name: 'Fake One', billId: 'B-1', billMonth: '2026-11', total: 'n/a', balanceDue: 1500 }], [cs()]).rows;
  assert.equal(rows.length, 1);
  assert.equal(rows[0].customerName, 'Fake One');
});
test('13 disputed trailing-dot canonical ids and duplicate ladder bill counted once', () => {
  assert.equal(split({}, [cs(), cs({ id: 'DS-1.', disputedAmount: 1 })]).disputedCents, 40000);
  assert.equal(split({ customerId: 'C-101.', billId: 'B-1.' }).caseCount, 1);
  const bill = { customerId: 'C-101', billId: 'B-1', billMonth: '2026-11', balanceDue: 1500 };
  const adj = D.adjustLadderBills([bill, { ...bill }], [cs()]);
  assert.equal(adj.adjustedCount, 1);
  assert.equal(adj.totalDisputedCents, 40000);
  assert.equal(adj.bills[1].balanceDue, 1100);
});
test('14 disputed CSV pipe/percent defused, fractional summary not forged', () => {
  const csv = D.disputedBalanceCsv({ rows: [{ customerId: 'C-1', customerName: '|Fake', billId: '%B-1', billMonth: '2026-11', total: 1, disputed: 1, undisputed: 0, caseCount: 1 }] });
  assert.ok(csv.includes("'|Fake"));
  assert.ok(csv.includes("'%B-1"));
  assert.ok(D.disputedBalanceSummaryText({ summary: { billCount: 1, total: 1.005, disputed: 1, undisputed: 0 } }).includes('total Rs. 0'));
  const draft = D.buildDisputedReminderDraft({ customerName: 'Fake One', step: 'FINAL', dueDate: '2026-11-06', daysOverdue: '5', split: split() }, 'URDU');
  assert.equal(draft.variant, 'urdu');
  assert.equal(draft.step, 'final notice');
  assert.ok(draft.text.includes('5 din'));
});
test('15 history gone in either field, haan, trashed move nothing', () => {
  assert.equal(H.historyRunningBalanceExpectedDelta(en({ status: 'charge', state: 'voided' })), 0);
  assert.equal(H.historyRunningBalanceExpectedDelta(en({ voided: 'haan' })), 0);
  assert.equal(H.historyRunningBalanceExpectedDelta(en({ trashed: true })), 0);
  assert.equal(H.historyRunningBalanceRows([en({ status: 'trashed' })])[0].voided, true);
});
test('16 history punctuated/Urdu placeholder label/ref cleaned', () => {
  const row = H.historyRunningBalanceRows([en({ ref: '(n/a)' })])[0];
  assert.equal(row.ref, '');
  assert.ok(H.historyRunningBalanceLineText({ date: '2026-11-01', label: 'نامعلوم', amountCents: 100, previousBalanceCents: 0, balanceAfterCents: 100 }).includes('Payment'));
  assert.equal(H.historyRunningBalanceRows([en({ ref: 'unknown!' })])[0].ref, '');
});
test('17 history dot/slash/datetime dates canonical, bad time dropped', () => {
  assert.equal(H.historyRunningBalanceRows([en({ date: '2026.11.01' })])[0].date, '2026-11-01');
  assert.equal(H.historyRunningBalanceRows([en({ date: '2026/11/01' })])[0].date, '2026-11-01');
  assert.equal(H.historyRunningBalanceRows([en({ date: '2026-11-01 10:30' })])[0].date, '2026-11-01');
  assert.equal(H.historyRunningBalanceRows([en({ date: '2026-11-01t25:00' })])[0].date, '');
});
test('18 history plus/unicode-minus cents read safely', () => {
  assert.equal(H.historyRunningBalanceExpectedDelta(en({ amountCents: '+150000' })), 150000);
  assert.equal(H.historyRunningBalanceExpectedDelta(en({ amountCents: '−500', runningBalanceCents: 0 })), 0);
  assert.equal(H.historyRunningBalanceFinal([en({ runningBalanceCents: '+150000' })]), 150000);
  assert.equal(H.formatRunningBalanceAmount('−150000'), '-PKR 1,500');
});
test('19 history placeholder does not hide fallback fields', () => {
  const row = H.historyRunningBalanceRows([en({ type: 'unknown', kind: 'payment', amountCents: 'n/a', cents: 150000, runningBalanceCents: 'n/a', balanceAfterCents: 0, date: 'n/a', entryDate: '2026-11-01', ref: '-', reference: 'B-1' })])[0];
  assert.equal(row.label, 'Payment');
  assert.equal(row.deltaCents, -150000);
  assert.equal(row.balanceAfterCents, 0);
  assert.equal(row.date, '2026-11-01');
  assert.equal(row.ref, 'B-1');
});
test('20 history punctuated type/source and same-length full-history footer', () => {
  assert.equal(H.historyRunningBalanceExpectedDelta(en({ type: 'paid!' })), -150000);
  assert.equal(H.historyRunningBalanceExpectedDelta(en({ type: 'credit', source: 'approved adjustment.' })), -150000);
  const shown = [en()];
  const all = [en({ runningBalanceCents: 200000 })];
  assert.ok(H.historyRunningBalanceColumnHtml(shown, all).includes('Final balance (full history)'));
  assert.ok(H.historyRunningBalanceColumnHtml(shown, shown).includes('>Final balance<'));
});
