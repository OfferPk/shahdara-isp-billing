// Slot 3 Quick Collect re-audit pin: quick amount buttons, amount
// keypad and still-owes line. Pattern-fake dummy data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { packagePriceForCustomer, resolveQuickAmount, packageChipLabel, dedupeQuickAmountChips } from '../quick-amount-buttons.js';
import { amountKeypadApplyKey, amountKeypadLabel, amountKeypadDigitsOf, amountKeypadIsDigit, amountKeypadAppendDigit, amountKeypadBackspace } from '../quick-collect-amount-keypad.js';
import { stillOwesIsStrictMonth, stillOwesCents, stillOwesLineText } from '../quick-collect-still-owes.js';

const cust = (bills, extra = {}) => ({ id: '12', bills, ...extra });
const alloc = (m) => ({ forMonth: (_i, mo) => ({ balanceDueCents: m[mo] ?? 0 }) });

test('1 selling amount currency spellings read, grouped/exponent refused', () => {
  assert.equal(packagePriceForCustomer({ monthlySellingAmount: 'Rs. 1500/-' }, []), 1500);
  assert.equal(packagePriceForCustomer({ monthlySellingAmount: '۱۵۰۰ روپے' }, []), 1500);
  assert.equal(packagePriceForCustomer({ monthlySellingAmount: 'Rs. 1,500' }, []), null);
  assert.equal(packagePriceForCustomer({ monthlySellingAmount: '1.5e3' }, []), null);
});
test('2 Urdu and compound placeholder package names no package', () => {
  assert.equal(packagePriceForCustomer({ packageSpeed: 'نامعلوم' }, [{ label: 'نامعلوم', price: 1500 }]), null);
  assert.equal(packagePriceForCustomer({ packageSpeed: 'N.A. / نامعلوم' }, [{ label: 'N.A. / نامعلوم', price: 1500 }]), null);
});
test('3 Arabic-script letter variants match the Urdu package row', () => {
  assert.equal(packagePriceForCustomer({ packageSpeed: 'بنيادي ٥' }, [{ label: 'بنیادی 5', price: 1500 }]), 1500);
  assert.equal(packagePriceForCustomer({ packageSpeed: 'خدمة' }, [{ label: 'خدمہ', price: 1500 }]), 1500);
});
test('4 resolve separators and currency numeric type', () => {
  assert.equal(resolveQuickAmount('full-dues', { fullDues: 1500 }), 1500);
  assert.equal(resolveQuickAmount('package price', { packagePrice: 2000 }), 2000);
  assert.equal(resolveQuickAmount('Rs. 500', {}), 500);
});
test('5 chip label and dedupe read currency values', () => {
  assert.equal(packageChipLabel('Rs. 1500/-'), 'Package (Rs 1,500)');
  assert.equal(dedupeQuickAmountChips([{ value: 1000 }, { value: 'Rs. 1000/-' }, { value: 500 }]).length, 2);
});
test('6 catalogue price currency spelling reads, grouped refused', () => {
  assert.equal(packagePriceForCustomer({ packageSpeed: 'Basic' }, [{ label: 'Basic', price: '۱۵۰۰ روپے' }]), 1500);
  assert.equal(packagePriceForCustomer({ packageSpeed: 'Basic' }, [{ label: 'Basic', price: 'Rs. 1,500' }]), null);
});
test('7 clear Urdu and punctuation spellings, capitalised word stays unknown', () => {
  assert.equal(amountKeypadApplyKey('1500', 'صاف'), '');
  assert.equal(amountKeypadApplyKey('1500', 'clear!'), '');
  assert.equal(amountKeypadLabel('صاف'), 'C');
  assert.equal(amountKeypadApplyKey('1500', 'Clear'), '1500');
});
test('8 backspace DEL, arrow and Urdu spellings', () => {
  assert.equal(amountKeypadApplyKey('1500', 'DEL'), '150');
  assert.equal(amountKeypadApplyKey('1500', '←'), '150');
  assert.equal(amountKeypadApplyKey('1500', 'واپس'), '150');
  assert.equal(amountKeypadLabel('DEL'), '⌫');
});
test('9 valid western/lakh grouping reads, damaged grouping refused', () => {
  assert.equal(amountKeypadDigitsOf('1,50,000'), '150000');
  assert.equal(amountKeypadDigitsOf('1,500'), '1500');
  assert.equal(amountKeypadDigitsOf('1,0,00'), '');
  assert.equal(amountKeypadDigitsOf('1٬0٬00'), '');
});
test('10 digit key ride-along marks fold', () => {
  assert.equal(amountKeypadIsDigit('۵ـ'), true);
  assert.equal(amountKeypadIsDigit('؜5'), true);
  assert.equal(amountKeypadAppendDigit('150', '۵ـ'), '1505');
});
test('11 clock and percent spellings never merge digits', () => {
  assert.equal(amountKeypadDigitsOf('15:00'), '');
  assert.equal(amountKeypadDigitsOf('1500%'), '');
  assert.equal(amountKeypadDigitsOf('1500'), '1500');
});
test('12 fullwidth decimal drops paisa, fullwidth currency reads', () => {
  assert.equal(amountKeypadDigitsOf('1500．50'), '1500');
  assert.equal(amountKeypadDigitsOf('Ｒｓ．１５００'), '1500');
});
test('13 append/backspace on damaged-grouping current figure', () => {
  assert.equal(amountKeypadAppendDigit('1,0,00', '5'), '5');
  assert.equal(amountKeypadAppendDigit('1,50,000', '5'), '1500005');
  assert.equal(amountKeypadBackspace('1,0,00'), '');
});
test('14 month slash/dot separators canonicalise and dedupe', () => {
  assert.equal(stillOwesIsStrictMonth('2026/09'), true);
  assert.equal(stillOwesIsStrictMonth('2026.13'), false);
  assert.equal(stillOwesCents(cust([{ month: '2026/09' }, { month: '2026-09' }]), alloc({ '2026-09': 150000 }), 0), 150000);
});
test('15 Urdu gone customer gets no line', () => {
  assert.equal(stillOwesCents(cust([{ month: '2026-09' }], { archived: 'ہاں' }), alloc({ '2026-09': 150000 }), 0), null);
  assert.equal(stillOwesCents(cust([{ month: '2026-09' }], { status: 'منسوخ' }), alloc({ '2026-09': 150000 }), 0), null);
});
test('16 Urdu/punctuation gone bills skip, readable bill counts', () => {
  assert.equal(stillOwesCents(cust([{ month: '2026-09', voided: 'ہاں' }, { month: '2026-10', status: 'cancelled!' }, { month: '2026-11' }]), alloc({ '2026-09': 150000, '2026-10': 150000, '2026-11': 200000 }), 0), 200000);
});
test('17 hash customer id canonicalises, Urdu placeholder id is no line', () => {
  assert.equal(stillOwesCents({ id: '#12', bills: [{ month: '2026-09' }] }, { forMonth: (id) => ({ balanceDueCents: id === '12' ? 150000 : 0 }) }, 0), 150000);
  assert.equal(stillOwesCents({ id: 'نامعلوم', bills: [{ month: '2026-09' }] }, alloc({ '2026-09': 150000 }), 0), null);
});
test('18 line cents field read separately, string rupee figure stays unusable', () => {
  const damaged = { stillOwedCents: 150000 };
  Object.defineProperty(damaged, 'stillOwed', { get() { throw new Error('x'); } });
  assert.equal(stillOwesLineText({ stillOwedCents: 150000 }), 'Bill dues still owed PKR 1,500');
  assert.equal(stillOwesLineText(damaged), 'Bill dues still owed PKR 1,500');
  assert.equal(stillOwesLineText({ stillOwed: '1500' }), '');
});
test('19 damaged balance field skips that month only', () => {
  const cents = stillOwesCents(cust([{ month: '2026-09' }, { month: '2026-10' }]), {
    forMonth: (_i, mo) => {
      if (mo === '2026-09') { const o = {}; Object.defineProperty(o, 'balanceDueCents', { get() { throw new Error('x'); } }); return o; }
      return { balanceDueCents: 200000 };
    },
  }, 0);
  assert.equal(cents, 200000);
});
test('20 punctuation and yes-dot gone flags get no line', () => {
  assert.equal(stillOwesCents(cust([{ month: '2026-09' }], { status: 'archived.' }), alloc({ '2026-09': 150000 }), 0), null);
  assert.equal(stillOwesCents(cust([{ month: '2026-09' }], { archived: 'yes.' }), alloc({ '2026-09': 150000 }), 0), null);
});
