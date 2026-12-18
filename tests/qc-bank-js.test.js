import test from 'node:test';
import assert from 'node:assert/strict';

import {
  validCreditDate,
  normalizeBankCredit,
  normalizeBankCreditList,
  findBankCredit,
  bankCreditForPayment,
  recordBankCredit,
  matchBankCredit,
  explainBankCredit,
  bankCreditHtml,
  bankCreditCsv,
} from '../bank-credits.js';
import {
  validBankReconExceptionDate,
  normalizeBankReconException,
  normalizeBankReconExceptionList,
  recordBankReconException,
  removeBankReconException,
  findBankReconException,
  exceptionsForPeriod,
  exceptionsForMethod,
  reconcileToPeriodDifference,
  explainBankReconException,
  bankReconExceptionSummaryText,
  bankReconExceptionHtml,
  bankReconExceptionCsv,
} from '../bank-reconciliation-exception.js';

// Pattern-fake data only.
const credit = (over = {}) => ({
  id: 'BC-1', date: '2026-11-02', amount: 1500,
  reference: 'TRF-7781', candidates: ['Fake Ayesha'], ...over,
});
const exception = (over = {}) => ({
  id: 'BRE-1', date: '2026-10-05', amountCents: 50000,
  method: 'Bank transfer', linkedSlip: 'SLIP-9', ...over,
});

test('1 credit date: Urdu/Arabic digits read as typed, year 0000 refused', () => {
  assert.equal(validCreditDate('۲۰۲۶-۱۱-۰۲'), '2026-11-02');
  assert.equal(validCreditDate('٢٠٢٦-١١-٠٢'), '2026-11-02');
  assert.equal(validCreditDate('0000-01-01'), null);
  assert.equal(normalizeBankCredit(credit({ date: '۲۰۲۶-۱۱-۰۲' })).date, '2026-11-02');
});

test('2 credit amount: Urdu/grouped decimal text exact paisa; hex/exponent/bool/array/object/bad-grouping refused', () => {
  assert.equal(normalizeBankCredit(credit({ amount: '۱۵۰۰' })).amountCents, 150000);
  assert.equal(normalizeBankCredit(credit({ amount: '1,500.50' })).amountCents, 150050);
  assert.equal(normalizeBankCredit(credit({ amount: '1.005' })).amountCents, 101);
  for (const bad of ['0x10', '1e3', true, [1500], { v: 1500 }, '15,00', '1,50,0']) {
    assert.equal(normalizeBankCredit(credit({ amount: bad })), null, String(bad));
  }
});

test('3 credit amountCents: strict integer text reads; fractional/unsafe/huge refused, no fallback', () => {
  assert.equal(normalizeBankCredit(credit({ amount: undefined, amountCents: '۱۵۰٬۰۰۰'.replace('٬', ',') })).amountCents, 150000);
  assert.equal(normalizeBankCredit(credit({ amountCents: 100.5 })), null);
  assert.equal(normalizeBankCredit(credit({ amount: undefined, amountCents: 9007199254740993 })), null);
  assert.equal(normalizeBankCredit(credit({ amount: 1e20 })), null);
  assert.equal(normalizeBankCredit(credit({ amountCents: true })), null);
});

test('4 duplicate credit id space/case counted once; numeric id and lookups read as typed', () => {
  assert.equal(normalizeBankCreditList([credit(), credit({ id: ' bc-1 ', amount: 9 })]).length, 1);
  assert.equal(normalizeBankCredit(credit({ id: 123 })).id, '123');
  assert.equal(findBankCredit([credit()], ' bc-1 ').id, 'BC-1');
  assert.equal(recordBankCredit([credit()], credit({ id: 'BC-1 ' })).length, 1);
  assert.equal(matchBankCredit([credit()], ' bc-1 ', 'PAY-1', 'Fake Ayesha', '2026-11-03')[0].status, 'matched');
});

test('5 duplicate matched payment counted once; match to same payment space/case refused', () => {
  const matched = (id, pid) => credit({
    id, status: 'matched', matchedPaymentId: pid,
    matchedCustomer: 'Fake Ayesha', matchedDate: '2026-11-03',
  });
  assert.equal(normalizeBankCreditList([matched('BC-1', 'PAY-1'), matched('BC-2', ' pay-1 ')]).length, 1);
  const list = [matched('BC-1', 'PAY-1'), credit({ id: 'BC-2' })];
  assert.equal(matchBankCredit(list, 'BC-2', ' pay-1 ', 'Fake Bilal', '2026-11-04')[1].status, 'unmatched');
  assert.equal(bankCreditForPayment(list, ' PAY-1 ').id, 'BC-1');
});

