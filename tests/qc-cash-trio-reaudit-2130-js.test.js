import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeLargeCashThresholdCents, requiresLargeCashApproval, normalizeLargeCashApproval, largeCashApprovalOf, largeCashApprovalMarkup } from '../large-cash-approval.js';
import { validCashHandlingDate, normalizeCashHandlingRecord, normalizeCashHandlingList, findCashHandlingRecord, cashHandlingFlags, cashHandlingForCounter, compareCashHandlingToDaySheet } from '../cash-handling.js';
import { isValidSnapshotMonth, isValidSnapshotDate, buildCashflowSnapshot } from '../cashflow-snapshot.js';

const rec = (o = {}) => ({ id: 'CH-1', date: '2026-11-02', amount: 12500, countedBy: 'Fake Counter', witnessedBy: 'Fake Witness', location: 'Fake safe', ...o });
const snap = (o = {}) => buildCashflowSnapshot({ month: '2026-11', asOfDate: '2026-11-10', collected: { amount: 30000, count: 12, sourceScreen: 'Fake collections' }, expenses: { amount: 12000, count: 3, sourceScreen: 'Fake expenses', items: [{ amount: 12000, category: 'Fuel' }] }, ...o });
const boom = (obj, key) => Object.defineProperty(obj, key, { get() { throw new Error('boom'); }, enumerable: true });

