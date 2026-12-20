// Add Customer deposit notes/slips/topup re-audit JS batch pins
// (pattern-fake data only). 20 verified fixes: fullwidth folding,
// date bounds, placeholder refusal, bidi/zero-width/fullwidth
// identity, kind canonicalisation, getter guards, safe-integer
// money. No CSS, no i18n, no real data.
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  validDepositNoteDate, validDepositNotePeriod, normalizeDepositNote,
  normalizeDepositNoteList, findDepositNote, notesForDeposit,
  depositNoteKindLabel, depositNoteHtml, depositBalance, depositBalanceText,
} from '../deposit-notes.js';
import {
  validDepositSlipDate, validDepositSlipMonth, normalizeDepositSlip,
  normalizeDepositSlipList, addDepositSlip, findDepositSlip,
  depositSlipsForMonth, verifyAgainstDepositedTotal,
} from '../deposit-slips.js';
import {
  validDepositTopUpDate, normalizeDepositTopUp, normalizeDepositTopUpList,
  findDepositTopUp, removeDepositTopUp, depositTopUpsForDeposit,
  depositRegisterBalance, depositWithTopUpsBalance, formatDepositTopUpAmount,
} from '../deposit-topup.js';

const note = { id: 'DN-FAKE-1', depositId: 'DEP-FAKE-1', customerId: 'CUST-FAKE-1', customerName: 'Pattern A', kind: 'interest', period: '2026-01', basis: 'Pattern basis', amountCents: 5000, noteDate: '2026-01-05' };
const slip = { id: 'DS-FAKE-1', date: '2026-01-05', amount: 45000, slipNumber: 'SLIP-FAKE-101', collector: 'Pattern Collector', coveredDates: ['2026-01-02', '2026-01-03'] };
const top = { id: 'DT-FAKE-1', depositRef: 'DEP-FAKE-1', customer: 'Pattern A', amountAdded: 1000, date: '2026-01-05', reason: 'Pattern reason', source: 'cash' };
const getterRow = (good) => { const o = { ...good }; Object.defineProperty(o, 'id', { get() { throw new Error('fake getter'); } }); return o; };

