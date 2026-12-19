// Quick Collect collector JS batch — 20 verified fixes across
// collector-commission.js, collector-settlements.js and
// collector-monthly-target.js. Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeCommissionRules, collectFieldPayments, listCommissionCollectors,
  buildMonthlyCommission, commissionExpenseDate, commissionExpenseNote,
  postCommissionExpense,
} from '../collector-commission.js';
import {
  validSettlementDate, validSettlementMonth, settlementAmountCents,
  normalizeSettlement, normalizeSettlementList, settlementCsv,
  settlementHtml, settlementDifferenceLabel, formatSettlementCents,
  verifySettlement, signSettlement,
} from '../collector-settlements.js';
import {
  validCollectorMonthlyTargetMonth, normalizeCollectorMonthlyTarget,
  normalizeCollectorMonthlyTargetList, collectorMonthlyTargetCsv,
} from '../collector-monthly-target.js';

const pay = (id, date, amount, paidBy = 'Fake Ali') => ({ id, date, amount, method: 'cash', paidBy });
const stateWith = (payments, expenses = []) => ({
  customers: [{ id: 'c1', customerNumber: 'F-1', bills: [{ month: '2026-12', payments }] }],
  expenses,
});
const settle = (over = {}) => ({
  id: 's1', collector: 'Fake Ali', period: '2026-12', statementDate: '2026-12-18',
  collected: 1000, handedOver: 800, pending: 50, cashInHand: 150, ...over,
});
const target = (over = {}) => ({
  id: 't1', collector: 'Fake Ali', month: '2026-12', target: 'Collect dues',
  targetAmount: 50000, achievedAmount: 40000, ...over,
});

test('1 commission rule amounts: Urdu digits and proper commas read as typed', () => {
  const [a] = sanitizeCommissionRules([{ kind: 'field', label: 'Fake Ali', perReceiptFixed: '۲۵' }]);
  assert.equal(a.perReceiptFixed, 25);
  const [b] = sanitizeCommissionRules([{ kind: 'field', label: 'Fake Ali', mode: 'percent', percentageOfCollection: '۵' }]);
  assert.equal(b.percentageOfCollection, 5);
  const [c] = sanitizeCommissionRules([{ kind: 'field', label: 'Fake Ali', perReceiptFixed: '1,000' }]);
  assert.equal(c.perReceiptFixed, 1000);
});

test('2 commission rule amounts: boolean/hex/exponent/array/malformed commas are not amounts', () => {
  for (const v of [true, '0x10', '1e2', [25], '1,00,0', '+25', '25.']) {
    const [r] = sanitizeCommissionRules([{ kind: 'field', label: 'Fake Ali', perReceiptFixed: v }]);
    assert.equal(r.perReceiptFixed, 0, JSON.stringify(v));
  }
});

test('3 commission rule identity: stored key cannot redirect a rule; case duplicates first wins; controls cleaned', () => {
  const [r] = sanitizeCommissionRules([{ kind: 'field', label: 'Fake Ali', collectorKey: 'shop:Fake Shop', perReceiptFixed: 10 }]);
  assert.equal(r.collectorKey, 'field:Fake Ali');
  const dup = sanitizeCommissionRules([
    { kind: 'field', label: 'Fake Ali', perReceiptFixed: 10 },
    { kind: 'field', label: 'fake  ali', perReceiptFixed: 99 },
  ]);
  assert.equal(dup.length, 1);
  assert.equal(dup[0].perReceiptFixed, 10);
  const [c] = sanitizeCommissionRules([{ kind: 'field', label: 'Fake\u0007Ali\nRaza', perReceiptFixed: 10 }]);
  assert.equal(c.label, 'Fake Ali Raza');
});

test('4 field payments: Urdu amount counts, boolean/hex/array/negative never add or subtract cash', () => {
  const rows = collectFieldPayments(stateWith([
    pay('p1', '2026-12-06', '۵۰۰'), pay('p2', '2026-12-06', true),
    pay('p3', '2026-12-06', '0x10'), pay('p4', '2026-12-06', [400]),
    pay('p5', '2026-12-06', -300),
  ]));
  assert.deepEqual(rows.map((r) => r.amount), [500, 0, 0, 0, 0]);
});

