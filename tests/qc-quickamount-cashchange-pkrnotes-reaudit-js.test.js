// QC quick-amount-buttons / cash-change-calculator / pkr-notes
// re-audit JS batch (20 fixes). Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { packagePriceForCustomer, resolveQuickAmount, dedupeQuickAmountChips } from '../quick-amount-buttons.js';
import { formatCashChangeAmount, cashChangeFigureCents, cashChangeLineText } from '../cash-change-calculator.js';
import { PKR_DENOMINATIONS, breakdownPkrNotes, pkrNoteChipsMarkup, sanitizePkrNoteCount, countPkrNotesTotal, noteCountDiscrepancy } from '../pkr-notes.js';

test('1 Urdu-script package name matches its catalogue row', () => {
  assert.equal(packagePriceForCustomer({ packageSpeed: 'پانچ ایم بی' }, [{ label: 'پانچ ایم بی', price: 1500 }]), 1500);
});
test('2 placeholder disguised by bidi/fullwidth/tatweel names no package', () => {
  assert.equal(packagePriceForCustomer({ packageSpeed: 'n/a\u200b' }, [{ label: 'NA', price: 1500 }]), null);
  assert.equal(packagePriceForCustomer({ packageSpeed: 'ｎ/ａ' }, [{ label: 'NA', price: 1500 }]), null);
  assert.equal(packagePriceForCustomer({ packageSpeed: 'unkn\u0640own' }, [{ label: 'unknown', price: 1500 }]), null);
});
test('3 throwing toString on speed/label never crashes, id fallback works', () => {
  assert.equal(packagePriceForCustomer({ packageSpeed: { toString() { throw new Error('x'); } } }, [{ label: '5mb', price: 1500 }]), null);
  assert.equal(packagePriceForCustomer({ packageSpeed: '5mb' }, [{ label: { toString() { throw new Error('x'); } }, id: '5mb', price: 1500 }]), 1500);
});
test('4 Arabic thousands separator typed figure, ascii comma stays rejected', () => {
  assert.equal(resolveQuickAmount('full', { fullDues: '1\u066c500' }), 1500);
  assert.equal(resolveQuickAmount('full', { fullDues: '1,500' }), null);
});
test('5 tatweel inside typed figure and button name', () => {
  assert.equal(packagePriceForCustomer({ monthlySellingAmount: '15\u064000' }, []), 1500);
  assert.equal(resolveQuickAmount('f\u0640ull', { fullDues: 1500 }), 1500);
});
test('6 catalogue row with throwing element getter skipped, later row wins', () => {
  const a = [{ label: '5mb', price: 999 }, { label: '5mb', price: 1500 }];
  Object.defineProperty(a, '0', { get() { throw new Error('x'); } });
  assert.equal(packagePriceForCustomer({ packageSpeed: '5mb' }, a), 1500);
});
test('7 Arabic-separator chip dedupes, throwing chip element skipped', () => {
  assert.equal(dedupeQuickAmountChips([{ value: 1000 }, { value: '1\u066c000' }]).length, 1);
  const a = [{ value: 500 }, { value: 1000 }];
  Object.defineProperty(a, '0', { get() { throw new Error('x'); } });
  assert.deepEqual(dedupeQuickAmountChips(a).map((c) => c.value), [1000]);
});
test('8 fullwidth digits in cash figure', () => {
  assert.equal(cashChangeFigureCents('５０００'), 500000);
});
test('9 bidi/zero-width/tatweel ride-alongs dropped from cash figure', () => {
  assert.equal(cashChangeFigureCents('\u202a5000\u202c'), 500000);
  assert.equal(cashChangeFigureCents('50\u200b00'), 500000);
  assert.equal(cashChangeFigureCents('50\u064000'), 500000);
});
test('10 lakh grouping accepted, bad grouping rejected', () => {
  assert.equal(cashChangeFigureCents('1,00,000'), 10000000);
  assert.equal(cashChangeFigureCents('12,34,567'), 123456700);
  assert.equal(cashChangeFigureCents('12,34'), null);
});
test('11 sub-cent cents never print a rounded figure', () => {
  assert.equal(formatCashChangeAmount(150.5), '');
  assert.equal(formatCashChangeAmount(100.4), '');
  assert.equal(formatCashChangeAmount(150050), 'PKR 1,500.5');
});
test('12 long leading-zero figure is the small figure it names', () => {
  assert.equal(cashChangeFigureCents('0000000000000005000'), 500000);
});
test('13 Arabic-separator lakh figure drives the change line', () => {
  assert.equal(cashChangeLineText('۱٬۰۰٬۰۰۰', '۹۰٬۰۰۰'), 'Change due: PKR 10,000');
});
test('14 fullwidth/bidi/Arabic-decimal figures break into notes', () => {
  assert.deepEqual(breakdownPkrNotes('５０００'), { notes: [{ denomination: 5000, count: 1 }], remainder: 0 });
  assert.equal(breakdownPkrNotes('\u202a5000\u202c').notes.length, 1);
  assert.equal(breakdownPkrNotes('5000\u066b00').notes.length, 1);
});
test('15 absurd amount yields no notes or chips', () => {
  assert.deepEqual(breakdownPkrNotes(1e12), { notes: [], remainder: 0 });
  assert.equal(pkrNoteChipsMarkup(1e12), '');
  assert.equal(breakdownPkrNotes(6000).notes.length, 2);
});
test('16 denominations list frozen against caller mutation', () => {
  assert.equal(Object.isFrozen(PKR_DENOMINATIONS), true);
});
test('17 throwing getter in counts map skips that denomination only', () => {
  assert.equal(countPkrNotesTotal(Object.defineProperty({ 1000: 2 }, '5000', { get() { throw new Error('x'); } })), 2000);
});
test('18 huge note count caps finite, never Infinity total', () => {
  assert.equal(Number.isFinite(countPkrNotesTotal({ 5000: 1e308 })), true);
  assert.equal(sanitizePkrNoteCount(1e308), 999999);
});
test('19 discrepancy reads plus/fullwidth/Arabic-decimal, -0 is 0', () => {
  assert.equal(noteCountDiscrepancy('+500', 400), 100);
  assert.equal(noteCountDiscrepancy('５００', 400), 100);
  assert.equal(noteCountDiscrepancy('500\u066b50', 400), 100.5);
  assert.equal(Object.is(noteCountDiscrepancy('-0', 0), -0), false);
});
test('20 notes never exceed the amount, fraction floors', () => {
  assert.deepEqual(breakdownPkrNotes(9.6), { notes: [], remainder: 9 });
  assert.deepEqual(breakdownPkrNotes(0.5), { notes: [], remainder: 0 });
  assert.deepEqual(breakdownPkrNotes(1500.9), { notes: [{ denomination: 1000, count: 1 }, { denomination: 500, count: 1 }], remainder: 0 });
});
