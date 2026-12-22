import test from 'node:test';
import assert from 'node:assert/strict';
import { amountKeypadApplyKey, amountKeypadDigitsOf, amountKeypadLabel } from '../quick-collect-amount-keypad.js';
import { bigNameConfirmFigure, bigNameConfirmLine, bigNameConfirmMohalla, formatBigNameConfirmAmount } from '../quick-collect-big-name-confirm.js';
import { formatQuickAddAmount, quickAddCustomerSummaryText, validateQuickAddCustomer } from '../quick-collect-new-customer-quick-add.js';

// Slot 3 Quick Collect amount-keypad + big-name-confirm +
// new-customer-quick-add re-audit: Urdu placeholder, typed
// money and alternate-key guards. Pattern-fake dummy data only.
const cust = (o = {}) => ({ id: 7, name: 'Ali Raza', mohalla: 'Bani', ...o });
const thrower = (pairs) => {
  const o = {};
  for (const [k, v] of Object.entries(pairs)) {
    if (v === 'THROW') Object.defineProperty(o, k, { get() { throw new Error('x'); } });
    else o[k] = v;
  }
  return o;
};

test('1 keypad word figure keycap/plural/Arabic reads whole', () => {
  assert.equal(amountKeypadDigitsOf('2️⃣ ہزار'), '2000');
  assert.equal(amountKeypadDigitsOf('2 lakhs'), '200000');
  assert.equal(amountKeypadDigitsOf('2 لاكھ'), '200000');
  assert.equal(amountKeypadDigitsOf('2 هزار'), '2000');
  assert.equal(amountKeypadDigitsOf('2 thousands'), '2000');
});
test('2 keypad grouped word figure reads, damaged grouping refuses', () => {
  assert.equal(amountKeypadDigitsOf('1,500 ہزار'), '1500000');
  assert.equal(amountKeypadDigitsOf('1 500 ہزار'), '1500000');
  assert.equal(amountKeypadDigitsOf('1,50,0 ہزار'), '');
});
test('3 keypad currency colon/Arabic tail reads whole', () => {
  assert.equal(amountKeypadDigitsOf('1500 روپے:'), '1500');
  assert.equal(amountKeypadDigitsOf('1500 روپيہ'), '1500');
  assert.equal(amountKeypadDigitsOf('روپيہ 1500'), '1500');
});
test('4 keypad Arabic-variant control and ؟ tail are the same keys', () => {
  assert.equal(amountKeypadApplyKey('150', 'صاف كريں'), '');
  assert.equal(amountKeypadApplyKey('150', 'پيچھے'), '15');
  assert.equal(amountKeypadApplyKey('150', 'صاف؟'), '');
  assert.equal(amountKeypadApplyKey('150', 'مٹائیں؟'), '15');
  assert.equal(amountKeypadLabel('صاف كريں'), 'C');
});
test('5 keypad spoken control phrases clear and go back', () => {
  assert.equal(amountKeypadApplyKey('150', 'سب صاف کریں'), '');
  assert.equal(amountKeypadApplyKey('150', 'واپس جائیں'), '15');
  assert.equal(amountKeypadApplyKey('150', 'حذف کریں'), '15');
});
test('6 keypad ڈیڑھ word figure reads whole', () => {
  assert.equal(amountKeypadDigitsOf('ڈیڑھ ہزار'), '1500');
  assert.equal(amountKeypadDigitsOf('ڈیڑھ لاکھ'), '150000');
});
test('7 keypad currency tail punctuation/combo reads whole', () => {
  assert.equal(amountKeypadDigitsOf('1500 روپے۔'), '1500');
  assert.equal(amountKeypadDigitsOf('1,500 PKR/-'), '1500');
  assert.equal(amountKeypadDigitsOf('1500 rs/-'), '1500');
  assert.equal(amountKeypadDigitsOf('معلوم نہیں'), '');
});
test('8 big-name معلوم نہیں/not recorded placeholder, single letter stays', () => {
  assert.equal(bigNameConfirmMohalla(cust({ mohalla: 'معلوم نہیں', area: 'Chamya' })), 'Chamya');
  assert.equal(bigNameConfirmMohalla(cust({ mohalla: 'not recorded', area: '' })), 'Unassigned');
  assert.equal(bigNameConfirmLine(cust({ name: 'معلوم نہیں', customerName: 'Real Name' }), 100)?.name, 'Real Name');
  assert.equal(bigNameConfirmMohalla(cust({ mohalla: 'B', area: '' })), 'B');
});
test('9 big-name typed dues figure reads whole, damaged grouping refuses', () => {
  assert.equal(bigNameConfirmFigure('Rs: 1,500'), 1500);
  assert.equal(bigNameConfirmFigure('2 ہزار'), 2000);
  assert.equal(bigNameConfirmFigure('१५००'), 1500);
  assert.equal(bigNameConfirmFigure('1️⃣500'), 1500);
  assert.equal(bigNameConfirmFigure('1,00,0'), null);
  assert.equal(formatBigNameConfirmAmount('Rs: 1,500'), '1,500');
});
test('10 big-name alternate keys read past throwing primaries', () => {
  const line = bigNameConfirmLine(thrower({
    id: 'THROW', customer_id: '9', name: 'THROW', customer_name: 'Alt Name',
    mohalla: 'THROW', mohalla_name: 'Alt Mohalla',
  }), 100);
  assert.equal(line?.customerId, '9');
  assert.equal(line?.name, 'Alt Name');
  assert.equal(line?.mohalla, 'Alt Mohalla');
});
test('11 big-name gone state/ہاں۔ never confirms, نہیں stays live', () => {
  assert.equal(bigNameConfirmLine(cust({ state: 'منسوخ' }), 100), null);
  assert.equal(bigNameConfirmLine(cust({ deleted: 'ہاں۔' }), 100), null);
  assert.equal(bigNameConfirmLine(cust({ deleted: 'نہیں' }), 100)?.name, 'Ali Raza');
});
test('12 big-name Arabic-variant placeholder is the same placeholder', () => {
  assert.equal(bigNameConfirmMohalla(cust({ mohalla: 'معلوم نهيں', area: 'Chamya' })), 'Chamya');
  assert.equal(bigNameConfirmLine(cust({ name: 'معلوم نهيں', customerName: 'Real Name' }), 100)?.name, 'Real Name');
});
test('13 big-name Devanagari/keycap id folds to one customer', () => {
  assert.equal(bigNameConfirmLine(cust({ id: '१२' }), 100)?.customerId, '12');
  assert.equal(bigNameConfirmLine(cust({ id: '1️⃣2️⃣' }), 100)?.customerId, '12');
});
test('14 big-name cents typed/alternate read separately', () => {
  assert.equal(bigNameConfirmLine(cust({ totalDuesCents: '१५००००' }), null)?.dues, 1500);
  assert.equal(bigNameConfirmLine(thrower({
    id: 7, name: 'Ali Raza', mohalla: 'Bani', totalDuesCents: 'THROW', dues_cents: '150000',
  }), null)?.dues, 1500);
});
test('15 quick-add معلوم نہیں/not recorded placeholder refused or blank', () => {
  const a = validateQuickAddCustomer({ name: 'معلوم نہیں', phone: '03012345678', mohalla: 'CHARYAA' });
  const b = validateQuickAddCustomer({ name: 'Ali Raza', phone: '03012345678', mohalla: 'not recorded' });
  const c = validateQuickAddCustomer({ name: 'Ali Raza', phone: '03012345678', mohalla: 'CHARYAA', packageId: 'معلوم نہیں' });
  assert.ok(a.errors.name);
  assert.ok(b.errors.mohalla);
  assert.equal(c.errors.package, undefined);
  assert.equal(c.values.package, null);
});
test('16 quick-add alternate keys read past throwing primaries', () => {
  const v = validateQuickAddCustomer(thrower({
    name: 'THROW', customer_name: 'Ali Raza', phone: 'THROW', phone_number: '03012345678',
    mohalla: 'THROW', mohalla_name: 'CHARYAA', packageId: 'THROW', package_id: '',
  }));
  assert.deepEqual(v.errors, {});
  assert.equal(v.values.name, 'Ali Raza');
  assert.equal(v.values.phone, '03012345678');
});
test('17 quick-add Devanagari/keycap phone folds to stored number', () => {
  assert.equal(validateQuickAddCustomer({ name: 'Ali Raza', phone: '०३०१२३४५६७८', mohalla: 'CHARYAA' }).values.phone, '03012345678');
  assert.equal(validateQuickAddCustomer({ name: 'Ali Raza', phone: '0️⃣3️⃣0️⃣12345678', mohalla: 'CHARYAA' }).values.phone, '03012345678');
});
test('18 quick-add typed money format reads, plain string stays Not set', () => {
  assert.equal(formatQuickAddAmount('Rs: 1,500'), 'PKR 1,500');
  assert.equal(formatQuickAddAmount('PKR 2 ہزار'), 'PKR 2,000');
  assert.equal(formatQuickAddAmount('१५०० روپے'), 'PKR 1,500');
  assert.equal(formatQuickAddAmount('1500'), 'Not set');
});
test('19 quick-add summary typed figure and placeholder read clean', () => {
  assert.equal(quickAddCustomerSummaryText({
    ok: true,
    customer: { customerNumber: '१२', name: 'معلوم نہیں', mohalla: 'not recorded' },
    package: { label: '10 Mbps', price: 'Rs: 1,500' },
    billed: { dueAmount: '2 ہزار' },
  }), "New customer #12 Customer (Mohalla not recorded) added · 10 Mbps — PKR 1,500/month · This month's bill PKR 2,000");
});
test('20 quick-add summary alternate keys read past throwing bill', () => {
  assert.equal(quickAddCustomerSummaryText({
    ok: true,
    customer: { customer_number: 12, customer_name: 'Ali Raza', mohalla_name: 'Bani' },
    package: { label: '10 Mbps', price: 1500 },
    billed: thrower({ dueAmount: 'THROW', due_amount_cents: '150000' }),
  }), "New customer #12 Ali Raza (Bani) added · 10 Mbps — PKR 1,500/month · This month's bill PKR 1,500");
});
