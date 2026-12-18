import test from 'node:test';
import assert from 'node:assert/strict';
import { isValidSnapshotMonth, isValidSnapshotDate, monthRange, daysElapsedInMonth, buildCashflowSnapshot, cashflowSnapshotHtml, cashflowSnapshotCsv, cashflowSnapshotSummary } from '../cashflow-snapshot.js';
import { validCashHandlingDate, normalizeCashHandlingRecord, normalizeCashHandlingList, findCashHandlingRecord, removeCashHandling, cashHandlingFlags, compareCashHandlingToDaySheet, formatCashHandlingAmount, cashHandlingCsv, cashHandlingForCounter } from '../cash-handling.js';
import { validReconMonth, validReconDate, amountToCents, methodGroupKey, buildMethodReconciliation, normalizeMethodNote, normalizeMethodNoteList, reconciliationSummaryText, methodReconciliationHtml, methodNoteHtml, methodNoteCsv } from '../method-reconciliation.js';

const snap = (o = {}) => buildCashflowSnapshot({ month: '2026-11', asOfDate: '2026-11-10', collected: { amount: 30000, count: 12, sourceScreen: 'Fake collections' }, expenses: { amount: 12000, count: 3, sourceScreen: 'Fake expenses', items: [{ amount: 12000, category: 'Fuel' }] }, ...o });
const rec = (o = {}) => ({ id: 'CH-1', date: '2026-11-02', amount: 12500, countedBy: 'Fake Counter', witnessedBy: 'Fake Witness', location: 'Fake safe', ...o });