test('5 duplicate payment id counts once for commission', () => {
  const state = stateWith([pay('p1', '2026-12-05', 1000), pay('p1', '2026-12-05', 1000)]);
  assert.equal(collectFieldPayments(state).length, 1);
  const report = buildMonthlyCommission(state, [{ kind: 'field', label: 'Fake Ali', mode: 'percent', percentageOfCollection: 10 }], '2026-12');
  assert.equal(report.rows[0].receipts, 1);
  assert.equal(report.rows[0].commission, 100);
});

test('6 impossible payment dates never count; Urdu month reads; year-0000 month falls back', () => {
  const state = stateWith([
    pay('p1', '2026-12-45', 500), pay('p2', '2026-12-05', 1000),
  ]);
  const report = buildMonthlyCommission(state, [{ kind: 'field', label: 'Fake Ali', mode: 'percent', percentageOfCollection: 10 }], '۲۰۲۶-۱۲');
  assert.equal(report.month, '2026-12');
  assert.equal(report.rows[0].receipts, 1);
  assert.equal(report.rows[0].collected, 1000);
  assert.notEqual(buildMonthlyCommission(state, [], '0000-12').month, '0000-12');
});

test('7 collector case variants are one collector and the rule still applies', () => {
  const state = stateWith([pay('p1', '2026-12-05', 1000, 'fake ali'), pay('p2', '2026-12-06', 500, 'Fake  Ali')]);
  assert.equal(listCommissionCollectors(state, []).length, 1);
  const report = buildMonthlyCommission(state, [{ kind: 'field', label: 'Fake Ali', mode: 'percent', percentageOfCollection: 10 }], '2026-12');
  assert.equal(report.rows.length, 1);
  assert.equal(report.rows[0].receipts, 2);
  assert.equal(report.rows[0].commission, 150);
});

test('8 expense date/note/post guards: year 0000, null row, boolean/hex commission', () => {
  assert.equal(commissionExpenseDate('0000-02', new Date('2026-12-18T00:00:00Z')), '2026-12-18');
  assert.doesNotThrow(() => commissionExpenseNote(null, '2026-12'));
  assert.match(commissionExpenseNote({ mode: 'percent', percentageOfCollection: true, label: 'Fake', receipts: true, collected: '0x10' }, '2026-12'), /0 receipts, collected PKR 0, rule 0% of collection/);
  const row = { key: 'field:Fake Ali', label: 'Fake Ali', mode: 'perReceipt', perReceiptFixed: 10, receipts: 2, collected: 100 };
  for (const v of [true, '0x10', [500]]) {
    assert.throws(() => postCommissionExpense({ customers: [], expenses: [] }, { ...row, commission: v }, '2026-12', new Date('2026-12-18T00:00:00Z')), /No commission/);
  }
  const ok = postCommissionExpense({ customers: [], expenses: [] }, { ...row, commission: '۵۰۰' }, '2026-12', new Date('2026-12-18T00:00:00Z'));
  assert.equal(ok.expense.amount, 500);
});

test('9 settlement date/month: Urdu digits read, year 0000 refused', () => {
  assert.equal(validSettlementDate('۲۰۲۶-۱۲-۰۵'), '2026-12-05');
  assert.equal(validSettlementMonth('۲۰۲۶-۱۲'), '2026-12');
  assert.equal(validSettlementDate('0000-02-29'), null);
  assert.equal(validSettlementMonth('0000-12'), null);
});

test('10 settlement amounts: Urdu/proper comma read, hex/exponent/overflow refused', () => {
  assert.equal(settlementAmountCents({ amount: '۵۰۰' }), 50000);
  assert.equal(settlementAmountCents({ amount: '1,000' }), 100000);
  for (const v of [true, '0x10', '1e3', [500], '1,00,0', 1e21]) {
    assert.equal(settlementAmountCents({ amount: v }), null, JSON.stringify(v));
  }
});

test('11 settlement cents are never reinterpreted: fractional/boolean/unsafe cents refused outright', () => {
  assert.equal(settlementAmountCents({ amountCents: 100.5, amount: 2 }), null);
  assert.equal(settlementAmountCents({ amountCents: true }), null);
  assert.equal(settlementAmountCents({ amountCents: 2 ** 60 }), null);
  assert.equal(settlementAmountCents({ amountCents: '۱۵۰۰۰۰' }), 150000);
});