test('1 large-cash fullwidth amount/threshold canonical', () => {
  assert.equal(requiresLargeCashApproval(true, '２００００００', '１００００００'), true);
  assert.equal(normalizeLargeCashThresholdCents('１００００００'), 1000000);
});
test('2 large-cash fullwidth comma grouping read', () => {
  assert.equal(requiresLargeCashApproval(true, '2，000，000', 1000000), true);
  assert.equal(normalizeLargeCashThresholdCents('1，000，000'), 1000000);
});
test('3 large-cash placeholder approver refused', () => {
  assert.equal(normalizeLargeCashApproval('unknown', {}), null);
  assert.equal(normalizeLargeCashApproval({ by: 'ｕｎｋｎｏｗｎ' }, {}), null);
  assert.equal(largeCashApprovalOf({ largeCashApproval: { by: 'N / A' } }), null);
});
test('4 large-cash absurd threshold cannot disable approval', () => {
  assert.equal(normalizeLargeCashThresholdCents(999999999999), 1000000);
  assert.equal(requiresLargeCashApproval(true, 2000000, 999999999999), true);
});
test('5 large-cash throwing getters are damaged input, not a crash', () => {
  assert.equal(largeCashApprovalOf(boom({}, 'largeCashApproval')), null);
  assert.equal(normalizeLargeCashApproval(boom({}, 'by'), {}), null);
  assert.equal(largeCashApprovalMarkup(boom({}, 'largeCashApproval')), '');
});
test('6 large-cash gone payment approval hidden', () => {
  assert.equal(largeCashApprovalOf({ status: 'voided', largeCashApproval: { by: 'AB' } }), null);
  assert.equal(largeCashApprovalOf({ deleted: true, largeCashApproval: { by: 'AB' } }), null);
  assert.equal(largeCashApprovalOf({ archived: true, largeCashApproval: { by: 'AB' } }), null);
  assert.equal(largeCashApprovalMarkup({ status: 'cancelled', largeCashApproval: { by: 'AB' } }), '');
});
test('7 large-cash bidi/tatweel/fullwidth approver cleaned', () => {
  assert.deepEqual(largeCashApprovalOf({ largeCashApproval: { by: 'ＡＢ\u202eـ' } }), { by: 'AB' });
  assert.ok(!largeCashApprovalMarkup({ largeCashApproval: { by: 'AB\u202eCD' } }).includes('\u202e'));
});
test('8 cash-handling fullwidth hyphen date and decimal amount', () => {
  assert.equal(validCashHandlingDate('2026－11－02'), true);
  assert.equal(normalizeCashHandlingRecord(rec({ date: '2026－11－02', amount: '１２５００．５０' })).amount, 12500.5);
});
test('9 cash-handling tatweel/fullwidth same-person witness flagged', () => {
  assert.deepEqual(cashHandlingFlags(rec({ witnessedBy: 'Fake Counـter' })), ['single-person']);
  assert.deepEqual(cashHandlingFlags(rec({ countedBy: 'ＡＢ', witnessedBy: 'AB' })), ['single-person']);
});
test('10 cash-handling placeholder variants witness/location flagged', () => {
  const r = normalizeCashHandlingRecord(rec({ witnessedBy: 'ｕｎｋｎｏｗｎ', location: 'N / A' }));
  assert.equal(r.witnessedBy, ''); assert.equal(r.location, '');
  assert.deepEqual(cashHandlingFlags(r), ['single-person', 'no-location']);
});
test('11 cash-handling absurd amount refused', () => {
  assert.equal(normalizeCashHandlingRecord(rec({ amount: 100000001 })), null);
  assert.equal(compareCashHandlingToDaySheet(rec(), 100000001).status, 'unchecked');
});
test('12 cash-handling throwing getters safe', () => {
  assert.equal(normalizeCashHandlingRecord(boom(rec(), 'amount')), null);
  assert.equal(normalizeCashHandlingList([boom(rec(), 'id')]).length, 0);
});
test('13 cash-handling archived/gone variants refused', () => {
  assert.equal(normalizeCashHandlingRecord(rec({ status: 'archived' })), null);
  assert.equal(normalizeCashHandlingRecord(rec({ archived: true })), null);
  assert.equal(normalizeCashHandlingRecord(rec({ deleted: 'yes' })), null);
  assert.equal(normalizeCashHandlingRecord(rec({ status: 'gone' })), null);
});
test('14 cash-handling tatweel canonical name/id/search', () => {
  const r = normalizeCashHandlingRecord(rec({ id: 'CHـ-1', countedBy: 'Fake Counـter' }));
  assert.equal(r.id, 'CH-1'); assert.equal(r.countedBy, 'Fake Counter');
  assert.equal(cashHandlingForCounter([rec()], 'Fake Counـter').length, 1);
  assert.notEqual(findCashHandlingRecord([rec()], 'CHـ-1'), null);
});
test('15 cashflow fullwidth hyphen month/date canonical', () => {
  assert.equal(isValidSnapshotMonth('2026－11'), true);
  assert.equal(isValidSnapshotDate('2026－11－10'), true);
  assert.equal(snap({ month: '2026－11', asOfDate: '2026－11－10' }).valid, true);
});
test('16 cashflow gone expense items not counted', () => {
  const s = snap({ expenses: { amount: 1000, count: 3, items: [
    { amount: 600, category: 'Fuel' },
    { amount: 400, category: 'Fuel', deleted: true },
    { amount: 400, category: 'Fuel', status: 'voided' },
  ] } });
  assert.equal(s.expenses.itemsTotal, 600); assert.equal(s.expenses.itemsCount, 1);
});
test('17 cashflow category tatweel/fullwidth deduped', () => {
  const s = snap({ expenses: { amount: 1000, count: 2, items: [
    { amount: 600, category: 'Fuel' }, { amount: 400, category: 'Ｆｕｅｌـ' },
  ] } });
  assert.equal(s.expenseCategories.length, 1);
  assert.equal(s.expenseCategories[0].amount, 1000);
});
test('18 cashflow source placeholder variant dropped, tatweel deduped', () => {
  const s = snap({ collected: { amount: 100, count: 1, sourceScreen: 'Fake Screen' }, expenses: { amount: 10, count: 1, sourceScreen: 'Fake Scrـeen' } });
  assert.deepEqual(s.sources, ['Fake Screen']);
  assert.equal(snap({ collected: { amount: 1, sourceScreen: 'ｕｎｋｎｏｗｎ' } }).collected.sourceScreen, '');
});
test('19 cashflow absurd figures refused', () => {
  assert.equal(snap({ collected: { amount: 100000001, count: 1 } }).collected.amount, 0);
  assert.equal(snap({ expenses: { amount: 1000, count: 1, items: [{ amount: 100000001, category: 'Fuel' }] } }).expenses.itemsTotal, 0);
});
test('20 cashflow throwing getters safe', () => {
  const inp = boom({ month: '2026-11', asOfDate: '2026-11-10' }, 'collected');
  assert.equal(buildCashflowSnapshot(inp).valid, true);
  const item = boom({ category: 'Fuel' }, 'amount');
  const s = snap({ expenses: { amount: 1000, count: 1, items: [item, { amount: 500, category: 'Fuel' }] } });
  assert.equal(s.expenses.itemsTotal, 500);
});
