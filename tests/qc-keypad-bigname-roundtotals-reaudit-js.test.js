import test from 'node:test';
import assert from 'node:assert/strict';
import { amountKeypadApplyKey, amountKeypadDigitsOf, amountKeypadLabel } from '../quick-collect-amount-keypad.js';
import { bigNameConfirmFigure, bigNameConfirmLine, bigNameConfirmMohalla, formatBigNameConfirmAmount } from '../quick-collect-big-name-confirm.js';
import { formatRoundTotalsAmount, quickCollectRoundTotals, quickCollectRoundTotalsText, roundStampMs } from '../quick-collect-round-totals.js';

// Slot 3 Quick Collect amount-keypad + big-name-confirm +
// round-totals re-audit: سو/ڈھائی/ڈیڑھ word figures, spoken keys,
// alternate/object/compound-placeholder and gone guards.
// Pattern-fake dummy data only.
const cust = (o = {}) => ({ id: 7, name: 'Pattern Name', mohalla: 'Pattern Mohalla', ...o });
const start = Date.parse('2026-12-22T00:00:00Z');
const at = start + 1000;
const row = (o = {}) => ({ id: 'p1', recordedAt: at, amount: 1500, ...o });

test('1 keypad سو word figure reads whole', () => {
  assert.equal(amountKeypadDigitsOf('2 سو'), '200');
  assert.equal(amountKeypadDigitsOf('15 سو'), '1500');
  assert.equal(amountKeypadDigitsOf('ڈیڑھ سو'), '150');
});
test('2 keypad ڈھائی word figure reads whole', () => {
  assert.equal(amountKeypadDigitsOf('ڈھائی ہزار'), '2500');
  assert.equal(amountKeypadDigitsOf('ڈھائی لاکھ'), '250000');
});
test('3 keypad spoken clear variants clear', () => {
  assert.equal(amountKeypadApplyKey('150', 'سب صاف'), '');
  assert.equal(amountKeypadApplyKey('150', 'صاف کرو'), '');
  assert.equal(amountKeypadLabel('سب صاف'), 'C');
});
test('4 keypad spoken backspace variants drop a digit', () => {
  assert.equal(amountKeypadApplyKey('150', 'مٹاؤ'), '15');
  assert.equal(amountKeypadApplyKey('150', 'پیچھے جائیں'), '15');
  assert.equal(amountKeypadApplyKey('150', 'حذف کرو'), '15');
});
test('5 keypad rupees word reads whole', () => {
  assert.equal(amountKeypadDigitsOf('1500 rupees'), '1500');
  assert.equal(amountKeypadDigitsOf('2 lakh rupees'), '200000');
  assert.equal(amountKeypadDigitsOf('rupees 1500'), '1500');
});
test('6 big-name ڈیڑھ figure reads whole', () => {
  assert.equal(bigNameConfirmFigure('ڈیڑھ ہزار'), 1500);
  assert.equal(bigNameConfirmFigure('ڈیڑھ لاکھ'), 150000);
});
test('7 big-name Arabic-variant rupee reads whole', () => {
  assert.equal(bigNameConfirmFigure('1500 روپيہ'), 1500);
  assert.equal(bigNameConfirmFigure('روپيہ 1500'), 1500);
});
test('8 big-name PKR/- tail and prefix read whole', () => {
  assert.equal(bigNameConfirmFigure('1500 PKR/-'), 1500);
  assert.equal(bigNameConfirmFigure('PKR/- 1500'), 1500);
});
test('9 big-name Bengali digits read whole', () => {
  assert.equal(bigNameConfirmFigure('২৫০০'), 2500);
  assert.equal(formatBigNameConfirmAmount('২৫০০'), '2,500');
});
test('10 big-name area_name and object mohalla read', () => {
  assert.equal(bigNameConfirmMohalla({ area_name: 'Pattern Area' }), 'Pattern Area');
  assert.equal(bigNameConfirmMohalla({ mohalla: { name: 'Pattern Mohalla' } }), 'Pattern Mohalla');
});
test('11 big-name compound placeholder falls through', () => {
  assert.equal(bigNameConfirmMohalla({ mohalla: 'نامعلوم / معلوم نہیں', area: 'Pattern Area' }), 'Pattern Area');
  assert.equal(bigNameConfirmLine(cust({ name: 'نامعلوم / معلوم نہیں', customerName: 'Pattern Name' }), 1500)?.name, 'Pattern Name');
});
test('12 big-name fullName and stored dues alternate keys read', () => {
  assert.equal(bigNameConfirmLine({ id: 7, fullName: 'Pattern Name', totalDues: 1500 }, null)?.dues, 1500);
  assert.equal(bigNameConfirmLine({ id: 7, full_name: 'Pattern Name', dues: 2500 }, null)?.name, 'Pattern Name');
});
test('13 big-name gone flags offer no line', () => {
  assert.equal(bigNameConfirmLine(cust({ isArchived: true }), 1500), null);
  assert.equal(bigNameConfirmLine(cust({ isDeleted: 'ہاں' }), 1500), null);
  assert.equal(bigNameConfirmLine(cust({ voided: true }), 1500), null);
});
test('14 round لاکھ/lakh/Arabic word figure reads whole', () => {
  assert.equal(formatRoundTotalsAmount('2 لاکھ'), 'PKR 200,000');
  assert.equal(formatRoundTotalsAmount('2 lakhs'), 'PKR 200,000');
  assert.equal(formatRoundTotalsAmount('2 لاكھ'), 'PKR 200,000');
  assert.equal(formatRoundTotalsAmount('2 هزار'), 'PKR 2,000');
});
test('15 round ڈیڑھ word figure reads whole', () => {
  assert.equal(formatRoundTotalsAmount('ڈیڑھ ہزار'), 'PKR 1,500');
  assert.equal(formatRoundTotalsAmount('ڈیڑھ لاکھ'), 'PKR 150,000');
});
test('16 round currency tail colon/PKR/-/Arabic reads whole', () => {
  assert.equal(formatRoundTotalsAmount('1500 روپے:'), 'PKR 1,500');
  assert.equal(formatRoundTotalsAmount('1500 PKR/-'), 'PKR 1,500');
  assert.equal(formatRoundTotalsAmount('1500 روپيہ'), 'PKR 1,500');
});
test('17 round Bengali digits money and stamp read', () => {
  assert.equal(formatRoundTotalsAmount('২৫০০'), 'PKR 2,500');
  assert.equal(roundStampMs('২০২৬-১২-২২T00:00:01Z'), at);
});
test('18 round alternate keys read past null primaries', () => {
  assert.equal(quickCollectRoundTotals([row({ recordedAt: null, recorded_at: at, amount: null, payment_amount: 1500 })], start).total, 1500);
  assert.equal(quickCollectRoundTotals([row({ amount: 'x', amountCents: null, amount_cents: 150000 })], start).total, 1500);
  assert.equal(quickCollectRoundTotals([row({ id: null, paymentId: 'p9' }), row({ id: null, paymentId: 'p9' })], start).count, 1);
});
test('19 round gone حذف flag and void key count nothing', () => {
  assert.equal(quickCollectRoundTotals([row({ voided: 'حذف' })], start).count, 0);
  assert.equal(quickCollectRoundTotals([row({ void: true })], start).count, 0);
});
test('20 round alternate row and total keys read', () => {
  assert.equal(quickCollectRoundTotals([{ id: 'p1', createdAt: at, paymentAmount: 1500 }], start).total, 1500);
  assert.equal(quickCollectRoundTotalsText({ paymentCount: 2, totalAmount: 3000 }), 'Round: 2 · PKR 3,000');
});