test('1 cashflow Urdu/fullwidth month and date canonicalise', () => {
  assert.equal(isValidSnapshotMonth('۲۰۲۶-۱۱'), true);
  assert.equal(isValidSnapshotDate('２０２６-１１-１０'), true);
  assert.deepEqual(monthRange('۲۰۲۶-۱۱'), { valid: true, startDate: '2026-11-01', endDate: '2026-11-30', daysInMonth: 30 });
  assert.equal(daysElapsedInMonth('۲۰۲۶-۱۱', '۲۰۲۶-۱۱-۱۰'), 10);
  const s = snap({ month: '۲۰۲۶-۱۱', asOfDate: '۲۰۲۶-۱۱-۱۰' });
  assert.equal(s.month, '2026-11'); assert.equal(s.asOfDate, '2026-11-10'); assert.equal(s.net, 18000);
});
test('2 cashflow year 0000 refused', () => {
  assert.equal(isValidSnapshotMonth('0000-11'), false);
  assert.equal(isValidSnapshotDate('0000-11-10'), false);
  assert.equal(monthRange('0000-02').valid, false);
  assert.equal(snap({ month: '0000-11' }).valid, false);
  assert.equal(monthRange('0999-02').startDate, '0999-02-01');
});
test('3 cashflow amounts: Urdu/grouped in, bool/hex/exp/array/negative/unsafe out', () => {
  const s = snap({ collected: { amount: '۳۰٬۰۰۰', count: 12 }, expenses: { amount: '12,000', count: 3 } });
  assert.equal(s.collected.amount, 30000); assert.equal(s.expenses.amount, 12000);
  for (const bad of [true, '0x2710', '1e4', [5000], -5000, Number.MAX_SAFE_INTEGER + 2, '12.5.0']) {
    assert.equal(snap({ collected: { amount: bad, count: 1 } }).collected.amount, 0, String(bad));
  }
  assert.equal(snap({ expenses: { amount: -5000, count: 1 } }).net, 30000);
});
test('4 cashflow counts: Urdu in, bool/hex/array/unsafe out', () => {
  assert.equal(snap({ collected: { amount: 1, count: '۱۲' } }).collected.count, 12);
  for (const bad of [true, '0xC', [12], Number.MAX_SAFE_INTEGER + 2, -3]) {
    assert.equal(snap({ collected: { amount: 1, count: bad } }).collected.count, 0, String(bad));
  }
});
test('5 cashflow expense categories fold variants, placeholder uncategorised, bad items zero', () => {
  const s = snap({ expenses: { amount: 1000, count: 4, items: [
    { amount: 600, category: 'Fuel' }, { amount: '۴۰۰', category: ' fuel\u200b' },
    { amount: '0x10', category: 'unknown' }, { amount: -50, category: 'نامعلوم' }, null, [1],
  ] } });
  assert.equal(s.expenses.itemsTotal, 1000);
  assert.deepEqual(s.expenseCategories.map((r) => [r.category, r.amount, r.count]), [['Fuel', 1000, 2], ['Uncategorised', 0, 2]]);
});
test('6 cashflow source screens cleaned, placeholder dropped, variant deduped', () => {
  const s = snap({ collected: { amount: 100, count: 1, sourceScreen: 'Fake\nScreen\u202e' }, expenses: { amount: 10, count: 1, sourceScreen: 'fake  screen\u200b' } });
  assert.deepEqual(s.sources, ['Fake Screen']);
  assert.equal(snap({ collected: { amount: 1, sourceScreen: 'unknown' } }).collected.sourceScreen, '');
});
test('7 cashflow CSV formula/CR guarded and malformed snapshot never crashes', () => {
  const s = snap({ collected: { amount: 100, count: 1, sourceScreen: '=cmd' }, expenses: { amount: 10, count: 1, items: [{ amount: 10, category: '=cmd\rx' }] } });
  const csv = cashflowSnapshotCsv(s);
  assert.ok(!csv.includes('\r')); assert.ok(!/(^|\n)=cmd/.test(csv)); assert.match(csv, /'=cmd/);
  assert.match(cashflowSnapshotHtml({ valid: true }), /unavailable/);
  assert.equal(cashflowSnapshotSummary({ valid: true }), '');
  assert.equal(cashflowSnapshotCsv({ valid: true }), '');
  assert.equal(buildCashflowSnapshot(null).valid, false);
});
test('8 cash-handling Urdu/fullwidth date canonical, year 0000 refused', () => {
  assert.equal(validCashHandlingDate('۲۰۲۶-۱۱-۰۲'), true);
  assert.equal(validCashHandlingDate('0000-11-02'), false);
  assert.equal(normalizeCashHandlingRecord(rec({ date: '２０２６-１１-０２' })).date, '2026-11-02');
});
test('9 cash-handling amount: Urdu/grouped in, hex/exp/sub-cent/unsafe out', () => {
  assert.equal(normalizeCashHandlingRecord(rec({ amount: '۱۲٬۵۰۰' })).amount, 12500);
  assert.equal(normalizeCashHandlingRecord(rec({ amount: '12,500.50' })).amount, 12500.5);
  for (const bad of ['0x2710', '1e4', 10.005, true, [100], Number.MAX_SAFE_INTEGER]) {
    assert.equal(normalizeCashHandlingRecord(rec({ amount: bad })), null, String(bad));
  }
});
test('10 cash-handling placeholders: counter/id refused, witness/location flagged not trusted', () => {
  assert.equal(normalizeCashHandlingRecord(rec({ id: 'unknown' })), null);
  assert.equal(normalizeCashHandlingRecord(rec({ countedBy: 'نامعلوم' })), null);
  const r = normalizeCashHandlingRecord(rec({ witnessedBy: 'unknown', location: '-' }));
  assert.equal(r.witnessedBy, ''); assert.equal(r.location, '');
  assert.deepEqual(cashHandlingFlags(r), ['single-person', 'no-location']);
});
test('11 cash-handling duplicate id variants fold; find/remove fold', () => {
  const list = normalizeCashHandlingList([rec(), rec({ id: 'ch-1\u200b', amount: 1 }), rec({ id: 'ＣＨ-１', amount: 2 })]);
  assert.equal(list.length, 1); assert.equal(list[0].amount, 12500);
  assert.equal(findCashHandlingRecord([rec()], 'ch-1\u200b').id, 'CH-1');
  assert.equal(removeCashHandling([rec()], 'ＣＨ-１').length, 0);
});
test('12 cash-handling same-person witness variants and deleted records', () => {
  assert.deepEqual(cashHandlingFlags(rec({ witnessedBy: 'fake  counter\u200b' })), ['single-person']);
  assert.equal(normalizeCashHandlingRecord(rec({ deleted: true })), null);
  assert.equal(normalizeCashHandlingRecord(rec({ status: 'Voided' })), null);
  assert.equal(cashHandlingForCounter([rec()], 'fake\u200b counter').length, 1);
});
test('13 cash-handling text forge cleaned and CSV formula/CR guarded', () => {
  const r = normalizeCashHandlingRecord(rec({ countedBy: '=cmd', witnessedBy: 'Fake\nWitness\u202e', location: 'Safe\rX', note: '=note' }));
  assert.equal(r.witnessedBy, 'Fake Witness'); assert.equal(r.location, 'Safe X');
  const csv = cashHandlingCsv([r]);
  assert.ok(!csv.includes('\r')); assert.ok(!csv.includes('\u202e')); assert.match(csv, /'=cmd/); assert.match(csv, /'=note/);
});
test('14 cash-handling day-sheet and format guards', () => {
  assert.equal(compareCashHandlingToDaySheet(rec(), -50).status, 'unchecked');
  assert.equal(compareCashHandlingToDaySheet(rec(), '0x64').status, 'unchecked');
  assert.equal(compareCashHandlingToDaySheet(rec(), '۱۲٬۵۰۰').status, 'matched');
  assert.equal(formatCashHandlingAmount(true), '—');
  assert.equal(formatCashHandlingAmount('0x10'), '—');
  assert.equal(formatCashHandlingAmount('۱۲۵۰۰'), 'Rs. 12,500.00');
});
test('15 method-recon Urdu/fullwidth month/date canonical, year 0000 refused', () => {
  assert.equal(validReconMonth('۲۰۲۶-۱۰'), '2026-10');
  assert.equal(validReconDate('２０２６-１０-３１'), '2026-10-31');
  assert.equal(validReconMonth('0000-10'), null);
  assert.equal(validReconDate('0000-10-31'), null);
  assert.equal(buildMethodReconciliation([], [], '۲۰۲۶-۱۰').period, '2026-10');
});
test('16 method-recon amountToCents guards', () => {
  assert.equal(amountToCents('۱٬۵۰۰'), 150000);
  assert.equal(amountToCents(null, '۱۵۰۰۰۰'), 150000);
  for (const bad of [true, '0x10', '1e3', [1500], 10.555, Number.MAX_SAFE_INTEGER]) assert.equal(amountToCents(bad), null, String(bad));
  for (const bad of [true, '0x10', [100], 10.5]) assert.equal(amountToCents(null, bad), null, String(bad));
});
test('17 method grouping variants, Urdu labels, placeholder refused', () => {
  assert.equal(methodGroupKey('Jazz Cash'), 'mobile_wallet');
  assert.equal(methodGroupKey('cash\u200b'), 'cash');
  assert.equal(methodGroupKey('کیش'), 'cash');
  assert.equal(methodGroupKey('ایزی پیسہ'), 'mobile_wallet');
  assert.equal(methodGroupKey('unknown'), null);
  assert.equal(methodGroupKey('نامعلوم'), null);
});
test('18 method-recon duplicate payment and confirmed totals: first wins', () => {
  const r = buildMethodReconciliation([
    { id: 'PAY-1', method: 'Cash', amount: 100, date: '2026-10-02' },
    { id: 'pay-1\u200b', method: 'Cash', amount: 100, date: '2026-10-02' },
    { id: 123, method: 'Cash', amount: 50, date: '2026-10-02' },
    { id: '１２３', method: 'Cash', amount: 50, date: '2026-10-02' },
  ], [{ method: 'Cash', amount: 150 }, { method: 'Cash at fake shop', amount: 200 }], '2026-10');
  assert.equal(r.ledgerTotalCents, 15000);
  assert.equal(r.rows[0].paymentCount, 2);
  assert.equal(r.rows[0].confirmedCents, 15000);
  assert.equal(r.differences.length, 0);
});
test('19 method-recon void/deleted status variants excluded, numeric id listed', () => {
  const r = buildMethodReconciliation([
    { id: 'PAY-1', method: 'Cash', amount: 100, date: '2026-10-02', status: 'Voided' },
    { id: 'PAY-2', method: 'Cash', amount: 50, date: '2026-10-02', status: 'deleted' },
    { id: 'PAY-3', method: 'Cash', amount: 25, date: '2026-10-02', voided: 'true' },
    { id: 999, method: '', amount: 10, date: '2026-10-02' },
  ], [], '2026-10');
  assert.equal(r.ledgerTotalCents, 0); assert.equal(r.voidedSkipped, 3);
  assert.deepEqual(r.unusable.map((x) => x.id), ['999']);
});
test('20 method notes dedupe/placeholder/forge guards; malformed recon safe; CSV formula guarded', () => {
  const note = { id: 'MRN-1', period: '۲۰۲۶-۱۰', method: 'Cash', differenceCents: -100, note: 'Fake note', date: '۲۰۲۶-۱۰-۳۱' };
  assert.equal(normalizeMethodNote(note).period, '2026-10');
  assert.equal(normalizeMethodNoteList([note, { ...note, id: 'mrn-1\u200b', note: 'Other' }]).length, 1);
  assert.equal(normalizeMethodNote({ ...note, id: 'unknown' }), null);
  assert.equal(normalizeMethodNote({ ...note, method: 'unknown' }), null);
  assert.equal(normalizeMethodNote({ ...note, note: 'نامعلوم' }), null);
  assert.equal(normalizeMethodNote({ ...note, differenceCents: '0x10' }), null);
  assert.equal(normalizeMethodNote({ ...note, note: '=cmd\nx\u202e' }).note, '=cmd x');
  assert.match(reconciliationSummaryText({ period: '2026-10' }), /No reconciliation/);
  assert.match(methodReconciliationHtml({ period: '2026-10' }), /No reconciliation/);
  assert.equal(methodNoteHtml(null), '');
  const csv = methodNoteCsv([{ ...note, period: '2026-10', date: '2026-10-31', note: '=note\rx' }]);
  assert.ok(!csv.includes('\r')); assert.match(csv, /'=note/);
});
