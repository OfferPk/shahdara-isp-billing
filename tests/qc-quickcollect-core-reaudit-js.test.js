// Quick Collect core re-audit JS batch: second pass over the
// amount keypad, big-name confirm, mohalla filter and still-owes
// line. 20 counted guard fixes, pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  amountKeypadDigitsOf, amountKeypadAppendDigit, amountKeypadApplyKey, amountKeypadLabel,
} from '../quick-collect-amount-keypad.js';
import {
  bigNameConfirmFigure, bigNameConfirmLine, bigNameConfirmLineText, bigNameConfirmLineHtml,
} from '../quick-collect-big-name-confirm.js';
import {
  filterQuickCollectByMohalla, quickCollectMohallaFilterKey, quickCollectMohallaPendingCounts,
} from '../quick-collect-mohalla-filter.js';
import {
  stillOwesCents, stillOwesIsStrictMonth, stillOwesLineText, STILL_OWES_FULLY_PAID_TEXT,
} from '../quick-collect-still-owes.js';

test('1 keypad: fullwidth digits read as the same figure', () => {
  assert.equal(amountKeypadDigitsOf('３０００'), '3000');
});
test('2 keypad: an Urdu digit key appends its canonical digit', () => {
  assert.equal(amountKeypadAppendDigit('30', '۰'), '300');
});
test('3 keypad: the Arabic decimal separator drops the paisa tail', () => {
  assert.equal(amountKeypadDigitsOf('۳۰۰۰٫۵۰'), '3000');
});
test('4 keypad: hex and array figures are refused, never glued', () => {
  assert.equal(amountKeypadDigitsOf('0x10'), '');
  assert.equal(amountKeypadDigitsOf([3000]), '');
});
test('5 keypad: clear/backspace symbol keys are the same keys', () => {
  assert.equal(amountKeypadApplyKey('3000', 'C'), '');
  assert.equal(amountKeypadApplyKey('3000', '⌫'), '300');
  assert.equal(amountKeypadLabel('C'), 'C');
});
test('6 big-name: placeholder name falls back, placeholder id gives no line', () => {
  assert.equal(bigNameConfirmLine({ id: '42', name: 'N/A', customerName: 'Ali Raza', mohalla: 'Bani' }, 100).name, 'Ali Raza');
  assert.equal(bigNameConfirmLine({ id: 'unknown', name: 'Ali' }, 100), null);
});
test('7 big-name: placeholder mohalla falls back and bidi is stripped', () => {
  assert.deepEqual(
    bigNameConfirmLine({ id: '‪42‬', name: '‪Ali‬ Raza', mohalla: 'N/A', area: 'Bani' }, 100),
    { customerId: '42', name: 'Ali Raza', mohalla: 'Bani', dues: 100, duesKnown: true },
  );
});
test('8 big-name: archived spellings fold', () => {
  assert.equal(bigNameConfirmLine({ id: '1', name: 'Ali', archived: 'true' }, 0), null);
  assert.equal(bigNameConfirmLine({ id: '1', name: 'Ali', archived: 'false' }, 0).name, 'Ali');
});
test('9 big-name: grouped Urdu-digit dues count, hex and array do not', () => {
  assert.equal(bigNameConfirmFigure('۱,۵۰۰'), 1500);
  assert.equal(bigNameConfirmFigure('0x10'), null);
  assert.equal(bigNameConfirmFigure([1500]), null);
});
test('10 big-name: a forged known flag or negative dues never shows settled', () => {
  assert.equal(bigNameConfirmLineText({ name: 'Ali', mohalla: 'Bani', duesKnown: 'false', dues: 1500 }), 'Ali — Bani');
  assert.ok(!bigNameConfirmLineHtml({ name: 'Ali', mohalla: 'Bani', duesKnown: true, dues: -500 }).includes('Dues PKR'));
});

const entries = [
  { id: '0042', name: 'Ali 10', mohalla: 'Bani', totalDues: '۱,۵۰۰', archived: 'false', customerNumber: '۲' },
  { id: '42', name: 'Ali 10 dup', mohalla: 'Bani', totalDues: 9999 },
  { id: 'N/A', name: 'Ghost', mohalla: 'Bani', totalDues: 500 },
  { id: '7', name: 'unknown', mohalla: 'Bani', totalDues: 500 },
  { id: '8', name: 'Ali 2', mohalla: 'Mohalla: Bani', totalDues: '0x10', customerNumber: true },
  { id: '9', name: 'Zara', mohalla: 'N/A', totalDues: 300 },
  { id: '10', name: 'Arch', mohalla: 'Bani', totalDues: 700, archived: 'true' },
];
test('11 mohalla: archived false stays, archived true leaves', () => {
  assert.deepEqual(filterQuickCollectByMohalla(entries, 'Bani').map((e) => e.id).sort(), ['0042', '8']);
});
test('12 mohalla: placeholder rows are ghosts and leading-zero ids dedupe', () => {
  assert.equal(quickCollectMohallaPendingCounts(entries, ['Bani'], '').totalCount, 3);
});
test('13 mohalla: Urdu-digit dues count, hex dues do not', () => {
  assert.equal(quickCollectMohallaPendingCounts(entries, ['Bani'], '').totalPendingPkr, 1800);
});
test('14 mohalla: placeholder mohalla is Unassigned and the prefix folds', () => {
  assert.deepEqual(filterQuickCollectByMohalla(entries, 'Unassigned').map((e) => e.id), ['9']);
  assert.equal(quickCollectMohallaFilterKey('Mohalla: Bani'), 'banii');
});
test('15 mohalla: name order is natural, Ali 2 before Ali 10', () => {
  assert.deepEqual(filterQuickCollectByMohalla(entries, 'Bani').map((e) => e.name), ['Ali 2', 'Ali 10']);
});
test('16 still-owes: month digits fold, year 0000 is no month', () => {
  assert.equal(stillOwesIsStrictMonth('۲۰۲۶-۰۹'), true);
  assert.equal(stillOwesIsStrictMonth('0000-09'), false);
  assert.equal(stillOwesIsStrictMonth(' 2026-09 '), true);
});
test('17 still-owes: a folded duplicate month counts once with baqaya', () => {
  const cust = { id: '0042', bills: [{ month: '۲۰۲۶-۰۹' }, { month: ' 2026-09 ' }] };
  assert.equal(stillOwesCents(cust, { forMonth: () => ({ balanceDueCents: 150000 }) }, 5000), 155000);
});
test('18 still-owes: the allocation lookup gets the canonical id', () => {
  let seenId = '';
  stillOwesCents({ id: '0042', bills: [{ month: '2026-09' }] },
    { forMonth: (id) => { seenId = id; return { balanceDueCents: 100 }; } }, 0);
  assert.equal(seenId, '42');
});
test('19 still-owes: placeholder id and a throwing getter give no line', () => {
  assert.equal(stillOwesCents({ id: 'N/A', bills: [{ month: '2026-09' }] },
    { forMonth: () => ({ balanceDueCents: 100 }) }, 0), null);
  assert.equal(stillOwesCents({ id: '1', bills: [{ month: '2026-09' }] },
    { forMonth: () => ({ get balanceDueCents() { throw new Error('x'); } }) }, 0), null);
});
test('20 still-owes: a sub-paisa figure never prints still-owed PKR 0', () => {
  assert.equal(stillOwesLineText({ stillOwed: 0.004 }), STILL_OWES_FULLY_PAID_TEXT);
});
