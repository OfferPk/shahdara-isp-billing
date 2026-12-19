// Customers history inline entries JS batch — probe-first pins.
// Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  historyAdjustmentsInlineIsAdjustment, historyAdjustmentsInlineDelta,
  historyAdjustmentsInlineIsCorrection, historyAdjustmentsInlineLines,
  historyAdjustmentsInlineSummaryText, formatAdjustmentsInlineAmount,
  historyAdjustmentsInlineLineText,
} from '../history-adjustments-inline.js';
import {
  historyCreditInlineIsApplication, historyCreditInlineLines,
  historyCreditInlineRemainingCents, historyCreditInlineSummaryText,
  formatCreditInlineAmount, historyCreditInlineLineText,
} from '../history-credit-inline.js';
import {
  historyRefundsInlineIsRefund, historyRefundsInlineEntries,
  historyRefundsInlineSummaryText, historyRefundsInlineHtml,
  formatRefundsInlineAmount, historyRefundsInlineLineText,
} from '../history-refunds-inline.js';

const CUST = 'CUST-1';
const BIDI = '‮';

test('1 adjustments figures: hex/exponent/array/object invent nothing, Urdu digits are real', () => {
  for (const bad of ['0x10', '1e5', [20000], { valueOf: () => 20000 }, '20,000']) {
    assert.equal(historyAdjustmentsInlineIsAdjustment({ type: 'adjustment', amountCents: bad }), false, String(bad));
    assert.equal(formatAdjustmentsInlineAmount(bad), 'PKR 0');
  }
  assert.equal(historyAdjustmentsInlineDelta({ type: 'adjustment', amountCents: '۲۰۰۰۰' }), -20000);
  assert.equal(formatAdjustmentsInlineAmount('150000'), 'PKR 1,500');
});

test('2 adjustments type: non-string or bidi type is not an adjustment', () => {
  assert.equal(historyAdjustmentsInlineIsAdjustment({ type: ['adjustment'], amountCents: 20000 }), false);
  assert.equal(historyAdjustmentsInlineIsAdjustment({ type: { toString: () => 'adjustment' }, amountCents: 20000 }), false);
  assert.equal(historyAdjustmentsInlineIsAdjustment({ type: `adjustment${BIDI}`, amountCents: 20000 }), false);
  assert.equal(historyAdjustmentsInlineIsAdjustment({ type: 'Adjustment', amountCents: 20000 }), true);
});

test('3 adjustments correction customer: spaced/bidi/array customer id refused', () => {
  const base = { id: 'CORR-1', originalAmountCents: 100000, correctedAmountCents: 80000, date: '2026-09-10' };
  assert.equal(historyAdjustmentsInlineIsCorrection({ ...base, customerId: 'CUST 1' }, 'CUST 1'), false);
  assert.equal(historyAdjustmentsInlineIsCorrection({ ...base, customerId: `CUST-1${BIDI}` }, CUST), false);
  assert.equal(historyAdjustmentsInlineIsCorrection({ ...base, customerId: [CUST] }, CUST), false);
  assert.equal(historyAdjustmentsInlineIsCorrection({ ...base, customerId: 'cust-1' }, CUST), true);
});

test('4 adjustments text: object reason/approver/note never prints, bidi stripped', () => {
  const lines = historyAdjustmentsInlineLines({
    customerId: CUST,
    entries: [{ type: 'adjustment', amountCents: 20000, date: '2026-09-10', note: { x: 1 }, ref: 'ADJ-1', runningBalanceCents: 0 }],
    corrections: [{ id: 'CORR-1', customerId: CUST, originalAmountCents: 100000, correctedAmountCents: 80000, date: '2026-09-10', reason: ['Wrong'], approver: { x: 1 } }],
  });
  assert.equal(lines.length, 1);
  assert.equal(lines[0].reason, '');
  assert.equal(lines[0].approver, '');
  const lines2 = historyAdjustmentsInlineLines({
    customerId: CUST, entries: [],
    corrections: [{ id: 'CORR-2', customerId: CUST, originalAmountCents: 100000, correctedAmountCents: 80000, date: '2026-09-10', reason: `Wrong${BIDI} package`, approver: `Op${BIDI}erator` }],
  });
  assert.equal(lines2[0].reason, 'Wrong package');
  assert.equal(lines2[0].approver, 'Operator');
});

test('5 adjustments dates: calendar-impossible date is not recorded and never matches', () => {
  const lines = historyAdjustmentsInlineLines({
    customerId: CUST,
    entries: [{ type: 'adjustment', amountCents: 20000, date: '2026-02-31', note: 'n', ref: 'ADJ-1', runningBalanceCents: 0 }],
    corrections: [{ id: 'CORR-1', customerId: CUST, originalAmountCents: 100000, correctedAmountCents: 80000, date: '2026-02-31', reason: 'r', approver: 'a' }],
  });
  assert.equal(lines.length, 2);
  assert.ok(lines.every((l) => l.date === ''));
  const leap = historyAdjustmentsInlineLines({
    customerId: CUST, entries: [{ type: 'adjustment', amountCents: 100, date: '2024-02-29', ref: 'ADJ-2', runningBalanceCents: 0 }], corrections: [],
  });
  assert.equal(leap[0].date, '2024-02-29');
});

