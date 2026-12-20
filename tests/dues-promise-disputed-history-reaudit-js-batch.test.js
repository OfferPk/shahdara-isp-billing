// Dues promise/disputed/history re-audit JS batch — 20 counted fixes.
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
const getter = (obj, key) => Object.defineProperty({ ...obj }, key, { get() { throw new Error('boom'); } });

test('1 promise placeholder/object/forge text refused or cleaned', () => {
  assert.equal(P.normalizeCollectionPromise(pr({ id: 'n/a' })), null);
  assert.equal(P.normalizeCollectionPromise(pr({ customer: 'unknown' })), null);
  assert.equal(P.normalizeCollectionPromise(pr({ customer: {} })), null);
  assert.equal(P.normalizeCollectionPromise(pr({ collector: 'n/a' })).collector, '');
  assert.equal(P.normalizeCollectionPromise(pr({ customer: 'Fake\nOne\u202e' })).customer, 'Fake One');
});
test('2 promise canonical id duplicate/find/remove and customer match', () => {
  assert.equal(P.normalizeCollectionPromiseList([pr(), pr({ id: 'cp-۱۰۱', amountPromised: 1 })]).length, 1);
  assert.equal(P.findCollectionPromise([pr()], 'cp-۱۰۱').id, 'CP-101');
  assert.equal(P.removeCollectionPromise([pr()], 'cp-۱۰۱').length, 0);
  assert.equal(P.collectionPromisesForCustomer([pr({ customer: 'Fake ۲' })], 'fake 2').length, 1);
});
test('3 promise gone variants excluded, paid status kept', () => {
  assert.equal(P.normalizeCollectionPromise(pr({ deleted: true })), null);
  assert.equal(P.normalizeCollectionPromise(pr({ status: 'voided.' })), null);
  assert.equal(P.normalizeCollectionPromise(pr({ archived: 'yes' })), null);
  assert.notEqual(P.normalizeCollectionPromise(pr({ status: 'paid' })), null);
});
test('4 promise getter-safe normalize/list/text/summary', () => {
  assert.equal(P.normalizeCollectionPromise(getter(pr(), 'id')), null);
  assert.equal(P.normalizeCollectionPromiseList([getter(pr(), 'amountPromised'), pr({ id: 'CP-2' })]).length, 1);
  assert.equal(P.collectionPromiseText(getter(pr(), 'customer'), '2026-11-05'), '');
  assert.equal(typeof P.collectionPromiseSummaryText([getter(pr(), 'id')], '2026-11-05'), 'string');
});
test('5 promise amount strict, lakh/Arabic reads, sub-cent refused', () => {
  assert.equal(P.normalizeCollectionPromise(pr({ amountPromised: true })), null);
  assert.equal(P.normalizeCollectionPromise(pr({ amountPromised: '0x10' })), null);
  assert.equal(P.normalizeCollectionPromise(pr({ amountPromised: '1e3' })), null);
  assert.equal(P.normalizeCollectionPromise(pr({ amountPromised: [1500] })), null);
  assert.equal(P.normalizeCollectionPromise(pr({ amountPromised: '1,50,000' })).amountPromised, 150000);
  assert.equal(P.normalizeCollectionPromise(pr({ amountPromised: '۱٬۵۰۰٫۵۰' })).amountPromised, 1500.5);
  assert.equal(P.normalizeCollectionPromise(pr({ amountPromised: 1.005 })), null);
  assert.equal(P.normalizeCollectionPromise(pr({ paidDate: '2026-11-05', amountPaid: true })).amountPaid, null);
  assert.equal(P.normalizeCollectionPromise(pr({ paidDate: '2026-11-05', amountPaid: 2999.995 })).amountPaid, 2999.995);
});
test('6 promise Urdu/fullwidth dates fold, year 0000 refused, today/payment fold', () => {
  assert.equal(P.normalizeCollectionPromise(pr({ promisedDate: '۲۰۲۶-۱۱-۰۶' })).promisedDate, '2026-11-06');
  assert.equal(P.normalizeCollectionPromise(pr({ paidDate: '２０２６-１１-０５', amountPaid: 1500 })).paidDate, '2026-11-05');
  assert.equal(P.normalizeCollectionPromise(pr({ promisedDate: '0000-01-01' })), null);
  assert.equal(P.collectionPromiseStatus(pr(), '۲۰۲۶-۱۱-۰۷'), 'unkept');
  assert.equal(P.recordCollectionPromisePayment([pr()], 'cp-۱۰۱', '۲۰۲۶-۱۱-۰۵', '1,500')[0].amountPaid, 1500);
});
test('7 promise CSV formula/CR guard and natural id sort', () => {
  const csv = P.collectionPromiseCsv([pr({ customer: '=Fake', collector: 'A\rB' })], '2026-11-05');
  assert.ok(csv.includes("'=Fake"));
  assert.equal(csv.includes('\r'), false);
  assert.equal(P.collectionPromisesSorted([pr({ id: 'CP-10' }), pr({ id: 'CP-2' })])[0].id, 'CP-2');
});
test('8 disputed placeholder customer/bill/name handled', () => {
  assert.equal(split({ customerId: 'n/a' }, [cs({ customerId: 'n/a' })]).caseCount, 0);
  assert.equal(D.openCasesForBill([cs({ billId: '-' })], { customerId: 'C-101', billId: 'B-1', billMonth: '2026-11' }).length, 1);
  assert.equal(D.splitBillList([{ customerId: 'C-101', customerName: 'unknown', billId: 'B-1', billMonth: '2026-11', total: 1500 }], [cs()]).rows[0].customerName, 'C-101');
});
test('9 disputed canonical case duplicate and customer/bill match', () => {
  assert.equal(split({}, [cs(), cs({ id: 'ds-۱', disputedAmount: 1 })]).disputedCents, 40000);
  assert.equal(split({ customerId: 'c-۱۰۱', billId: 'b-۱' }).caseCount, 1);
});
test('10 disputed gone excluded, status punctuation/synonyms fold', () => {
  assert.equal(split({}, [cs({ deleted: true })]).caseCount, 0);
  assert.equal(split({}, [cs({ archived: 'yes' })]).caseCount, 0);
  assert.equal(split({}, [cs({ status: 'open.' })]).caseCount, 1);
  assert.equal(split({}, [cs({ status: 'under review' })]).caseCount, 1);
  assert.equal(split({}, [cs({ status: 'escalated to owner.' })]).caseCount, 1);
  assert.equal(split({}, [cs({ status: 'resolved.' })]).caseCount, 0);
});
test('11 disputed getter-safe split/options/case/summary/html/csv', () => {
  assert.equal(D.splitBillBalance(getter({ total: 1500, cases: [cs()], customerId: 'C-101', billId: 'B-1' }, 'total')), null);
  assert.equal(D.openCasesForBill([cs()], getter({ customerId: 'C-101', billId: 'B-1' }, 'customerId')).length, 0);
  assert.equal(split({}, [getter(cs(), 'disputedAmount')]).unusableCaseCount, 1);
  assert.equal(typeof D.disputedBalanceSummaryText(getter({ summary: { billCount: 1 } }, 'summary')), 'string');
  assert.equal(typeof D.disputedBalanceHtml(getter({ rows: [] }, 'rows')), 'string');
  assert.equal(typeof D.disputedBalanceCsv(getter({ rows: [] }, 'rows')), 'string');
});
test('12 disputed lakh/Arabic amount, sub-cent refused, Urdu cents', () => {
  const s = D.splitBillBalance({ total: '1,50,000', customerId: 'C-101', billId: 'B-1', billMonth: '2026-11', cases: [cs({ disputedAmount: '۱٬۵۰۰٫۵۰' })] });
  assert.equal(s.disputedCents, 150050);
  assert.equal(D.splitBillBalance({ total: '1.005', customerId: 'C-101', billId: 'B-1', cases: [cs()] }), null);
  assert.equal(split({}, [cs({ disputedAmount: undefined, disputedAmountCents: '۱۰۰۰۰' })]).disputedCents, 10000);
  assert.ok(D.formatDisputedAmount('1,50,000').includes('150000'));
});
test('13 disputed month/date fold, year 0000 refused, century leap', () => {
  assert.equal(split({ billMonth: '۲۰۲۶-۱۱' }, [cs({ billId: '', billMonth: '۲۰۲۶-۱۱' })]).caseCount, 1);
  assert.equal(split({ billMonth: '0000-11' }, [cs({ billId: '', billMonth: '0000-11' })]).caseCount, 0);
  const draft = (dueDate) => D.buildDisputedReminderDraft({ customerName: 'Fake One', dueDate, split: split() })?.text || '';
  assert.ok(draft('۲۰۲۶-۱۱-۰۶').includes('6 Nov'));
  assert.ok(draft('2100-02-29').includes('—'));
  assert.ok(draft('2024-02-29').includes('29 Feb'));
});
test('14 disputed forged summary/html/csv and natural name sort', () => {
  assert.ok(D.disputedBalanceSummaryText({ summary: { billCount: '2', total: 1, disputed: 1, undisputed: 1 } }).startsWith('No bill'));
  assert.equal(typeof D.disputedBalanceHtml({ rows: 'x' }), 'string');
  assert.ok(D.disputedBalanceCsv({ rows: [{ customerId: 'C-1', customerName: ' =Fake', billId: 'B-1', billMonth: '2026-11', total: 1, disputed: 1, undisputed: 0, caseCount: 1 }] }).includes("'=Fake"));
  const rows = D.splitBillList([
    { customerId: 'C-10', customerName: 'Fake 10', billId: 'B-1', billMonth: '2026-11', total: 1500 },
    { customerId: 'C-2', customerName: 'Fake 2', billId: 'B-1', billMonth: '2026-11', total: 1500 },
  ], [cs({ customerId: 'C-10' }), cs({ id: 'DS-2', customerId: 'C-2' })]).rows;
  assert.equal(rows[0].customerName, 'Fake 2');
});
test('15 history voided/gone variants move nothing', () => {
  assert.equal(H.historyRunningBalanceExpectedDelta(en({ voided: 'on' })), 0);
  assert.equal(H.historyRunningBalanceExpectedDelta(en({ status: 'voided' })), 0);
  assert.equal(H.historyRunningBalanceExpectedDelta(en({ deleted: true })), 0);
  assert.equal(H.historyRunningBalanceExpectedDelta(en({ cancelled: 'yes' })), 0);
  assert.equal(H.historyRunningBalanceRows([en({ status: 'voided' })])[0].voided, true);
});
test('16 history type/source synonyms and labels', () => {
  assert.equal(H.historyRunningBalanceExpectedDelta(en({ type: 'charges' })), 150000);
  assert.equal(H.historyRunningBalanceExpectedDelta(en({ type: 'paid' })), -150000);
  assert.equal(H.historyRunningBalanceExpectedDelta(en({ type: 'advance payment' })), -150000);
  assert.equal(H.historyRunningBalanceExpectedDelta(en({ type: 'credit', source: 'approved adjustment' })), -150000);
  assert.equal(H.historyRunningBalanceExpectedDelta(en({ type: 'reversal' })), 150000);
  assert.equal(H.historyRunningBalanceRows([en({ type: 'paid' })])[0].label, 'Payment');
});
test('17 history cents fullwidth/grouped/Arabic fold', () => {
  assert.equal(H.historyRunningBalanceExpectedDelta(en({ amountCents: '１５００００' })), 150000);
  assert.equal(H.historyRunningBalanceExpectedDelta(en({ amountCents: '1,50,000' })), 150000);
  assert.equal(H.historyRunningBalanceExpectedDelta(en({ amountCents: '۱۵۰٬۰۰۰' })), 150000);
  assert.equal(H.historyRunningBalanceFinal([en({ runningBalanceCents: '1,50,000' })]), 150000);
});
test('18 history getter-safe delta/rows/chain/final/line', () => {
  assert.equal(H.historyRunningBalanceExpectedDelta(getter(en(), 'amountCents')), 0);
  assert.equal(H.historyRunningBalanceRows([getter(en(), 'amountCents')]).length, 1);
  assert.equal(typeof H.historyRunningBalanceChainCheck([getter(en(), 'runningBalanceCents')]).ok, 'boolean');
  assert.equal(H.historyRunningBalanceFinal([getter(en(), 'runningBalanceCents')]), 0);
  assert.equal(typeof H.historyRunningBalanceLineText(getter(en(), 'date')), 'string');
});
test('19 history date fold/invalid and placeholder label/ref', () => {
  const row = H.historyRunningBalanceRows([en({ date: '۲۰۲۶-۱۱-۰۱', ref: 'n/a' })])[0];
  assert.equal(row.date, '2026-11-01');
  assert.equal(row.ref, '');
  assert.equal(H.historyRunningBalanceRows([en({ date: '2026-02-30' })])[0].date, '');
  assert.ok(H.historyRunningBalanceLineText({ date: '2026-11-01', label: 'unknown', amountCents: 100, previousBalanceCents: 0, balanceAfterCents: 100 }).includes('Payment'));
});
test('20 history negative amount and forged summary/column safe', () => {
  const row = H.historyRunningBalanceRows([en({ amountCents: -500, runningBalanceCents: 0 })])[0];
  assert.equal(row.amountCents, 0);
  assert.equal(H.historyRunningBalanceLineText(row).includes('-PKR'), false);
  assert.equal(typeof H.historyRunningBalanceSummaryText([getter(en(), 'runningBalanceCents')]), 'string');
  assert.equal(typeof H.historyRunningBalanceColumnHtml([en()], getter({ length: 1 }, 'length')), 'string');
});
