// Slot 3 Quick Collect re-audit pin: collector settlements, monthly
// target, and commission. Every test here failed on the pre-batch code
// (probe orig 4 pass / 28 fail, keep-guards passing) and passes after.
// Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeSettlement, normalizeSettlementList, settlementForCollectorPeriod,
  signSettlement, settlementHtml,
} from '../collector-settlements.js';
import {
  normalizeCollectorMonthlyTarget, normalizeCollectorMonthlyTargetList,
  collectorMonthlyTargetsForCollector,
} from '../collector-monthly-target.js';
import {
  sanitizeCommissionRules, collectFieldPayments, buildMonthlyCommission,
  commissionExpenseRef, findCommissionExpense,
} from '../collector-commission.js';

const settle = (over = {}) => ({
  id: 'ST-1', collector: 'Collector A', period: '2026-12',
  statementDate: '2026-12-20', collected: 10000, handedOver: 9000,
  pending: 500, cashInHand: 500, ...over,
});
const target = (over = {}) => ({
  id: 'MT-1', collector: 'Collector A', month: '2026-12',
  target: 'Collect full month', targetAmount: 100000,
  achievedAmount: 90000, ...over,
});
const pay = (over = {}) => ({
  id: 'P-1', amount: 1000, date: '2026-12-05', method: 'cash',
  paidBy: 'Collector A', ...over,
});
const stateWith = (payments) => ({
  customers: [{ id: 'C-1', customerNumber: '101', bills: [{ month: '2026-12', payments }] }],
  expenses: [],
});

// Settlements (7)
test('1 settlement fullwidth period/date read canonically', () => {
  const r = normalizeSettlement(settle({ period: '２０２６－１２', statementDate: '２０２６－１２－２０' }));
  assert.equal(r.period, '2026-12');
  assert.equal(r.statementDate, '2026-12-20');
});
test('2 settlement lakh grouping reads as typed', () => {
  const r = normalizeSettlement(settle({ collected: '1,00,000', handedOver: '90,000', pending: 0, cashInHand: '10,000' }));
  assert.equal(r.collectedCents, 10000000);
});
test('3 settlement placeholder collector/id/signer refused', () => {
  assert.equal(normalizeSettlement(settle({ collector: 'N/A' })), null);
  assert.equal(normalizeSettlement(settle({ id: '-' })), null);
  assert.equal(normalizeSettlement(settle({ collector: 'unknown' })), null);
  assert.equal(signSettlement([settle()], 'ST-1', 'N/A', '2026-12-21')[0].signedBy, '');
});
test('4 settlement absurd figure refused on rupees and cents paths', () => {
  assert.equal(normalizeSettlement(settle({ collected: 999999999 })), null);
  assert.equal(normalizeSettlement(settle({ collectedCents: 99999999999 })), null);
});
test('5 settlement throwing getter is damaged, not a crash', () => {
  const evil = settle();
  Object.defineProperty(evil, 'collector', { get() { throw new Error('boom'); } });
  assert.equal(normalizeSettlement(evil), null);
  assert.equal(normalizeSettlementList([evil, settle()]).length, 1);
});
test('6 settlement archived/deleted record never re-enters', () => {
  assert.equal(normalizeSettlement(settle({ deleted: true })), null);
  assert.equal(normalizeSettlement(settle({ archived: 'true' })), null);
  assert.equal(normalizeSettlement(settle({ status: 'deleted' })), null);
});
test('7 settlement collector/id fold: tatweel, fullwidth, canonical id, bidi stripped', () => {
  assert.equal(normalizeSettlementList([settle(), settle({ id: 'ST-2', collector: 'Collـector A' })]).length, 1);
  assert.notEqual(settlementForCollectorPeriod([settle()], 'Ｃｏｌｌｅｃｔｏｒ Ａ', '2026-12'), null);
  assert.equal(normalizeSettlementList([settle(), settle({ id: 'ｓｔ_１', collector: 'Collector B' })]).length, 1);
  const r = normalizeSettlement(settle({ collector: 'Collector‪A', note: 'x⁦y' }));
  assert.equal(/[‪-‮⁦-⁩]/.test(r.collector + r.note), false);
  assert.equal(/[‪-‮⁦-⁩]/.test(settlementHtml([r])), false);
});

// Monthly target (6)
test('8 target fullwidth month read canonically', () => {
  assert.equal(normalizeCollectorMonthlyTarget(target({ month: '２０２６－１２' })).month, '2026-12');
});
test('9 target lakh grouping reads as typed', () => {
  const r = normalizeCollectorMonthlyTarget(target({ targetAmount: '1,00,000', achievedAmount: '90,000' }));
  assert.equal(r.targetAmount, 100000);
});
test('10 target placeholder collector/words/id refused', () => {
  assert.equal(normalizeCollectorMonthlyTarget(target({ collector: 'unknown' })), null);
  assert.equal(normalizeCollectorMonthlyTarget(target({ target: '-' })), null);
  assert.equal(normalizeCollectorMonthlyTarget(target({ id: 'N/A' })), null);
});
test('11 target absurd target/achieved refused', () => {
  assert.equal(normalizeCollectorMonthlyTarget(target({ targetAmount: 999999999 })), null);
  assert.equal(normalizeCollectorMonthlyTarget(target({ achievedAmount: 999999999 })), null);
});
test('12 target throwing getter damaged; archived/deleted dropped', () => {
  const evil = target();
  Object.defineProperty(evil, 'collector', { get() { throw new Error('boom'); } });
  assert.equal(normalizeCollectorMonthlyTarget(evil), null);
  assert.equal(normalizeCollectorMonthlyTargetList([evil, target()]).length, 1);
  assert.equal(normalizeCollectorMonthlyTarget(target({ deleted: true })), null);
  assert.equal(normalizeCollectorMonthlyTarget(target({ status: 'archived' })), null);
});
test('13 target collector/id fold: tatweel, fullwidth, canonical id', () => {
  assert.equal(normalizeCollectorMonthlyTargetList([target(), target({ id: 'MT-2', collector: 'Collـector A' })]).length, 1);
  assert.equal(collectorMonthlyTargetsForCollector([target()], 'Ｃｏｌｌｅｃｔｏｒ Ａ').length, 1);
  assert.equal(normalizeCollectorMonthlyTargetList([target(), target({ id: 'mt_1', collector: 'Collector B' })]).length, 1);
});

