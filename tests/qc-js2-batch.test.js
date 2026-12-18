// QC JS batch (slot-qc-js2): verified edge fixes across the Quick
// Collect JS modules. Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  quickCollectOneScreenAmountCents, quickCollectOneScreenDraft,
  quickCollectOneScreenCustomerOptions, quickCollectOneScreenMethodOptions,
  quickCollectOneScreenComboboxChoices, quickCollectOneScreenComboboxFilter,
} from '../quick-collect-one-screen.js';
import { quickCollectRoundTotals, quickCollectRoundTotalsText } from '../quick-collect-round-totals.js';
import {
  quickCollectEndOfDaySummary, quickCollectEndOfDaySummaryText, quickCollectEndOfDaySummaryHtml,
} from '../quick-collect-end-of-day-summary.js';
import {
  secondConnectionAmountCents, secondConnectionActiveLink, secondConnectionStep, secondConnectionTotalCents,
} from '../quick-collect-second-connection.js';
import { quickCollectReversalUndoButtonText } from '../quick-collect-reversal-undo.js';

const setupSrc = readFileSync(new URL('../collect-setup.js', import.meta.url), 'utf8');

test('one-screen amount: sub-cent never rounds to a saveable PKR 0', () => {
  assert.equal(quickCollectOneScreenAmountCents('0.001'), null);
  assert.equal(quickCollectOneScreenDraft({ customerId: 'c1', amountText: '0.001', method: 'Cash', methods: ['Cash'] }).ok, false);
  assert.equal(quickCollectOneScreenAmountCents('0.01'), 1);
});
test('one-screen amount: exponent/hex rejected, Urdu digits read, cap held', () => {
  assert.equal(quickCollectOneScreenAmountCents('1e3'), null);
  assert.equal(quickCollectOneScreenAmountCents('0x10'), null);
  assert.equal(quickCollectOneScreenAmountCents('۱۰۰۰'), 100000);
  assert.equal(quickCollectOneScreenAmountCents('1000000'), null);
  assert.equal(quickCollectOneScreenAmountCents('999999'), 99999900);
});
test('one-screen options: duplicate customer/method ids offered once', () => {
  assert.equal(quickCollectOneScreenCustomerOptions([{ id: 'a', name: 'A One' }, { id: 'a', name: 'A One' }]).length, 1);
  assert.deepEqual(quickCollectOneScreenMethodOptions(['Cash', 'Cash', ' JazzCash ']).map(o => o.value), ['Cash', 'JazzCash']);
  assert.equal(quickCollectOneScreenComboboxChoices([{ id: 'a', name: 'A', totalDues: 100 }, { id: 'a', name: 'A', totalDues: 100 }]).length, 1);
});
test('combobox filter: malformed choice never crashes, Urdu-digit number matches', () => {
  assert.deepEqual(quickCollectOneScreenComboboxFilter([{ value: 'a', number: 1, mohalla: 'X' }], 'zzz'), []);
  const choices = quickCollectOneScreenComboboxChoices([{ id: 'a', name: 'A One', customerNumber: 12, mohalla: 'X' }]);
  assert.equal(quickCollectOneScreenComboboxFilter(choices, '۱۲').length, 1);
});
test('round totals: boolean/hex amount counts as a row, never moves total', () => {
  const at = new Date(2000).toISOString();
  assert.deepEqual(quickCollectRoundTotals([{ recordedAt: at, amount: true }, { recordedAt: at, amount: '0x10' }, { recordedAt: at, amount: 100 }], 1000),
    { count: 3, total: 100, startedAtMs: 1000 });
  assert.equal(quickCollectRoundTotalsText({ count: 2.5, total: 100 }), 'Round: 0');
});
test('end of day: boolean amount never PKR 1, method case variants merge', () => {
  const s = quickCollectEndOfDaySummary([
    { date: '2026-12-18', amount: true, method: 'Cash' },
    { date: '2026-12-18', amount: 100, method: 'JazzCash' },
    { date: '2026-12-18', amount: 50, method: ' jazzcash ' },
    { date: '2026-12-18', amount: 25, method: {} },
  ], '2026-12-18');
  assert.equal(s.total, 175);
  assert.equal(s.methods.find(m => m.method === 'JazzCash').total, 150);
  assert.equal(s.methods.some(m => m.method === '[object Object]'), false);
  assert.equal(s.methods.find(m => m.method === 'Method not recorded').total, 25);
});
test('end of day: fractional count and null method part never render nonsense', () => {
  assert.match(quickCollectEndOfDaySummaryText({ count: 1.5, total: 100 }), /no payments yet/);
  assert.doesNotThrow(() => quickCollectEndOfDaySummaryHtml({ count: 1, total: 100, cashTotal: 100, methods: [null] }));
});
test('second connection: hex/exponent amount rejected, Urdu digits read', () => {
  assert.equal(secondConnectionAmountCents({ amount: '0x10' }), null);
  assert.equal(secondConnectionAmountCents({ amount: '1e3' }), null);
  assert.equal(secondConnectionAmountCents({ amount: '۵۰۰' }), 50000);
});
test('second connection: unknown named connection offers no step', () => {
  const links = [{ customer: 'c1', primaryConnection: 'Home', linkedConnection: 'Shop' }];
  assert.equal(secondConnectionStep({ links, customerId: 'c1', firstPayment: { connection: 'Other Place', amountCents: 10000 }, remainingDuesCents: 5000 }), null);
  assert.equal(secondConnectionStep({ links, customerId: 'c1', firstPayment: { amountCents: 10000 }, remainingDuesCents: 5000 }).secondConnection, 'Shop');
});
test('second connection: suggestion never rounds above dues, invalid first link skipped', () => {
  const links = [
    { customer: 'c1', primaryConnection: 'Home', linkedConnection: 'Home' },
    { customer: 'c1', primaryConnection: 'Home', linkedConnection: 'Shop' },
  ];
  assert.equal(secondConnectionActiveLink(links, 'c1').linkedConnection, 'Shop');
  assert.equal(secondConnectionStep({ links, customerId: 'c1', firstPayment: { amountCents: 10000 }, remainingDuesCents: 5000.6 }).suggestedCents, 5000);
  assert.equal(secondConnectionTotalCents(-500, 1000), null);
});
test('reversal button: boolean seconds never read as 1s', () => {
  assert.doesNotMatch(quickCollectReversalUndoButtonText(true), /\(1s\)/);
  assert.match(quickCollectReversalUndoButtonText(30), /\(30s\)/);
});
test('collect-setup pins: guards, string ids, double-apply, timer clear', () => {
  assert.match(setupSrc, /Array\.isArray\(state\?\.customers\)/);
  assert.match(setupSrc, /checked\.has\(String\(c\.id\)\)/);
  assert.match(setupSrc, /if \(applying\) return;/);
  assert.match(setupSrc, /clearTimeout\(autoCloseTimer\)/);
  assert.match(setupSrc, /err\?\.message \|\|/);
});