test('6 credit status: case/space normalized; boolean/unknown status refused, never silently unmatched', () => {
  const row = normalizeBankCredit(credit({
    status: ' Matched ', matchedPaymentId: 'PAY-1',
    matchedCustomer: 'Fake Ayesha', matchedDate: '2026-11-03',
  }));
  assert.equal(row.status, 'matched');
  assert.equal(normalizeBankCredit(credit({ status: true })), null);
  assert.equal(normalizeBankCredit(credit({ status: ['unmatched'] })), null);
});

test('7 cross-status fields refused instead of silently dropped', () => {
  assert.equal(normalizeBankCredit(credit({ matchedCustomer: 'Fake Ayesha' })), null);
  assert.equal(normalizeBankCredit(credit({ explanationDate: '2026-11-03' })), null);
  assert.equal(normalizeBankCredit(credit({
    status: 'matched', matchedPaymentId: 'PAY-1', matchedCustomer: 'Fake Ayesha',
    matchedDate: '2026-11-03', explanation: 'Charges',
  })), null);
  assert.equal(normalizeBankCredit(credit({
    status: 'explained', explanation: 'Charges', explanationDate: '2026-11-03',
    matchedPaymentId: 'PAY-1',
  })), null);
});

test('8 match/explain date before the credit refused; Urdu-digit match date reads', () => {
  assert.equal(matchBankCredit([credit()], 'BC-1', 'PAY-1', 'Fake Ayesha', '2026-11-01')[0].status, 'unmatched');
  assert.equal(explainBankCredit([credit()], 'BC-1', 'Charges', '2026-11-01')[0].status, 'unmatched');
  assert.equal(normalizeBankCredit(credit({
    status: 'explained', explanation: 'Charges', explanationDate: '2026-11-01',
  })), null);
  assert.equal(matchBankCredit([credit()], 'BC-1', 'PAY-1', 'Fake Ayesha', '۲۰۲۶-۱۱-۰۳')[0].matchedDate, '2026-11-03');
});

test('9 candidates: case duplicate once, numeric candidate reads, single string kept', () => {
  assert.deepEqual(
    normalizeBankCredit(credit({ candidates: ['Fake Ayesha', 'fake ayesha', 123, true] })).candidates,
    ['Fake Ayesha', '123']);
  assert.deepEqual(normalizeBankCredit(credit({ candidates: 'Fake Ayesha' })).candidates, ['Fake Ayesha']);
});