test('1 note fullwidth date/period/amount fold', () => {
  assert.equal(validDepositNoteDate('２０２６-０１-０５'), true);
  assert.equal(validDepositNotePeriod('２０２６-０１'), true);
  assert.equal(normalizeDepositNote({ ...note, amountCents: undefined, amount: '５０' }).amountCents, 5000);
  assert.equal(normalizeDepositNote({ ...note, amountCents: '５０００' }).amountCents, 5000);
});
test('2 note date/period outside 2000-2099 refused', () => {
  assert.equal(validDepositNoteDate('1999-12-31'), false);
  assert.equal(validDepositNoteDate('2100-01-01'), false);
  assert.equal(validDepositNotePeriod('1999-01'), false);
  assert.equal(normalizeDepositNote({ ...note, noteDate: '1999-01-05', period: '' }), null);
  assert.equal(normalizeDepositNote({ ...note, period: '2100-01' }), null);
});
test('3 note placeholder id/deposit/customer/basis/superseded refused, name cleaned', () => {
  assert.equal(normalizeDepositNote({ ...note, id: '-' }), null);
  assert.equal(normalizeDepositNote({ ...note, depositId: 'N/A' }), null);
  assert.equal(normalizeDepositNote({ ...note, customerId: 'unknown' }), null);
  assert.equal(normalizeDepositNote({ ...note, basis: 'null' }), null);
  assert.equal(normalizeDepositNote({ ...note, supersededBy: '-', supersededDate: '2026-01-06' }), null);
  assert.equal(normalizeDepositNote({ ...note, customerName: 'N/A' }).customerName, '');
  assert.ok(depositNoteHtml({ ...note, customerName: 'unknown' }).includes('CUST-FAKE-1'));
});
test('4 note zero-width/control identity dedupe+find', () => {
  const a = normalizeDepositNote({ ...note, id: 'DN\u200b-FAKE-1', depositId: 'DEP\u0001-FAKE-1' });
  const list = normalizeDepositNoteList([note, { ...note, id: 'DN\u200b-FAKE-1' }]);
  assert.equal(a.id, 'DN-FAKE-1');
  assert.equal(a.depositId, 'DEP-FAKE-1');
  assert.equal(list.length, 1);
  assert.notEqual(findDepositNote(list, 'DN\u200b-FAKE-1'), null);
  assert.equal(notesForDeposit(list, 'DEP\u200b-FAKE-1').length, 1);
});
test('5 note kind camel/hyphen/space/zero-width canonical', () => {
  assert.equal(normalizeDepositNote({ ...note, kind: 'partialReturn' }).kind, 'partial_return');
  assert.equal(normalizeDepositNote({ ...note, kind: 'partial-return' }).kind, 'partial_return');
  assert.equal(normalizeDepositNote({ ...note, kind: 'Partial Return' }).kind, 'partial_return');
  assert.equal(normalizeDepositNote({ ...note, kind: 'inter\u200best' }).kind, 'interest');
  assert.equal(depositNoteKindLabel('partialReturn'), 'Partial return');
});
test('6 note getter-throw row no crash', () => {
  assert.equal(normalizeDepositNoteList([getterRow(note), { ...note, id: 'DN-FAKE-2' }]).length, 1);
  assert.equal(normalizeDepositNote(getterRow(note)), null);
});
test('7 note balance unsafe opening/inconsistent forged states nothing', () => {
  assert.equal(depositBalance([note], 'DEP-FAKE-1', 9007199254740993), null);
  assert.ok(depositBalanceText({ openingCents: 100000, notesCents: 5000, balanceCents: 999999, activeCount: 1, supersededCount: 0 }).startsWith('Balance not stated'));
  assert.ok(depositBalanceText({ openingCents: 100000, notesCents: 5000, balanceCents: 105000, activeCount: 1, supersededCount: 0 }).includes('1050.00'));
});
test('8 slip fullwidth date/month/covered fold', () => {
  assert.equal(validDepositSlipDate('２０２６-０１-０５'), '2026-01-05');
  assert.equal(validDepositSlipMonth('２０２６-０１'), '2026-01');
  assert.equal(normalizeDepositSlip({ ...slip, coveredDates: ['２０２６-０１-０２', '2026-01-02'] }).coveredDates.length, 1);
});
test('9 slip date/month outside 2000-2099 refused', () => {
  assert.equal(validDepositSlipDate('1999-12-31'), null);
  assert.equal(validDepositSlipDate('2100-01-01'), null);
  assert.equal(validDepositSlipMonth('1999-01'), null);
  assert.equal(normalizeDepositSlip({ ...slip, date: '1999-01-05', coveredDates: ['1999-01-02'] }), null);
  assert.equal(depositSlipsForMonth([slip], '2100-01').length, 0);
});
test('10 slip placeholder id/number/collector refused, bank/reuse cleaned', () => {
  assert.equal(normalizeDepositSlip({ ...slip, id: '-' }), null);
  assert.equal(normalizeDepositSlip({ ...slip, slipNumber: 'N/A' }), null);
  assert.equal(normalizeDepositSlip({ ...slip, collector: 'unknown' }), null);
  assert.equal(normalizeDepositSlip({ ...slip, bank: 'null', reuseExplanation: 'unknown' }).bank, '');
  assert.equal(normalizeDepositSlipList([slip, { ...slip, id: 'DS-FAKE-2', reuseExplanation: 'unknown' }]).length, 1);
});
test('11 slip bidi/zero-width/fullwidth identity+number reuse', () => {
  const a = normalizeDepositSlip({ ...slip, id: 'DS\u200b-FAKE-1', slipNumber: 'ＳＬＩＰ-FAKE-101' });
  const list = normalizeDepositSlipList([slip, { ...slip, id: 'ＤＳ-FAKE-1', slipNumber: 'SLIP-FAKE-102' }]);
  assert.equal(a.id, 'DS-FAKE-1');
  assert.equal(a.slipNumber, 'SLIP-FAKE-101');
  assert.equal(list.length, 1);
  assert.equal(addDepositSlip([slip], { ...slip, id: 'DS-FAKE-2', slipNumber: 'ＳＬＩＰ－ＦＡＫＥ－１０１' }).length, 1);
  assert.notEqual(findDepositSlip([slip], 'DS\u200b-FAKE-1'), null);
});
test('12 slip getter-throw row no crash', () => {
  assert.equal(normalizeDepositSlipList([getterRow(slip), { ...slip, id: 'DS-FAKE-2', slipNumber: 'SLIP-FAKE-102' }]).length, 1);
  assert.equal(normalizeDepositSlip(getterRow(slip)), null);
});
test('13 slip verify unsafe/negative deposited refused', () => {
  assert.equal(verifyAgainstDepositedTotal([slip], '2026-01', 9007199254740993), null);
  assert.equal(verifyAgainstDepositedTotal([slip], '2026-01', -100), null);
  assert.equal(verifyAgainstDepositedTotal([slip], '2026-01', 4500000).agrees, true);
});
test('14 slip unsafe cents refused', () => {
  assert.equal(normalizeDepositSlip({ ...slip, amount: undefined, amountCents: 9007199254740993 }), null);
  assert.equal(normalizeDepositSlip({ ...slip, amount: 1e20 }), null);
});
test('15 topup fullwidth date+amount fold', () => {
  assert.equal(validDepositTopUpDate('２０２６-０１-０５'), true);
  assert.equal(normalizeDepositTopUp({ ...top, amountAdded: '１，０００' }).amountAddedCents, 100000);
  assert.equal(normalizeDepositTopUp({ ...top, amountAdded: undefined, amountAddedCents: '１０００００' }).amountAddedCents, 100000);
});
test('16 topup date outside 2000-2099 refused', () => {
  assert.equal(validDepositTopUpDate('1999-12-31'), false);
  assert.equal(validDepositTopUpDate('2100-01-01'), false);
  assert.equal(normalizeDepositTopUp({ ...top, date: '1999-01-05' }), null);
});
test('17 topup placeholder id/ref/reason/source refused, customer cleaned', () => {
  assert.equal(normalizeDepositTopUp({ ...top, id: '-' }), null);
  assert.equal(normalizeDepositTopUp({ ...top, depositRef: 'N/A' }), null);
  assert.equal(normalizeDepositTopUp({ ...top, reason: 'unknown' }), null);
  assert.equal(normalizeDepositTopUp({ ...top, source: 'null' }), null);
  assert.equal(normalizeDepositTopUp({ ...top, customer: 'N/A' }).customer, '');
});
test('18 topup bidi/zero-width/fullwidth identity dedupe+find+remove', () => {
  const a = normalizeDepositTopUp({ ...top, id: 'DT\u200b-FAKE-1', depositRef: 'ＤＥＰ-FAKE-1' });
  const list = normalizeDepositTopUpList([top, { ...top, id: 'ＤＴ-FAKE-1' }]);
  assert.equal(a.id, 'DT-FAKE-1');
  assert.equal(a.depositRef, 'DEP-FAKE-1');
  assert.equal(list.length, 1);
  assert.notEqual(findDepositTopUp(list, 'DT\u200b-FAKE-1'), null);
  assert.equal(removeDepositTopUp(list, 'DT\u200b-FAKE-1').length, 0);
  assert.equal(depositTopUpsForDeposit(list, 'DEP\u200b-FAKE-1').length, 1);
});
test('19 topup getter-throw row no crash', () => {
  assert.equal(normalizeDepositTopUpList([getterRow(top), { ...top, id: 'DT-FAKE-2' }]).length, 1);
  assert.equal(normalizeDepositTopUp(getterRow(top)), null);
});
test('20 topup balance unsafe/placeholder-ref/format unsafe refused', () => {
  assert.equal(depositRegisterBalance(9007199254740993, 0, 0), null);
  assert.equal(depositWithTopUpsBalance([top], '-', 100000, 0), null);
  assert.equal(formatDepositTopUpAmount(9007199254740993), 'not recorded');
  assert.equal(formatDepositTopUpAmount(100000), 'Rs. 1000.00');
});
