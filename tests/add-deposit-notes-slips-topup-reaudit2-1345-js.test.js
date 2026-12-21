// Add Customer deposit notes/slips/topup re-audit 2 JS batch pins
// (pattern-fake data only). 20 verified fixes: punctuated
// placeholder, tatweel/soft-hyphen, canonical identity, slash/dot
// entry dates (strict validators stay ISO), punctuated kind,
// typed amount shapes, getter/overflow guards, CSV formula,
// covered-day entry shapes, bounded timezone offsets.
// No CSS, no i18n, no real data.
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  validDepositNoteDate, validDepositNotePeriod, normalizeDepositNote,
  normalizeDepositNoteList, findDepositNote, notesForDeposit,
  notesForCustomer, upsertDepositNote, depositNoteKindLabel,
  depositBalance, depositBalanceText, depositNoteCsv,
} from '../deposit-notes.js';
import {
  validDepositSlipDate, validDepositSlipMonth, normalizeDepositSlip,
  normalizeDepositSlipList, addDepositSlip, findDepositSlip,
  depositSlipsForMonth, verifyAgainstDepositedTotal, depositSlipCsv,
} from '../deposit-slips.js';
import {
  validDepositTopUpDate, normalizeDepositTopUp, normalizeDepositTopUpList,
  findDepositTopUp, removeDepositTopUp, depositTopUpsForDeposit,
  depositTopUpsForCustomer, depositTopUpTotalCents,
  depositRegisterBalance, depositTopUpCsv,
} from '../deposit-topup.js';

const note = { id: 'DN-FAKE-1', depositId: 'DEP-FAKE-1', customerId: 'CUST-FAKE-1', customerName: 'Pattern A', kind: 'interest', period: '2026-01', basis: 'Pattern basis', amountCents: 5000, noteDate: '2026-01-05' };
const slip = { id: 'DS-FAKE-1', date: '2026-01-05', amount: 45000, slipNumber: 'SLIP-FAKE-101', collector: 'Pattern Collector', coveredDates: ['2026-01-02', '2026-01-03'] };
const top = { id: 'DT-FAKE-1', depositRef: 'DEP-FAKE-1', customer: 'Pattern A', amountAdded: 1000, date: '2026-01-05', reason: 'Pattern reason', source: 'cash' };
const getterList = (good) => { const a = [good]; Object.defineProperty(a, '0', { get() { throw new Error('fake'); } }); return a; };