// Commission (7)
test('14 commission fullwidth rule amounts read as typed', () => {
  assert.equal(sanitizeCommissionRules([{ kind: 'field', label: 'Collector A', mode: 'perReceipt', perReceiptFixed: '５０' }])[0].perReceiptFixed, 50);
  assert.equal(sanitizeCommissionRules([{ kind: 'field', label: 'Collector A', mode: 'percent', percentageOfCollection: '２.５' }])[0].percentageOfCollection, 2.5);
});
test('15 commission placeholder label refused; kind/mode canonical', () => {
  assert.equal(sanitizeCommissionRules([{ kind: 'field', label: 'N/A', mode: 'percent', percentageOfCollection: 5 }]).length, 0);
  assert.equal(sanitizeCommissionRules([{ kind: 'field', label: 'unknown', mode: 'percent', percentageOfCollection: 5 }]).length, 0);
  const r = sanitizeCommissionRules([{ kind: 'FIELD', label: 'Collector A', mode: 'Percent', percentageOfCollection: 5 }]);
  assert.equal(r.length, 1);
  assert.equal(r[0].mode, 'percent');
});
test('16 commission gone/voided-variant payments never earn', () => {
  const st = stateWith([
    pay({ id: 'P-1', voided: 'true' }), pay({ id: 'P-2', status: 'refunded' }),
    pay({ id: 'P-3', deleted: true }), pay({ id: 'P-4', archived: true }),
  ]);
  assert.equal(collectFieldPayments(st).length, 0);
});
test('17 commission placeholder payment id never dedupes; canonical id dedupes', () => {
  assert.equal(collectFieldPayments(stateWith([pay({ id: 'N/A' }), pay({ id: 'N/A', amount: 2000 })])).length, 2);
  assert.equal(collectFieldPayments(stateWith([pay({ id: 'P-1' }), pay({ id: 'ｐ_１', amount: 2000 })])).length, 1);
});
test('18 commission throwing getters damaged, not a crash', () => {
  const evil = { kind: 'field', mode: 'percent', percentageOfCollection: 5 };
  Object.defineProperty(evil, 'label', { get() { throw new Error('boom'); } });
  assert.equal(sanitizeCommissionRules([evil]).length, 0);
  const cust = { id: 'C-1' };
  Object.defineProperty(cust, 'bills', { get() { throw new Error('boom'); } });
  assert.equal(collectFieldPayments({ customers: [cust] }).length, 0);
});
test('19 commission fullwidth month/date canonical; tatweel/fullwidth collector is one', () => {
  const rep = buildMonthlyCommission(
    stateWith([pay({ date: '２０２６－１２－０５' })]),
    [{ kind: 'field', label: 'Collector A', mode: 'perReceipt', perReceiptFixed: 50 }],
    '２０２６－１２',
  );
  assert.equal(rep.month, '2026-12');
  assert.equal(rep.totalReceipts, 1);
  assert.equal(rep.totalCommission, 50);
  const rep2 = buildMonthlyCommission(
    stateWith([pay({ id: 'P-1', paidBy: 'Collـector A' }), pay({ id: 'P-2', paidBy: 'Ｃｏｌｌｅｃｔｏｒ Ａ' })]),
    [{ kind: 'field', label: 'Collector A', mode: 'perReceipt', perReceiptFixed: 50 }],
    '2026-12',
  );
  assert.equal(rep2.rows.length, 1);
  assert.equal(rep2.rows[0].receipts, 2);
  assert.equal(rep2.totalCommission, 100);
});
test('20 commission expense ref canonical; absurd payment adds no collected/commission', () => {
  const st = { customers: [], expenses: [{ id: 'E-1', commissionRef: 'commission:field:collector a:2026-12' }] };
  assert.notEqual(findCommissionExpense(st, 'field:Collector A', '2026-12'), null);
  assert.equal(
    commissionExpenseRef('field:Ｃｏｌｌｅｃｔｏｒ Ａ', '２０２６－１２'),
    commissionExpenseRef('field:Collector A', '2026-12'),
  );
  const rep = buildMonthlyCommission(
    stateWith([pay({ amount: 999999999 })]),
    [{ kind: 'field', label: 'Collector A', mode: 'percent', percentageOfCollection: 10 }],
    '2026-12',
  );
  assert.equal(rep.totalCollected, 0);
  assert.equal(rep.totalCommission, 0);
});