test('12 settlement duplicate collector-period is case/space-insensitive, first wins', () => {
  const rows = normalizeSettlementList([
    settle(), settle({ id: 's2', collector: 'fake  ali', collected: 9999 }),
  ]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].collectedCents, 100000);
});

test('13 settlement text identity: object/array id or collector refused, controls cleaned', () => {
  assert.equal(normalizeSettlement(settle({ id: {} })), null);
  assert.equal(normalizeSettlement(settle({ collector: ['Fake'] })), null);
  assert.equal(normalizeSettlement(settle({ collector: 'Fake\u0007Ali' })).collector, 'Fake Ali');
});

test('14 settlement CSV formula cells neutralised, numeric cells stay numeric', () => {
  const csv = settlementCsv([settle({ note: '=2+2', collectorName: '+Fake', preparedBy: '@x' })]);
  assert.match(csv, /'\+Fake/);
  assert.match(csv, /'@x/);
  assert.match(csv, /'=2\+2/);
  assert.match(csv, /,100000,80000,5000,15000,15000,0,balanced,/);
});

test('15 settlement HTML escapes single quotes; malformed figures are not checkable', () => {
  const html = settlementHtml([settle({ signedBy: "Fake'O", signedDate: '2026-12-18' })]);
  assert.equal(html.includes("Fake'O"), false);
  assert.match(html, /Fake&#39;O/);
  assert.equal(settlementDifferenceLabel({ status: 'shortfall', differenceCents: true }), 'Not checkable');
  assert.equal(settlementDifferenceLabel({ status: 'weird', differenceCents: 500 }), 'Not checkable');
  assert.equal(formatSettlementCents(2 ** 60), '—');
});

test('16 settlement verify: negative/boolean/hex sources unchecked, Urdu source matched; signing guards', () => {
  const v = verifySettlement(settle(), { collected: -5, handedOver: true, pending: '0x10', cashInHand: '۱۵۰' });
  assert.deepEqual(v.results.map((r) => r.result), ['unchecked', 'unchecked', 'unchecked', 'matched']);
  const signed = signSettlement([settle()], 's1', {}, '2026-12-18');
  assert.equal(signed[0].signedBy, '');
  const signed2 = signSettlement([settle()], 's1', 'Fake Signer', '۲۰۲۶-۱۲-۱۸');
  assert.equal(signed2[0].signedDate, '2026-12-18');
});

test('17 target amounts: Urdu digits and proper commas read, overflow refused', () => {
  assert.equal(normalizeCollectorMonthlyTarget(target({ targetAmount: '۵۰۰۰۰' })).targetAmount, 50000);
  assert.equal(normalizeCollectorMonthlyTarget(target({ targetAmount: '50,000' })).targetAmount, 50000);
  assert.equal(normalizeCollectorMonthlyTarget(target({ achievedAmount: '۴۰۰۰۰' })).achievedAmount, 40000);
  assert.equal(normalizeCollectorMonthlyTarget(target({ targetAmount: '99999999999999999999' })), null);
});

test('18 target month: Urdu digits read and stored folded, year 0000 refused', () => {
  assert.equal(validCollectorMonthlyTargetMonth('۲۰۲۶-۱۲'), true);
  assert.equal(validCollectorMonthlyTargetMonth('0000-12'), false);
  assert.equal(normalizeCollectorMonthlyTarget(target({ month: '۲۰۲۶-۱۲' })).month, '2026-12');
});

test('19 target achieved blank spaces mean not yet entered; duplicate collector-month folds spaces', () => {
  assert.equal(normalizeCollectorMonthlyTarget(target({ achievedAmount: '  ' })).achievedAmount, null);
  const rows = normalizeCollectorMonthlyTargetList([target(), target({ id: 't2', collector: 'Fake  Ali' })]);
  assert.equal(rows.length, 1);
});

test('20 target CSV formula neutralised and control characters cleaned', () => {
  const csv = collectorMonthlyTargetCsv([target({ target: '=2+2', collector: 'Fake\u0007Ali' })]);
  assert.match(csv, /"'=2\+2"/);
  assert.equal(csv.includes('\u0007'), false);
  assert.match(csv, /"Fake Ali"/);
});
