// QC re-audit batch (slot-qc-refill0154): end-of-day summary,
// reversal undo and second-connection guards. Pattern-fake only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  quickCollectEndOfDaySummary, quickCollectEndOfDaySummaryText,
  quickCollectEndOfDaySummaryHtml, formatEndOfDaySummaryAmount, isEndOfDayCashMethod,
} from '../quick-collect-end-of-day-summary.js';
import {
  quickCollectReversalUndoButtonText, quickCollectReversalUndoIsPlainPayment,
  quickCollectReversalUndoFields, QUICK_COLLECT_REVERSAL_UNDO_REASON,
} from '../quick-collect-reversal-undo.js';
import {
  secondConnectionAmountCents, secondConnectionActiveLink, secondConnectionStep,
  secondConnectionTotalCents, secondConnectionSummaryText, secondConnectionStepHtml,
} from '../quick-collect-second-connection.js';

const D = '2026-12-19';
test('1 eod: string voided/status/archived rows never count', () => {
  const s = quickCollectEndOfDaySummary([
    { date: D, amount: 100, method: 'Cash', voided: 'true' },
    { date: D, amount: 50, method: 'Cash', status: 'voided' },
    { date: D, amount: 25, method: 'Cash', archived: 'yes' },
  ], D);
  assert.equal(s.count, 0); assert.equal(s.total, 0);
});
test('2 eod: duplicate payment id counts once, placeholder id does not dedupe', () => {
  const s = quickCollectEndOfDaySummary([
    { id: 'p1', date: D, amount: 100, method: 'Cash' },
    { id: ' P1 ', date: D, amount: 100, method: 'Cash' },
    { id: '—', date: D, amount: 10, method: 'Cash' },
    { id: '—', date: D, amount: 10, method: 'Cash' },
  ], D);
  assert.equal(s.count, 3); assert.equal(s.total, 120);
});
test('3 eod: Urdu/fullwidth grouped amounts read, sub-cent never moves total', () => {
  const s = quickCollectEndOfDaySummary([
    { date: D, amount: '۱٬۵۰۰', method: 'Cash' },
    { date: D, amount: '１,０００', method: 'Cash' },
    { date: D, amount: 10.999, method: 'Cash' },
    { date: D, amount: '10.999', method: 'Cash' },
  ], D);
  assert.equal(s.total, 2500); assert.equal(s.count, 4);
});
test('4 eod: placeholder method is unrecorded, bidi stripped from names', () => {
  const s = quickCollectEndOfDaySummary([
    { date: D, amount: 100, method: '—' },
    { date: D, amount: 50, method: 'N/A' },
    { date: D, amount: 25, method: 'Jazz\u202eCash' },
  ], D);
  assert.equal(s.methods.find((m) => m.method === 'Method not recorded').total, 150);
  assert.ok(s.methods.some((m) => m.method === 'JazzCash'));
  assert.ok(!JSON.stringify(s).includes('\u202e'));
});
test('5 eod: Urdu digital names and zero-width digital, negated digital is cash', () => {
  assert.equal(isEndOfDayCashMethod('جاز کیش'), false);
  assert.equal(isEndOfDayCashMethod('Jazz\u200bCash'), false);
  assert.equal(isEndOfDayCashMethod('Cash (not online)'), true);
  assert.equal(isEndOfDayCashMethod('Non-online cash'), true);
});
test('6 eod: format rejects blank/hex/exponent, reads Urdu grouped', () => {
  assert.equal(formatEndOfDaySummaryAmount('   '), 'Not set');
  assert.equal(formatEndOfDaySummaryAmount('0x10'), 'Not set');
  assert.equal(formatEndOfDaySummaryAmount('1e3'), 'Not set');
  assert.equal(formatEndOfDaySummaryAmount('۱٬۵۰۰'), 'PKR 1,500');
});
test('7 eod: forged html merges duplicate methods, skips bad counts, null cash not zero', () => {
  const h = quickCollectEndOfDaySummaryHtml({ count: 2, total: 150, cashTotal: null, methods: [
    { method: 'JazzCash', count: 1, total: 100 },
    { method: ' jazzcash ', count: 1, total: 50 },
    { method: 'Cash', count: -1, total: 999 },
  ] });
  assert.equal((h.match(/JazzCash/g) || []).length, 1);
  assert.ok(h.includes('2 payments')); assert.ok(!h.includes('999'));
  assert.ok(h.includes('Cash in hand: Not set'));
  assert.ok(quickCollectEndOfDaySummaryText({ count: 2, total: 'garbage' }).includes('Not set'));
});
const base = { id: 'p1', amount: 1000, method: 'Cash' };
test('8 reversal: voided/archived/already-reversal never reverses again', () => {
  assert.equal(quickCollectReversalUndoFields({ ...base, voided: 'true' }, { date: D }), null);
  assert.equal(quickCollectReversalUndoFields({ ...base, reversalLink: { reversesPaymentId: 'p0' } }, { date: D }), null);
  assert.equal(quickCollectReversalUndoFields({ ...base, archived: true }, { date: D }), null);
});
test('9 reversal: placeholder id/method rejected, bidi/newline cleaned', () => {
  assert.equal(quickCollectReversalUndoFields({ ...base, id: '—' }, { date: D }), null);
  assert.equal(quickCollectReversalUndoFields({ ...base, method: 'N/A' }, { date: D }), null);
  assert.equal(quickCollectReversalUndoFields({ ...base, method: 'Cash\n\u202e' }, { date: D }).method, 'Cash');
});
test('10 second: sub-cent remaining dues offer no step, suggestion never above dues', () => {
  const links = [{ customer: 'c1', primaryConnection: 'Home', linkedConnection: 'Shop' }];
  const firstPayment = { amount: 100, method: 'Cash' };
  assert.equal(secondConnectionStep({ links, customerId: 'c1', firstPayment, remainingDuesCents: 0.5 }), null);
  assert.equal(secondConnectionStep({ links, customerId: 'c1', firstPayment, remainingDuesCents: 20000.9 })?.suggestedCents, 20000);
  assert.equal(secondConnectionStep({ links, customerId: 'c1', firstPayment, remainingDuesCents: 20000 })?.suggestedCents, 20000);
  // Sharafat 3 regression (uncounted): a damaged cleared-waada stamp
  // holds no restorable promise and never blocks a reversal; a
  // usable stamp does.
  assert.notEqual(quickCollectReversalUndoFields({ ...base, clearedWaada: { promiseDate: '2026-02-30' } }, { date: D }), null);
  assert.equal(quickCollectReversalUndoFields({ ...base, clearedWaada: { promiseDate: '2026-12-20' } }, { date: D }), null);
});
test('11 reversal: string-false flags and empty charge entries stay plain', () => {
  assert.equal(quickCollectReversalUndoIsPlainPayment({
    hasWaiver: 'false', hasWaadaStamp: 'no', ticketCharges: [null, ''], addonCharges: [undefined],
  }), true);
  assert.equal(quickCollectReversalUndoIsPlainPayment({ hasWaiver: 'true' }), false);
  assert.equal(quickCollectReversalUndoIsPlainPayment([]), false);
});
test('12 reversal: button seconds must be a real number', () => {
  assert.ok(!quickCollectReversalUndoButtonText('30').includes('(30s)'));
  assert.ok(quickCollectReversalUndoButtonText(30).includes('(30s)'));
});
test('13 reversal: placeholder reason defaults, cap never splits a surrogate', () => {
  assert.equal(quickCollectReversalUndoFields(base, { date: D, reason: '\u202e—' }).reversalLink.reason,
    QUICK_COLLECT_REVERSAL_UNDO_REASON);
  const r = quickCollectReversalUndoFields(base, { date: D, reason: 'x'.repeat(199) + '😀y' }).reversalLink.reason;
  assert.ok(r.length <= 200); assert.ok(!/[\uD800-\uDBFF]$/.test(r));
});
test('14 second: fullwidth grouped amount reads, sub-cent and unsafe rejected', () => {
  assert.equal(secondConnectionAmountCents({ amount: '１,０００' }), 100000);
  assert.equal(secondConnectionAmountCents({ amount: 10.999 }), null);
  assert.equal(secondConnectionAmountCents({ amountCents: 9007199254740993 }), null);
});
const link = { customer: 'c1', primaryConnection: 'House', linkedConnection: 'Shop', dateUnlinked: '' };
test('15 second: archived/status link inactive, placeholder unlink date still linked', () => {
  assert.equal(secondConnectionActiveLink([{ ...link, archived: 'true' }], 'c1'), null);
  assert.equal(secondConnectionActiveLink([{ ...link, status: 'unlinked' }], 'c1'), null);
  assert.equal(secondConnectionActiveLink([{ ...link, dateUnlinked: '—' }], 'c1').linkedConnection, 'Shop');
});
test('16 second: placeholder/bidi names and conflicting active links offer nothing', () => {
  assert.equal(secondConnectionActiveLink([{ ...link, linkedConnection: '—' }], 'c1'), null);
  assert.equal(secondConnectionActiveLink([{ ...link, primaryConnection: 'Ho\u202euse' }], 'c\u200b1').primaryConnection, 'House');
  assert.equal(secondConnectionActiveLink([link, { ...link, linkedConnection: 'Office' }], 'c1'), null);
});
test('17 second: voided first payment, placeholder method, unsafe dues', () => {
  assert.equal(secondConnectionStep({ links: [link], customerId: 'c1',
    firstPayment: { amountCents: 10000, method: 'Cash', voided: true }, remainingDuesCents: 5000 }), null);
  assert.equal(secondConnectionStep({ links: [link], customerId: 'c1',
    firstPayment: { amountCents: 10000, method: '—' }, remainingDuesCents: 5000 }).method, '');
  assert.equal(secondConnectionStep({ links: [link], customerId: 'c1',
    firstPayment: { amountCents: 10000 }, remainingDuesCents: 1e20 }), null);
});
test('18 second: fractional or unsafe total cents are null', () => {
  assert.equal(secondConnectionTotalCents(100.5, 100), null);
  assert.equal(secondConnectionTotalCents(9007199254740991, 100), null);
  assert.equal(secondConnectionTotalCents(100, 100), 200);
});
test('19 second: forged summary names/cents never render', () => {
  assert.equal(secondConnectionSummaryText({ firstConnection: '—', secondConnection: 'Shop',
    firstPaymentCents: 10000, suggestedCents: 5000 }), '');
  assert.equal(secondConnectionSummaryText({ firstConnection: 'Ho\u202euse', secondConnection: 'Shop',
    firstPaymentCents: 10000.5, suggestedCents: 5000 }), '');
  assert.ok(!secondConnectionSummaryText({ firstConnection: 'Ho\u202euse', secondConnection: 'Shop',
    firstPaymentCents: 10000, suggestedCents: 5000 }).includes('\u202e'));
});
test('20 second: forged html fractional suggestion, placeholder method, bidi name', () => {
  assert.equal(secondConnectionStepHtml({ firstConnection: 'House', secondConnection: 'Shop',
    suggestedCents: 5000.5, method: 'Cash' }), '');
  const h = secondConnectionStepHtml({ firstConnection: 'House', secondConnection: 'Sh\u202eop',
    suggestedCents: 5000, method: '—' });
  assert.ok(!h.includes('Method:')); assert.ok(!h.includes('\u202e'));
});
