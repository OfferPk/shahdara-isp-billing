// Dues installment-plan/wada-record/wada-stats re-audit — pattern-FAKE fixtures only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeInstallmentPlan, sanitizeInstallmentPlans, sanitizeKistLine, dueKistLines, settlePlanEarly, advancePlansForCoveredKist } from '../installment-plan.js';
import { normalizeWadaRecord, normalizeWadaRecordList, findWadaRecord, removeWadaRecord, markWadaRecordKept, wadaRecordCsv, isStrictWadaDate, formatWadaDate, wadaRecordsForCustomer } from '../wada-record.js';
import { wadaPromiseBucket, summarizeWadaPromises } from '../wada-stats.js';

const plan = (over = {}) => ({ id: 'K1', itemTitle: 'Router', totalAmount: 6000, downPayment: 0, monthlyKist: 2000, totalMonths: 3, monthsBilled: 0, monthsPaid: 0, startDate: '2026-12-01', ...over });
const wada = (over = {}) => ({ id: 'WD-1', customer: 'CUST-1', promisedDate: '2026-12-01', amountPromised: 1000, note: 'x', status: 'pending', closedDate: '', ...over });
const getter = (obj, key) => { Object.defineProperty(obj, key, { enumerable: true, get() { throw new Error('boom'); } }); return obj; };

