// Quick Collect amount-buttons / amount-keypad / still-owes
// re-audit batch: duplicate, placeholder, sub-paisa, getter,
// glue, archived and voided guards (20 fixes). Pattern-fake only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  packagePriceForCustomer, resolveQuickAmount, packageChipLabel,
  dedupeQuickAmountChips,
} from '../quick-amount-buttons.js';
import {
  amountKeypadDigitsOf, amountKeypadAppendDigit, amountKeypadApplyKey,
} from '../quick-collect-amount-keypad.js';
import {
  stillOwesCents, stillOwesFigureCents, stillOwesLine, stillOwesLineText,
} from '../quick-collect-still-owes.js';

const alloc = (m) => ({ forMonth: (id, mo) => ({ balanceDueCents: m[mo] }) });

test('amount buttons: duplicate catalogue row with damaged price does not shadow a usable one', () => {
  assert.equal(packagePriceForCustomer({ packageSpeed: '5Mbps' },
    [{ label: '5Mbps', price: 'bad' }, { label: '5Mbps', price: 2000 }]), 2000);
});
test('amount buttons: a placeholder package names no package', () => {
  assert.equal(packagePriceForCustomer({ packageSpeed: 'unknown' },
    [{ label: 'Unknown', price: 999 }]), null);
  assert.equal(packagePriceForCustomer({ packageSpeed: '---' },
    [{ label: '---', price: 999 }]), null);
});
test('amount buttons: a sub-paisa figure fills nothing', () => {
  assert.equal(resolveQuickAmount('500.001'), null);
  assert.equal(packagePriceForCustomer(
    { monthlySellingAmount: 0.001, packageSpeed: '5Mbps' },
    [{ label: '5Mbps', price: 2000 }]), 2000);
  assert.equal(resolveQuickAmount('1500.50'), 1500.5);
});
test('amount buttons: a throwing field read is a missing figure, never a crash', () => {
  const customer = { get monthlySellingAmount() { throw new Error('x'); }, packageSpeed: '5Mbps' };
  assert.equal(packagePriceForCustomer(customer, [{ label: '5Mbps', price: 2000 }]), 2000);
  assert.equal(resolveQuickAmount('full', { get fullDues() { throw new Error('x'); } }), null);
  assert.equal(dedupeQuickAmountChips([{ get value() { throw new Error('x'); } }]).length, 1);
});
test('amount buttons: an array is not a customer record', () => {
  assert.equal(packagePriceForCustomer(
    Object.assign([1], { monthlySellingAmount: 1500 }), []), null);
});
test('amount buttons: an absurd figure fills nothing and labels nothing', () => {
  assert.equal(packagePriceForCustomer({ monthlySellingAmount: 1e15 }, []), null);
  assert.equal(packageChipLabel(1e15), 'Package price');
});
test('amount buttons: bidi marks on a pasted button name name nothing', () => {
  assert.equal(resolveQuickAmount('full\u202e', { fullDues: 9000 }), 9000);
});
test('keypad: letters never glue two figures into one', () => {
  assert.equal(amountKeypadDigitsOf('1000abc2000'), '');
  assert.equal(amountKeypadDigitsOf('Rs 1,500'), '1500');
  assert.equal(amountKeypadDigitsOf('1,500 PKR'), '1500');
});
test('keypad: an exponent-form number is not its first digit', () => {
  assert.equal(amountKeypadDigitsOf(1e21), '');
  assert.equal(amountKeypadDigitsOf('1e3'), '1');
});
test('keypad: a variant digit spelling still enters its digit', () => {
  assert.equal(amountKeypadAppendDigit('15', '⁵\u200b'), '155');
});
test('keypad: a fullwidth control spelling still clears', () => {
  assert.equal(amountKeypadApplyKey('1500', 'ｃｌｅａｒ'), '');
  assert.equal(amountKeypadApplyKey('1500', 'Clear'), '1500');
});
test('keypad: the delete-forward mark is backspace', () => {
  assert.equal(amountKeypadApplyKey('1500', '⌦'), '150');
});
test('keypad: a second signed or slashed figure never glues', () => {
  assert.equal(amountKeypadDigitsOf('500-200'), '');
  assert.equal(amountKeypadDigitsOf('500/200'), '');
  assert.equal(amountKeypadDigitsOf('-500'), '500');
});
test('keypad: an underscore code grouping is not a typed figure', () => {
  assert.equal(amountKeypadDigitsOf('1_000'), '');
});
test('still owes: an Urdu-digit id names the same customer', () => {
  const engine = { forMonth: (id) => ({ balanceDueCents: id === '7' ? 1000 : 0 }) };
  assert.equal(stillOwesCents({ id: '۰۰۷', bills: [{ month: '2026-12' }] }, engine, 0), 1000);
});
test('still owes: a placeholder id gives no line', () => {
  assert.equal(stillOwesCents({ id: '---', bills: [] }, alloc({}), 0), null);
  assert.equal(stillOwesCents({ id: '...', bills: [] }, alloc({}), 0), null);
});
test('still owes: an archived customer gets no still-owes line', () => {
  assert.equal(stillOwesCents(
    { id: '7', archived: true, bills: [{ month: '2026-12' }] },
    alloc({ '2026-12': 5000 }), 0), null);
});
test('still owes: a voided bill month is not dues', () => {
  assert.equal(stillOwesCents(
    { id: '7', bills: [{ month: '2026-12', voided: true }] },
    alloc({ '2026-12': 5000 }), 0), 0);
  assert.equal(stillOwesCents(
    { id: '7', bills: [{ month: '2026-12', status: 'cancelled' }] },
    alloc({ '2026-12': 5000 }), 0), 0);
});
test('still owes: an absurd cents figure is damaged, never printed', () => {
  assert.equal(stillOwesFigureCents(1e15), null);
});
test('still owes: an absurd future year is no bill month', () => {
  assert.equal(stillOwesCents(
    { id: '7', bills: [{ month: '9999-12' }] },
    alloc({ '9999-12': 5000 }), 0), 0);
  assert.equal(stillOwesFigureCents('1500'), null);
});
test('still owes: the ordinary line is unchanged', () => {
  const line = stillOwesLine({ id: '7', bills: [{ month: '2026-12' }] },
    alloc({ '2026-12': 150000 }), 0);
  assert.equal(stillOwesLineText(line), 'Bill dues still owed PKR 1,500');
});