test('6 adjustments duplicate correction id counted once', () => {
  const corr = { id: 'CORR-1', customerId: CUST, originalAmountCents: 100000, correctedAmountCents: 80000, date: '2026-09-10', reason: 'r' };
  const lines = historyAdjustmentsInlineLines({ customerId: CUST, entries: [], corrections: [corr, { ...corr }] });
  assert.equal(lines.length, 1);
});

test('7 adjustments shown: one shown row with a duplicated ref shows one line', () => {
  const mk = (amt) => ({ type: 'adjustment', amountCents: amt, date: '2026-09-10', ref: 'ADJ-1', runningBalanceCents: 0 });
  const all = [mk(10000), mk(20000)];
  const summary = historyAdjustmentsInlineSummaryText([all[0]], all, [], CUST);
  assert.match(summary, /^1 adjustment · PKR 100 adjusted/);
  assert.match(summary, /Full history: 2 adjustments/);
});

test('8 credit figures: hex/exponent/array invent nothing, Urdu digits are real', () => {
  const base = { customerId: CUST, creditEntryId: 'CR-1', billId: 'BILL-OCT' };
  for (const bad of ['0x10', '1e5', [50000], { valueOf: () => 50000 }]) {
    assert.equal(historyCreditInlineIsApplication({ ...base, amountCents: bad }, CUST), false);
    assert.equal(formatCreditInlineAmount(bad), 'PKR 0');
  }
  assert.equal(historyCreditInlineIsApplication({ ...base, amountCents: '۵۰۰۰۰' }, CUST), true);
});

test('9 credit tokens: spaced/bidi/array ids refused, forged shown ref hides line', () => {
  const base = { customerId: CUST, creditEntryId: 'CR-1', billId: 'BILL-OCT', amountCents: 50000, date: '2026-10-05', id: 'APP-1' };
  assert.equal(historyCreditInlineIsApplication({ ...base, creditEntryId: 'CR 1' }, CUST), false);
  assert.equal(historyCreditInlineIsApplication({ ...base, billId: `BILL-OCT${BIDI}` }, CUST), false);
  assert.equal(historyCreditInlineIsApplication({ ...base, customerId: [CUST] }, CUST), false);
  const shown = [{ type: 'credit', ref: 'CR 1', date: '2026-10-01', runningBalanceCents: 0 }];
  const summary = historyCreditInlineSummaryText(shown, shown, [base], [{ id: 'CR-1', amountCents: 50000 }], CUST);
  assert.equal(summary, 'No credit applied');
});

test('10 credit duplicate application id applied once', () => {
  const app = { id: 'APP-1', customerId: CUST, creditEntryId: 'CR-1', billId: 'BILL-OCT', amountCents: 30000, date: '2026-10-05' };
  const lines = historyCreditInlineLines({ customerId: CUST, entries: [], applications: [app, { ...app }], creditEntries: [{ id: 'CR-1', amountCents: 100000 }] });
  assert.equal(lines.length, 1);
  assert.equal(lines[0].remainingCents, 70000);
});

test('11 credit entry: forged entry id or figure gives no remaining, never guessed', () => {
  const app = { id: 'APP-1', customerId: CUST, creditEntryId: 'CR-1', billId: 'BILL-OCT', amountCents: 30000, date: '2026-10-05' };
  for (const entry of [{ id: 'CR 1', amountCents: 100000 }, { id: `CR-1${BIDI}`, amountCents: 100000 }, { id: 'CR-1', amountCents: '0x186a0' }, { id: ['CR-1'], amountCents: 100000 }]) {
    const lines = historyCreditInlineLines({ customerId: CUST, entries: [], applications: [app], creditEntries: [entry] });
    assert.equal(lines[0].remainingCents, null, JSON.stringify(entry));
  }
});

test('12 credit text: object bill label/note never prints, bidi stripped', () => {
  const lines = historyCreditInlineLines({
    customerId: CUST, entries: [], creditEntries: [],
    applications: [{ id: 'APP-1', customerId: CUST, creditEntryId: 'CR-1', billId: 'BILL-OCT', billLabel: { x: 1 }, note: ['n'], amountCents: 30000, date: '2026-10-05' }],
  });
  assert.equal(lines[0].bill, 'BILL-OCT');
  assert.equal(lines[0].note, '');
  const lines2 = historyCreditInlineLines({
    customerId: CUST, entries: [], creditEntries: [],
    applications: [{ id: 'APP-2', customerId: CUST, creditEntryId: 'CR-1', billId: 'BILL-OCT', billLabel: `Oct${BIDI}ober 2026`, amountCents: 30000, date: '2026-10-05' }],
  });
  assert.equal(lines2[0].bill, 'October 2026');
});