test('1 kist fullwidth money/months/date canonical', () => {
  const p = sanitizeInstallmentPlan(plan({ totalAmount: '６０００', monthlyKist: '２０００', totalMonths: '３', startDate: '２０２６-１２-０１' }));
  assert.equal(p.totalAmount, 6000); assert.equal(p.totalMonths, 3); assert.equal(p.startDate, '2026-12-01');
});
test('2 kist grouped/lakh/arabic-separator money, bad grouping refused', () => {
  const p = sanitizeInstallmentPlan(plan({ totalAmount: '1,00,000', monthlyKist: '٢٬٠٠٠' }));
  assert.equal(p.totalAmount, 100000); assert.equal(p.monthlyKist, 2000);
  assert.equal(sanitizeInstallmentPlan(plan({ totalAmount: '6,00' })), null);
});
test('3 kist placeholder id/title refused', () => {
  assert.equal(sanitizeInstallmentPlan(plan({ id: 'null' })), null);
  assert.equal(sanitizeInstallmentPlan(plan({ itemTitle: 'ｎ／ａ' })), null);
  assert.equal(sanitizeKistLine({ planId: '-', installmentNumber: 1, totalMonths: 3, amount: 100 }), null);
});
test('4 kist canonical id duplicate once, bill/settle/covered match', () => {
  assert.equal(sanitizeInstallmentPlans([plan(), plan({ id: 'ｋ1' }), plan({ id: 'K\u00ad1' })]).length, 1);
  const due = dueKistLines({ installmentPlans: [plan()], bills: [{ month: '2026-12', kistLines: [{ planId: 'k1', installmentNumber: 1, totalMonths: 3, amount: 2000, itemTitle: 'Router' }] }] }, '2026-12');
  assert.equal(due.length, 0);
  assert.equal(settlePlanEarly([plan()], 'ｋ1', { date: '2026-12-05', method: 'payment', paymentId: 'PAY-1' })[0].status, 'completed');
  assert.equal(advancePlansForCoveredKist([plan({ monthsBilled: 1 })], ['K\u00ad1'])[0].monthsPaid, 1);
});
test('5 kist getter safety sanitize/line/due', () => {
  assert.equal(sanitizeInstallmentPlan(getter(plan(), 'totalAmount')), null);
  assert.equal(sanitizeKistLine(getter({ planId: 'K1', installmentNumber: 1, totalMonths: 3 }, 'amount')), null);
  assert.equal(dueKistLines(getter({ installmentPlans: [plan()] }, 'bills'), '2026-12').length, 1);
});
test('6 kist absurd money refused', () => {
  assert.equal(sanitizeInstallmentPlan(plan({ totalAmount: 999999999 })), null);
  assert.equal(sanitizeKistLine({ planId: 'K1', installmentNumber: 1, totalMonths: 3, amount: 999999999 }), null);
});
test('7 kist year-0000 start/payoff date refused', () => {
  const p = sanitizeInstallmentPlan(plan({ startDate: '0000-01-01', payoffAmount: 100, payoffDate: '0000-01-02' }));
  assert.equal(p.startDate, null); assert.equal(p.payoffDate, null);
});
test('8 wada fullwidth date/amount canonical', () => {
  const r = normalizeWadaRecord(wada({ promisedDate: '２０２６-１２-０１', amountPromised: '１，０００' }));
  assert.equal(r.promisedDate, '2026-12-01'); assert.equal(r.amountPromised, 1000);
});
test('9 wada lakh grouping amount, bad grouping refused', () => {
  assert.equal(normalizeWadaRecord(wada({ amountPromised: '1,00,000' })).amountPromised, 100000);
  assert.equal(normalizeWadaRecord(wada({ amountPromised: '1,00' })), null);
});
test('10 wada fulfilled/done alias reconciles, record not lost', () => {
  assert.equal(normalizeWadaRecord(wada({ status: 'fulfilled', closedDate: '2026-12-01' })).status, 'kept');
  assert.equal(normalizeWadaRecord(wada({ status: 'Done', closedDate: '2026-12-05' })).status, 'keptLate');
});
test('11 wada canonical id duplicate once + find/remove/close match', () => {
  const list = [wada(), wada({ id: 'ｗｄ-1' }), wada({ id: 'WD\u00ad-1' })];
  assert.equal(normalizeWadaRecordList(list).length, 1);
  assert.ok(findWadaRecord(list, 'wd-1'));
  assert.equal(removeWadaRecord(list, 'ＷＤ-１').length, 0);
  assert.equal(markWadaRecordKept(list, 'wd-1', '2026-12-01')[0].status, 'kept');
});
test('12 wada getter safety list keeps good rows', () => {
  const out = normalizeWadaRecordList([getter(wada({ id: 'WD-2' }), 'customer'), wada()]);
  assert.equal(out.length, 1); assert.equal(out[0].id, 'WD-1');
});
test('13 wada note bidi/control/placeholder cleaned', () => {
  assert.equal(normalizeWadaRecord(wada({ note: '\u202ehello\u0007 world\u00ad' })).note, 'hello world');
  assert.equal(normalizeWadaRecord(wada({ note: 'null' })).note, '');
});
test('14 wada CSV fullwidth/BOM formula guard', () => {
  const csv = wadaRecordCsv([wada({ note: '＝2+5', customer: '\ufeff@evil' })]);
  assert.ok(csv.includes("'＝2+5")); assert.ok(csv.includes("'@evil"));
});
test('15 wada year-0000 refused + customer canonical match', () => {
  assert.equal(isStrictWadaDate('0000-01-01'), false);
  assert.equal(formatWadaDate('0000-01-01'), '');
  assert.equal(wadaRecordsForCustomer([wada({ customer: 'Ahmad  Khan' })], 'ahmad khan').length, 1);
  assert.equal(wadaRecordsForCustomer([wada()], 'CUST\u0640-1').length, 1);
});
test('16 wada absurd amount refused', () => {
  assert.equal(normalizeWadaRecord(wada({ amountPromised: 999999999 })), null);
  assert.equal(normalizeWadaRecord(wada({ amountPromised: '99,99,99,999' })), null);
});
test('17 stats fullwidth date/status', () => {
  assert.equal(wadaPromiseBucket({ status: 'ｆｕｌｆｉｌｌｅｄ', promisedDate: '２０２６-１２-０１', fulfilledAt: '２０２６-１２-０５' }, '2026-12-08'), 'late');
  assert.equal(wadaPromiseBucket({ status: 'pending', promisedDate: '２０２６-１２-０１' }, '2026-12-08'), 'broken');
});
test('18 stats placeholder id rows kept, canonical duplicate once', () => {
  const s = summarizeWadaPromises([
    { id: 'null', status: 'pending', promisedDate: '2026-12-01' },
    { id: '-', status: 'pending', promisedDate: '2026-12-01' },
    { id: 'P1', status: 'pending', promisedDate: '2026-12-01' },
    { id: 'ｐ1', status: 'pending', promisedDate: '2026-12-01' },
  ], '2026-12-08');
  assert.equal(s.total, 3);
});
test('19 stats getter safety summarize keeps good rows', () => {
  const s = summarizeWadaPromises([getter({ id: 'P9', promisedDate: '2026-12-01' }, 'status'), { id: 'P1', status: 'pending', promisedDate: '2026-12-01' }], '2026-12-08');
  assert.equal(s.total, 1); assert.equal(s.broken.length, 1);
});
test('20 stats aliases + trailing-junk/year0000 date not evidence', () => {
  assert.equal(wadaPromiseBucket({ status: 'done', promisedDate: '2026-12-01', fulfilledAt: '2026-12-05' }, '2026-12-08'), 'late');
  assert.equal(wadaPromiseBucket({ status: 'voided', promisedDate: '2026-12-01' }, '2026-12-08'), 'cancelled');
  assert.equal(wadaPromiseBucket({ status: 'pending', promisedDate: '0000-01-01' }, '2026-12-08'), 'upcoming');
  assert.equal(wadaPromiseBucket({ status: 'fulfilled', promisedDate: '2026-12-01', fulfilledAt: '2026-12-05XYZ' }, '2026-12-08'), 'onTime');
});