test('1 notes punctuated placeholder refused, name cleaned', () => {
  assert.equal(normalizeDepositNote({ ...note, id: '(unknown)' }), null);
  assert.equal(normalizeDepositNote({ ...note, basis: 'N/A!' }), null);
  assert.equal(normalizeDepositNote({ ...note, customerName: '(unknown)' }).customerName, '');
  assert.equal(normalizeDepositNote({ ...note, supersededBy: '---', supersededDate: '2026-01-06' }), null);
});
test('2 tatweel/soft-hyphen identity all three', () => {
  assert.equal(normalizeDepositNoteList([note, { ...note, id: 'DN\u0640-FAKE-1' }]).length, 1);
  assert.equal(normalizeDepositSlip({ ...slip, id: 'DS\u00ad-FAKE-1' }).id, 'DS-FAKE-1');
  assert.equal(normalizeDepositTopUpList([top, { ...top, id: 'DT\u0640-FAKE-1' }]).length, 1);
  assert.notEqual(findDepositTopUp([top], 'DT\u00ad-FAKE-1'), null);
});
test('3 notes canonical id/deposit/customer matching, stored spelling kept', () => {
  assert.equal(normalizeDepositNoteList([note, { ...note, id: 'dn fake 1' }]).length, 1);
  assert.equal(findDepositNote([note], 'dn-fake-1').id, 'DN-FAKE-1');
  assert.equal(notesForDeposit([note], 'dep fake 1').length, 1);
  assert.equal(notesForCustomer([note], 'cust.fake.1').length, 1);
  assert.equal(upsertDepositNote([note], { ...note, id: 'DN-FAKE-2', depositId: 'dep fake 1' }).length, 1);
  assert.equal(depositBalance([note], 'dep fake 1', 100000).balanceCents, 105000);
});
test('4 notes slash/dot entry date+period, strict validator stays ISO', () => {
  assert.equal(normalizeDepositNote({ ...note, noteDate: '2026/01/05', period: '2026/01' }).noteDate, '2026-01-05');
  assert.equal(normalizeDepositNote({ ...note, noteDate: '2026.01.05', period: '2026.01' }).period, '2026-01');
  assert.equal(validDepositNoteDate('2026/01/05'), false);
  assert.equal(validDepositNotePeriod('2026/01'), false);
});
test('5 notes kind punctuated spellings canonical', () => {
  assert.equal(normalizeDepositNote({ ...note, kind: 'partial.return' }).kind, 'partial_return');
  assert.equal(normalizeDepositNote({ ...note, kind: '(interest)' }).kind, 'interest');
  assert.equal(normalizeDepositNote({ ...note, kind: 'adjustment!' }).kind, 'adjustment');
  assert.equal(depositNoteKindLabel('partial.return'), 'Partial return');
});
test('6 notes amount typed shapes', () => {
  assert.equal(normalizeDepositNote({ ...note, amountCents: undefined, amount: 'Rs. 50' }).amountCents, 5000);
  assert.equal(normalizeDepositNote({ ...note, amountCents: undefined, amount: '50/-' }).amountCents, 5000);
  assert.equal(normalizeDepositNote({ ...note, amountCents: undefined, amount: '+50.' }).amountCents, 5000);
  assert.equal(normalizeDepositNote({ ...note, amountCents: undefined, amount: '(200)' }).amountCents, -20000);
});
test('7 notes getter/overflow guards', () => {
  const forged = { notesCents: 0, balanceCents: 0, activeCount: 0, supersededCount: 0 };
  Object.defineProperty(forged, 'openingCents', { get() { throw new Error('fake'); } });
  assert.equal(normalizeDepositNoteList(getterList(note)).length, 0);
  assert.ok(depositBalanceText(forged).startsWith('Balance not stated'));
  assert.equal(depositBalance([{ ...note, amountCents: Number.MAX_SAFE_INTEGER }], 'DEP-FAKE-1', Number.MAX_SAFE_INTEGER), null);
});
test('8 CSV pipe/percent formula guarded all three', () => {
  assert.ok(depositNoteCsv([{ ...note, basis: '|2+2' }]).includes("'|2+2"));
  assert.ok(depositSlipCsv([{ ...slip, collector: '%2+2' }]).includes("'%2+2"));
  assert.ok(depositTopUpCsv([{ ...top, reason: '|2+2' }]).includes("'|2+2"));
  assert.ok(depositNoteCsv([{ ...note, basis: ' =2+2' }]).includes("'=2+2"));
});
test('9 slips punctuated placeholder refused, bank/reuse cleaned', () => {
  assert.equal(normalizeDepositSlip({ ...slip, id: '(unknown)' }), null);
  assert.equal(normalizeDepositSlip({ ...slip, slipNumber: 'N/A!' }), null);
  assert.equal(normalizeDepositSlip({ ...slip, collector: '---' }), null);
  assert.equal(normalizeDepositSlip({ ...slip, bank: '(unknown)', reuseExplanation: 'N/A!' }).bank, '');
  assert.equal(normalizeDepositSlipList([slip, { ...slip, id: 'DS-FAKE-2', reuseExplanation: '(unknown)' }]).length, 1);
});
test('10 slips canonical id matching', () => {
  assert.equal(normalizeDepositSlipList([slip, { ...slip, id: 'ds fake 1', slipNumber: 'SLIP-FAKE-102' }]).length, 1);
  assert.notEqual(findDepositSlip([slip], 'ds.fake.1'), null);
  assert.equal(addDepositSlip([slip], { ...slip, id: 'ds fake 1', slipNumber: 'SLIP-FAKE-102' }).length, 1);
});
test('11 slips slash/dot entry date+covered+month, strict stays ISO', () => {
  const a = normalizeDepositSlip({ ...slip, date: '2026/01/05', coveredDates: ['2026.01.02', '2026/01/03'] });
  assert.equal(a.date, '2026-01-05');
  assert.equal(a.coveredDates.join(), '2026-01-02,2026-01-03');
  assert.equal(depositSlipsForMonth([slip], '2026/01').length, 1);
  assert.equal(validDepositSlipDate('2026/01/05'), null);
  assert.equal(validDepositSlipMonth('2026/01'), null);
});
test('12 slips cents text shapes, plain rupees string still refused', () => {
  assert.equal(normalizeDepositSlip({ ...slip, amount: undefined, amountCents: '4,500,000' }).amountCents, 4500000);
  assert.equal(normalizeDepositSlip({ ...slip, amount: undefined, amountCents: '４５０００００' }).amountCents, 4500000);
  assert.equal(normalizeDepositSlip({ ...slip, amount: '45000' }), null);
});
test('13 slips covered future slash day refused + element getter guard', () => {
  const withGetter = ['2026-01-02'];
  Object.defineProperty(withGetter, '0', { get() { throw new Error('fake'); } });
  withGetter.push('2026-01-03');
  assert.equal(normalizeDepositSlip({ ...slip, coveredDates: ['2026-01-02', '2026/01/06'] }), null);
  assert.equal(normalizeDepositSlip({ ...slip, coveredDates: '2026-01-02' }), null);
  assert.equal(normalizeDepositSlip({ ...slip, coveredDates: withGetter }).coveredDates.join(), '2026-01-03');
});
test('14 slips getter/overflow guards', () => {
  assert.equal(normalizeDepositSlipList(getterList(slip)).length, 0);
  assert.equal(verifyAgainstDepositedTotal([
    { ...slip, amount: undefined, amountCents: Number.MAX_SAFE_INTEGER },
    { ...slip, id: 'DS-FAKE-2', slipNumber: 'SLIP-FAKE-102', amount: undefined, amountCents: Number.MAX_SAFE_INTEGER },
    { ...slip, id: 'DS-FAKE-3', slipNumber: 'SLIP-FAKE-103', amount: undefined, amountCents: Number.MAX_SAFE_INTEGER },
  ], '2026-01', 0), null);
});
test('15 topup punctuated placeholder refused, customer cleaned', () => {
  assert.equal(normalizeDepositTopUp({ ...top, id: '(unknown)' }), null);
  assert.equal(normalizeDepositTopUp({ ...top, depositRef: 'N/A!' }), null);
  assert.equal(normalizeDepositTopUp({ ...top, reason: '---' }), null);
  assert.equal(normalizeDepositTopUp({ ...top, source: '(unknown)' }), null);
  assert.equal(normalizeDepositTopUp({ ...top, customer: '(unknown)' }).customer, '');
});
test('16 topup canonical id/ref/customer search', () => {
  assert.equal(normalizeDepositTopUpList([top, { ...top, id: 'dt fake 1' }]).length, 1);
  assert.notEqual(findDepositTopUp([top], 'dt.fake.1'), null);
  assert.equal(removeDepositTopUp([top], 'dt fake 1').length, 0);
  assert.equal(depositTopUpsForDeposit([top], 'dep fake 1').length, 1);
  assert.equal(depositTopUpTotalCents([top], 'dep.fake.1'), 100000);
  assert.equal(depositTopUpsForCustomer([{ ...top, customer: 'Pattern  A' }], 'pattern a').length, 1);
});
test('17 topup slash/dot entry date, strict stays ISO', () => {
  assert.equal(normalizeDepositTopUp({ ...top, date: '2026/01/05' }).date, '2026-01-05');
  assert.equal(normalizeDepositTopUp({ ...top, date: '2026.01.05' }).date, '2026-01-05');
  assert.equal(validDepositTopUpDate('2026/01/05'), false);
});
test('18 topup amount typed shapes, accounting negative refused', () => {
  assert.equal(normalizeDepositTopUp({ ...top, amountAdded: 'Rs. 1,000' }).amountAddedCents, 100000);
  assert.equal(normalizeDepositTopUp({ ...top, amountAdded: '1000/-' }).amountAddedCents, 100000);
  assert.equal(normalizeDepositTopUp({ ...top, amountAdded: '+1000.' }).amountAddedCents, 100000);
  assert.equal(normalizeDepositTopUp({ ...top, amountAdded: '(1000)' }), null);
});
test('19 topup getter/overflow guards', () => {
  assert.equal(normalizeDepositTopUpList(getterList(top)).length, 0);
  assert.equal(depositRegisterBalance(Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER, 0), null);
});
test('20 datetime timezone-offset bound all three', () => {
  assert.equal(normalizeDepositNote({ ...note, noteDate: '2026-01-05T23:30:00+05:00' }).noteDate, '2026-01-05');
  assert.equal(normalizeDepositSlip({ ...slip, date: '2026-01-05T10:00:00+05:00' }).date, '2026-01-05');
  assert.equal(normalizeDepositTopUp({ ...top, date: '2026-01-05T10:00:00Z' }).date, '2026-01-05');
  assert.equal(normalizeDepositNote({ ...note, noteDate: '2026-01-05T10:00:00+99:00' }), null);
  assert.equal(normalizeDepositTopUp({ ...top, date: '2026-01-05T25:00:00+05:00' }), null);
});