test('13 credit dates: calendar-impossible date is not recorded, sorts last', () => {
  const mk = (id, date) => ({ id, customerId: CUST, creditEntryId: 'CR-1', billId: 'BILL-OCT', amountCents: 10000, date });
  const lines = historyCreditInlineLines({ customerId: CUST, entries: [], applications: [mk('APP-1', '2026-02-31'), mk('APP-2', '2026-03-01')], creditEntries: [] });
  assert.equal(lines[0].applicationId, 'APP-2');
  assert.equal(lines[1].date, '');
});

test('14 credit remaining: over-applied credit never shows negative remaining', () => {
  const lines = historyCreditInlineLines({
    customerId: CUST, entries: [], creditEntries: [{ id: 'CR-1', amountCents: 20000 }],
    applications: [{ id: 'APP-1', customerId: CUST, creditEntryId: 'CR-1', billId: 'BILL-OCT', amountCents: 50000, date: '2026-10-05' }],
  });
  assert.equal(lines[0].remainingCents, 0);
  assert.equal(historyCreditInlineRemainingCents([{ creditEntryId: 'CR-1', remainingCents: -30000 }]), 0);
});

test('15 refunds figures: hex/exponent/array invent nothing, Urdu digits are real', () => {
  for (const bad of ['0x10', '1e5', [50000], { valueOf: () => 50000 }]) {
    assert.equal(historyRefundsInlineIsRefund({ type: 'refund', amountCents: bad }), false);
    assert.equal(formatRefundsInlineAmount(bad), 'PKR 0');
  }
  assert.equal(historyRefundsInlineIsRefund({ type: 'refund', amountCents: '۵۰۰۰۰' }), true);
});

test('16 refunds type: non-string or bidi type is not a refund', () => {
  assert.equal(historyRefundsInlineIsRefund({ type: ['refund'], amountCents: 50000 }), false);
  assert.equal(historyRefundsInlineIsRefund({ type: `refund${BIDI}`, amountCents: 50000 }), false);
  assert.equal(historyRefundsInlineIsRefund({ type: 'Refund', amountCents: 50000 }), true);
});

test('17 refunds text/date: impossible date not recorded, object reason/method never prints', () => {
  const lines = historyRefundsInlineEntries([
    { type: 'refund', amountCents: 50000, date: '2026-04-31', note: { x: 1 }, method: ['cash'], runningBalanceCents: 100000 },
    { type: 'refund', amountCents: 10000, date: '2026-05-01', note: `over${BIDI}payment`, method: 'cash', runningBalanceCents: 110000 },
  ]);
  assert.equal(lines[0].date, '');
  assert.equal(lines[0].reason, '');
  assert.equal(lines[0].method, '');
  assert.equal(lines[1].reason, 'overpayment');
});

test('18 refunds summary: same-length different full history still named', () => {
  const shown = [{ type: 'refund', amountCents: 50000, date: '2026-10-10', note: 'a', runningBalanceCents: 100000 }];
  const full = [{ type: 'charge', amountCents: 200000, date: '2026-10-01', runningBalanceCents: 200000 }];
  // shown and full have the same length but are different rows:
  const summary = historyRefundsInlineSummaryText(shown, [...shown.slice(0, 0), { type: 'refund', amountCents: 90000, date: '2026-10-10', note: 'b', runningBalanceCents: 100000 }]);
  assert.match(summary, /Full history: 1 refund · PKR 900 returned/);
  assert.ok(full.length === shown.length);
});

test('19 refunds html: same-length different full history still gets full footer', () => {
  const shown = [{ type: 'refund', amountCents: 50000, date: '2026-10-10', note: 'a', runningBalanceCents: 100000 }];
  const full = [{ type: 'refund', amountCents: 90000, date: '2026-10-10', note: 'b', runningBalanceCents: 100000 }];
  const html = historyRefundsInlineHtml(shown, full);
  assert.match(html, /Full history · 1 refund/);
  assert.match(html, /PKR 900/);
});

test('20 line text: forged direct line fields never print raw in any module', () => {
  const a = historyAdjustmentsInlineLineText({ date: '2026-02-31', amountCents: '0x10', reason: { x: 1 }, approver: ['Op'], balanceAfterCents: [0] });
  assert.match(a, /date not recorded/); assert.match(a, /Adjustment PKR 0/);
  assert.match(a, /reason not recorded/); assert.doesNotMatch(a, /object|Approved/);
  const c = historyCreditInlineLineText({ date: { x: 1 }, bill: ['BILL'], amountCents: '1e5', remainingCents: '0x10', balanceAfterCents: {} });
  assert.match(c, /date not recorded/); assert.match(c, /Credit PKR 0/);
  assert.doesNotMatch(c, /object/);
  const r = historyRefundsInlineLineText({ date: '2026-13-01', amountCents: [50000], reason: `over${BIDI}payment`, balanceAfterCents: '0x10' });
  assert.match(r, /date not recorded/); assert.match(r, /Refund PKR 0/);
  assert.match(r, /overpayment/); assert.doesNotMatch(r, new RegExp(BIDI));
});