test('10 reference numeric kept; damaged HTML item never throws; CSV formula/CR neutralized', () => {
  assert.equal(normalizeBankCredit(credit({ reference: 7781 })).reference, '7781');
  assert.equal(bankCreditHtml(null), '');
  assert.equal(bankCreditHtml({ id: 'BC-9' }), '');
  assert.match(bankCreditHtml(credit({ reference: "a'b" })), /a&#39;b/);
  const csv = bankCreditCsv([credit({ reference: '=2+2\rX' })]);
  assert.match(csv, /"'=2\+2\rX"/);
});

test('11 exception date: Urdu digits and spaces read, year 0000 refused', () => {
  assert.equal(validBankReconExceptionDate('۲۰۲۶-۱۰-۰۵'), true);
  assert.equal(validBankReconExceptionDate(' 2026-10-05 '), true);
  assert.equal(validBankReconExceptionDate('0000-01-01'), false);
  assert.equal(normalizeBankReconException(exception({ date: '۲۰۲۶-۱۰-۰۵' })).date, '2026-10-05');
});

test('12 exception amount: bool/hex/exponent/fractional-cents refused; Urdu/grouped exact paisa', () => {
  for (const bad of [true, '0x10', [500], { v: 500 }]) {
    assert.equal(normalizeBankReconException(exception({ amountCents: bad })), null, String(bad));
  }
  assert.equal(normalizeBankReconException(exception({ amountCents: undefined, amount: '1e3' })), null);
  assert.equal(normalizeBankReconException(exception({ amountCents: 100.9 })), null);
  assert.equal(normalizeBankReconException(exception({ amountCents: undefined, amount: '۱,۵۰۰.۵۰' })).amountCents, 150050);
  assert.equal(normalizeBankReconException(exception({ amountCents: undefined, amount: '-1.005' })).amountCents, -101);
});

test('13 period difference: strict integer cents only; Urdu/grouped reads', () => {
  const list = [exception()];
  assert.equal(reconcileToPeriodDifference(list, true), null);
  assert.equal(reconcileToPeriodDifference(list, '0x10'), null);
  assert.equal(reconcileToPeriodDifference(list, 50000.9), null);
  assert.equal(reconcileToPeriodDifference(list, '۵۰,۰۰۰').matches, true);
  assert.equal(reconcileToPeriodDifference(list, { amountCents: '50000' }).matches, true);
  assert.equal(reconcileToPeriodDifference(list, { amountCents: true }), null);
});

test('14 exception text fields: boolean/object/array never become text; numeric id/link read', () => {
  assert.equal(normalizeBankReconException(exception({ id: {} })), null);
  assert.equal(normalizeBankReconException(exception({ method: true })), null);
  assert.equal(normalizeBankReconException(exception({ method: ['Cash'] })), null);
  const row = normalizeBankReconException(exception({ id: 123, linkedSlip: 9 }));
  assert.equal(row.id, '123');
  assert.equal(row.linkedSlip, '9');
  assert.deepEqual(exceptionsForMethod([exception()], true), []);
});

test('15 duplicate exception id space/case counted once; find/remove/explain read as typed', () => {
  assert.equal(normalizeBankReconExceptionList([exception(), exception({ id: ' bre-1 ' })]).length, 1);
  assert.equal(recordBankReconException([exception()], exception({ id: 'BRE-1 ' })), null);
  assert.equal(findBankReconException([exception()], ' bre-1 ').id, 'BRE-1');
  assert.equal(removeBankReconException([exception()], ' bre-1 ').length, 0);
  assert.equal(explainBankReconException([exception()], ' bre-1 ', 'Fee', '2026-10-09')[0].status, 'explained');
});

test('16 exception status: case/space normalized; unknown/boolean refused, never silently open', () => {
  const row = normalizeBankReconException(exception({
    status: ' Explained ', explanation: 'Fee timing', explainedDate: '2026-10-09',
  }));
  assert.equal(row.status, 'explained');
  assert.equal(normalizeBankReconException(exception({ status: 'closed' })), null);
  assert.equal(normalizeBankReconException(exception({ status: true })), null);
});

test('17 explained date before the exception stays open; explain() before date unchanged', () => {
  const row = normalizeBankReconException(exception({
    status: 'explained', explanation: 'Fee', explainedDate: '2026-10-01',
  }));
  assert.equal(row.status, 'open');
  assert.equal(explainBankReconException([exception()], 'BRE-1', 'Fee', '2026-10-01')[0].status, 'open');
  assert.equal(explainBankReconException([exception()], 'BRE-1', 'Fee', '۲۰۲۶-۱۰-۰۹')[0].explainedDate, '2026-10-09');
});

test('18 period filter: Urdu-digit bounds read; damaged period yields nothing', () => {
  assert.equal(exceptionsForPeriod([exception()], { from: '۲۰۲۶-۱۰-۰۱', to: '۲۰۲۶-۱۰-۳۱' }).length, 1);
  assert.deepEqual(exceptionsForPeriod([exception()], 'junk'), []);
  assert.deepEqual(exceptionsForPeriod([exception()], null), []);
  assert.deepEqual(exceptionsForPeriod([exception()], { from: true }), []);
  assert.equal(exceptionsForPeriod([exception()], {}).length, 1);
});

test('19 money format: two decimal places, grouped', () => {
  assert.match(bankReconExceptionSummaryText([exception({ amountCents: 100050 })]), /PKR 1,000\.50/);
  assert.match(bankReconExceptionSummaryText([exception({ amountCents: -50 })]), /-PKR 0\.50/);
  assert.match(bankReconExceptionSummaryText([]), /PKR 0\.00/);
});

test('20 exception CSV formula/CR neutralized; HTML single quote escaped', () => {
  const csv = bankReconExceptionCsv([exception({ method: '=2+2\rX' })]);
  assert.match(csv, /"'=2\+2\rX"/);
  assert.match(bankReconExceptionHtml(exception({ method: "a'b" })), /a&#39;b/);
});
