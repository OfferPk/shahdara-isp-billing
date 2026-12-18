import test from 'node:test';
import assert from 'node:assert/strict';
import { excessCashExtraCents, excessCashNoteOf, excessCashNoteLineText, normalizeExcessCashNote } from '../excess-cash-note.js';
import { looseChangeSuggestions, looseChangeCreditCents, LOOSE_CHANGE_STEPS } from '../loose-change-credit.js';
import { requiresLargeCashApproval, normalizeLargeCashThresholdCents, normalizeLargeCashApproval, largeCashApprovalOf, LARGE_CASH_DEFAULT_THRESHOLD_CENTS } from '../large-cash-approval.js';
import { calculateCashInHand, cashInHandCountText, renderDashboardCashInHand } from '../dashboard-cash-in-hand.js';

test('1 excess: Urdu-digit dues/amount read as typed', () => {
  assert.equal(excessCashExtraCents('۹۰۰۰۰۰', '۹۵۰۰۰۰'), 50000);
  assert.deepEqual(normalizeExcessCashNote('advance', '۹۰۰۰۰۰', '۹۵۰۰۰۰'), { purpose: 'advance', extraCents: 50000 });
});
test('2 excess: hex/exponent/array figures are not amounts', () => {
  assert.equal(excessCashExtraCents('0x10', '0x20'), 0);
  assert.equal(excessCashExtraCents(0, '5e4'), 0);
  assert.equal(excessCashExtraCents(0, [50000]), 0);
  assert.equal(excessCashExtraCents(0, '50,000'), 0);
});
test('3 excess: fractional/overflow/negative-dues refuse, no rounding guess', () => {
  assert.equal(excessCashExtraCents(0, 500.6), 0);
  assert.equal(excessCashExtraCents(0, 1e20), 0);
  assert.equal(excessCashExtraCents(-50000, 50000), 0);
});
test('4 excess note reader: boolean/hex/array extra refuse, Urdu extra works', () => {
  assert.equal(excessCashNoteOf({ excessCashNote: { purpose: 'advance', extraCents: true } }), null);
  assert.equal(excessCashNoteOf({ excessCashNote: { purpose: 'advance', extraCents: '0x10' } }), null);
  assert.equal(excessCashNoteOf({ excessCashNote: { purpose: 'advance', extraCents: [500] } }), null);
  assert.deepEqual(excessCashNoteOf({ excessCashNote: { purpose: 'advance', extraCents: '۵۰۰۰۰' } }), { purpose: 'advance', extraCents: 50000 });
});
test('5 excess line: null labels and non-function formatter never throw', () => {
  assert.equal(excessCashNoteLineText({ purpose: 'advance', extraCents: 50000 }, null), 'Extra PKR 500 as advance');
  assert.equal(excessCashNoteLineText({ purpose: 'advance', extraCents: 50000 }, {}, 'x'), 'Extra PKR 500 as advance');
  assert.equal(excessCashNoteLineText({ purpose: 'advance', extraCents: 50000 }, { extra: 42 }), 'Extra PKR 500 as advance');
});
test('6 loose change: Urdu-digit owed amount works', () => {
  assert.deepEqual(looseChangeSuggestions('۲۸۷۰'), [{ tendered: 2900, change: 30 }, { tendered: 3000, change: 130 }]);
});
test('7 loose change: boolean/hex/exponent/array owed refuse', () => {
  assert.deepEqual(looseChangeSuggestions(true), []);
  assert.deepEqual(looseChangeSuggestions('0xB36'), []);
  assert.deepEqual(looseChangeSuggestions('2.87e3'), []);
  assert.deepEqual(looseChangeSuggestions([2870]), []);
});
test('8 loose change: overflow refuses, paisa fraction exact', () => {
  assert.deepEqual(looseChangeSuggestions(1e20), []);
  assert.deepEqual(looseChangeSuggestions('2870.005'), [{ tendered: 2900, change: 29.99 }, { tendered: 3000, change: 129.99 }]);
});
test('9 loose credit: Urdu cents work, boolean/hex/array refuse', () => {
  assert.equal(looseChangeCreditCents({ unappliedCreditCents: '۱۳۰۰۰' }), 13000);
  assert.equal(looseChangeCreditCents({ unappliedCreditCents: true }), 0);
  assert.equal(looseChangeCreditCents({ unappliedCreditCents: '0x10' }), 0);
  assert.equal(looseChangeCreditCents({ unappliedCreditCents: [13000] }), 0);
});
test('10 loose credit: fractional/overflow cents refuse; steps frozen', () => {
  assert.equal(looseChangeCreditCents({ unappliedCreditCents: 130.6 }), 0);
  assert.equal(looseChangeCreditCents({ unappliedCreditCents: 1e20 }), 0);
  assert.equal(Object.isFrozen(LOOSE_CHANGE_STEPS), true);
});
test('11 large cash: Urdu-digit amount and threshold work', () => {
  assert.equal(requiresLargeCashApproval(true, '۲۰۰۰۰۰۰', '۱۰۰۰۰۰۰'), true);
  assert.equal(normalizeLargeCashThresholdCents('۵۰۰۰۰۰'), 500000);
});
test('12 large cash: hex/exponent/array amount never triggers or clears', () => {
  assert.equal(requiresLargeCashApproval(true, '0x200000', 1000000), false);
  assert.equal(requiresLargeCashApproval(true, '2e6', 1000000), false);
  assert.equal(requiresLargeCashApproval(true, [2000000], 1000000), false);
});
test('13 large cash: fractional/hex/overflow threshold falls to default', () => {
  assert.equal(normalizeLargeCashThresholdCents(100.6), LARGE_CASH_DEFAULT_THRESHOLD_CENTS);
  assert.equal(normalizeLargeCashThresholdCents('0x10'), LARGE_CASH_DEFAULT_THRESHOLD_CENTS);
  assert.equal(normalizeLargeCashThresholdCents(1e20), LARGE_CASH_DEFAULT_THRESHOLD_CENTS);
});
test('14 large cash: fractional/negative amount cents never trigger approval', () => {
  assert.equal(requiresLargeCashApproval(true, 1000000.6, 1000000), false);
  assert.equal(requiresLargeCashApproval(true, -2000000, 1000000), false);
  assert.deepEqual(normalizeLargeCashApproval({ by: 'AB' }, {}), { by: 'AB' });
});
test('15 large cash: non-string approver refuses, control chars cleaned', () => {
  assert.equal(largeCashApprovalOf({ largeCashApproval: { by: { x: 1 } } }), null);
  assert.equal(largeCashApprovalOf({ largeCashApproval: { by: true } }), null);
  assert.equal(largeCashApprovalOf({ largeCashApproval: { by: 123 } }), null);
  assert.deepEqual(largeCashApprovalOf({ largeCashApproval: { by: 'A\tB\u0007C' } }), { by: 'A B C' });
});
const REF = new Date(2026, 11, 18);
function cashState(date, amount = 700) {
  return { customers: [{ id: 'c1', bills: [{ month: '2026-12', payments: [{ date, amount, method: 'Cash' }] }] }], billing: [] };
}
test('16 dashboard cash: Urdu-digit payment date counts', () => {
  const summary = calculateCashInHand(cashState('۲۰۲۶-۱۲-۱۰'), REF, null);
  assert.equal(summary.amountCents, 70000);
  assert.equal(summary.count, 1);
});
test('17 dashboard cash: impossible calendar dates never count', () => {
  for (const date of ['2026-13-10', '2026-12-45', '2026-02-30', '0000-12-10', '2026-00-10']) {
    assert.equal(calculateCashInHand(cashState(date), REF, null).count, 0, date);
  }
});
test('18 dashboard cash: damaged non-array containers never throw', () => {
  assert.equal(calculateCashInHand({ customers: [{ bills: {} }] }, REF, null).count, 0);
  assert.equal(calculateCashInHand({ customers: [{ bills: [{ payments: {} }] }] }, REF, null).count, 0);
  assert.equal(calculateCashInHand({ customers: [], billing: {} }, REF, null).count, 0);
  assert.equal(calculateCashInHand(null, REF, null).count, 0);
});
test('19 dashboard cash: count text guards boolean/fractional/negative/string', () => {
  assert.match(cashInHandCountText({ count: true }), /^0 /);
  assert.match(cashInHandCountText({ count: 2.6 }), /^0 /);
  assert.match(cashInHandCountText({ count: -3 }), /^0 /);
  assert.match(cashInHandCountText({ count: '3' }), /^0 /);
  assert.match(cashInHandCountText({ count: 1 }), /^1 /);
});
test('20 dashboard cash: render guards hex/NaN/negative amount and count', () => {
  const els = {};
  const doc = { getElementById: (id) => (els[id] ??= { textContent: '', hidden: false }) };
  renderDashboardCashInHand(doc, { amountCents: '0x10', count: '2' });
  assert.doesNotMatch(els.cihCashTotal.textContent, /0\.16/);
  assert.match(els.cihCashLine.textContent, /^0 /);
  assert.equal(els.cihCashEmpty.hidden, false);
  renderDashboardCashInHand(doc, { amountCents: NaN, count: -1 });
  assert.match(els.cihCashLine.textContent, /^0 /);
  renderDashboardCashInHand(doc, { amountCents: 70000, count: 1 });
  assert.match(els.cihCashTotal.textContent, /700/);
  assert.equal(els.cihCashEmpty.hidden, true);
});
