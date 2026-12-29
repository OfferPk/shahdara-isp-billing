// Quick Collect payment-method JS batch — 20 verified fixes.
// Pattern-fake data only (fake customer/shop/methods).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bigWalletMethodIsBigMethod,
  bigWalletMethodOtherMethods,
  bigWalletMethodIsOtherMethod,
  bigWalletMethodPressedState,
} from '../big-wallet-method-buttons.js';
import {
  rememberedPaymentMethod,
  rememberedPaymentMethodOfPayments,
} from '../remembered-method.js';
import {
  formatLedgerMethodRupees,
  formatLedgerMethodPkrTotal,
  ledgerMethodGroup,
  isShopCashLedgerMethod,
  isLedgerMethodFilter,
  normalizeLedgerMethodFilter,
  searchLedgerByMethod,
  ledgerMethodCounts,
  ledgerMethodSummary,
  ledgerMethodDayRangeEmptyText,
} from '../ledger-payment-method.js';

const OFFERED = ['Cash', 'JazzCash', 'Easypaisa', 'NayaPay', 'Bank Transfer', 'Raast', 'Cash at Fake shop'];

test('1 big method: case/space/hyphen spellings are the big method', () => {
  for (const m of ['cash', ' JAZZCASH ', 'jazz-cash', 'EasyPaisa', 'easypaisa']) {
    assert.equal(bigWalletMethodIsBigMethod(m), true, m);
  }
  assert.equal(bigWalletMethodIsBigMethod('Raast'), false);
  assert.equal(bigWalletMethodIsBigMethod(null), false);
});

test('2 other methods: duplicates, blanks, non-strings, big variants dropped', () => {
  assert.deepEqual(
    bigWalletMethodOtherMethods([...OFFERED, 'Raast', 'raast', '', null, 42, 'cash', ' Bank Transfer ']),
    ['NayaPay', 'Bank Transfer', 'Raast', 'Cash at Fake shop'],
  );
  assert.deepEqual(bigWalletMethodOtherMethods(null), []);
});

test('3 isOther: case/space variant of an offered method lights Other', () => {
  assert.equal(bigWalletMethodIsOtherMethod(' bank transfer ', OFFERED, false), true);
  assert.equal(bigWalletMethodIsOtherMethod('RAAST', OFFERED, false), true);
  assert.equal(bigWalletMethodIsOtherMethod('nayapay', OFFERED, false), true);
  assert.equal(bigWalletMethodIsOtherMethod('Cheque', OFFERED, false), false);
  assert.equal(bigWalletMethodIsOtherMethod(' jazzcash ', OFFERED, false), false);
});

test('4 isOther: only real true is cash-family', () => {
  assert.equal(bigWalletMethodIsOtherMethod('Raast', OFFERED, 'false'), true);
  assert.equal(bigWalletMethodIsOtherMethod('Cash at Fake shop', OFFERED, true), false);
});

test('5 pressed state: exactly one aria-pressed, none for damaged value', () => {
  assert.deepEqual(bigWalletMethodPressedState(' jazzcash ', OFFERED, false),
    { Cash: false, JazzCash: true, Easypaisa: false, Other: false });
  assert.deepEqual(bigWalletMethodPressedState('Cash at Fake shop', OFFERED, true),
    { Cash: true, JazzCash: false, Easypaisa: false, Other: false });
  assert.deepEqual(bigWalletMethodPressedState('Raast', OFFERED, false),
    { Cash: false, JazzCash: false, Easypaisa: false, Other: true });
  assert.deepEqual(bigWalletMethodPressedState('Cheque', OFFERED, false),
    { Cash: false, JazzCash: false, Easypaisa: false, Other: false });
  assert.deepEqual(bigWalletMethodPressedState('', OFFERED, false),
    { Cash: false, JazzCash: false, Easypaisa: false, Other: false });
});

test('6 remembered: case/space method returns offered spelling', () => {
  assert.equal(rememberedPaymentMethodOfPayments(
    [{ date: '2026-12-01', id: 1, amount: 1000, method: ' jazzcash ' }], OFFERED), 'JazzCash');
});

test('7 remembered: same-day id tie is natural (10 and p-10 win)', () => {
  assert.equal(rememberedPaymentMethodOfPayments([
    { date: '2026-12-01', id: 9, amount: 1000, method: 'Cash' },
    { date: '2026-12-01', id: 10, amount: 1000, method: 'Raast' },
  ], OFFERED), 'Raast');
  assert.equal(rememberedPaymentMethodOfPayments([
    { date: '2026-12-01', id: 'p-9', amount: 1000, method: 'Cash' },
    { date: '2026-12-01', id: 'p-10', amount: 1000, method: 'Raast' },
  ], OFFERED), 'Raast');
});

test('8 remembered: impossible calendar date is never latest', () => {
  assert.equal(rememberedPaymentMethodOfPayments([
    { date: '2026-12-01', id: 1, amount: 1000, method: 'Cash' },
    { date: '2026-13-99', id: 2, amount: 1000, method: 'Raast' },
    { date: '2026-02-30', id: 3, amount: 1000, method: 'NayaPay' },
  ], OFFERED), 'Cash');
  assert.equal(rememberedPaymentMethodOfPayments(
    [{ date: '2026-13-01', id: 1, amount: 1000, method: 'Cash' }], OFFERED), null);
});

test('9 remembered: Urdu-digit date reads as typed', () => {
  assert.equal(rememberedPaymentMethodOfPayments([
    { date: '۲۰۲۶-۱۱-۰۱', id: 1, amount: 1000, method: 'Raast' },
    { date: '2026-12-01', id: 2, amount: 1000, method: 'Cash' },
  ], OFFERED), 'Cash');
  assert.equal(rememberedPaymentMethodOfPayments([
    { date: '2026-12-01', id: 1, amount: 1000, method: 'Cash' },
    { date: '۲۰۲۶-۱۲-۰۵', id: 2, amount: 1000, method: 'Raast' },
  ], OFFERED), 'Raast');
});

test('10 remembered: voided last payment does not choose the method', () => {
  assert.equal(rememberedPaymentMethodOfPayments([
    { date: '2026-12-01', id: 1, amount: 1000, method: 'Cash' },
    { date: '2026-12-05', id: 2, amount: 1000, method: 'Raast', voided: true },
  ], OFFERED), 'Cash');
});

test('11 remembered: zero/negative/boolean/hex amount is not a payment', () => {
  for (const amount of [0, -500, true, '0x10', [1000]]) {
    assert.equal(rememberedPaymentMethodOfPayments([
      { date: '2026-12-01', id: 1, amount: 1000, method: 'Cash' },
      { date: '2026-12-05', id: 2, amount, method: 'Raast' },
    ], OFFERED), 'Cash', String(amount));
  }
  assert.equal(rememberedPaymentMethodOfPayments([
    { date: '2026-12-01', id: 1, amount: '۱٬۵۰۰'.replace('٬', ','), method: 'Raast' },
  ], OFFERED), 'Raast');
  assert.equal(rememberedPaymentMethod(
    { bills: [{ payments: 'x' }, { payments: [{ date: '2026-12-01', id: 1, amount: 500, method: 'Cash' }] }] },
    OFFERED), 'Cash');
});

test('12 ledger format: plain decimal only, Urdu/grouped read, no -0', () => {
  for (const v of [true, '0x10', '1e3', [1500], '', null]) {
    assert.equal(formatLedgerMethodRupees(v), 'Rs 0', String(v));
  }
  assert.equal(formatLedgerMethodRupees('۱۵۰۰'), 'Rs 1,500');
  assert.equal(formatLedgerMethodRupees('1,500'), 'Rs 1,500');
  assert.equal(formatLedgerMethodRupees(-0.4), 'Rs 0');
  assert.equal(formatLedgerMethodPkrTotal('۴۵۰۰'), 'PKR 4,500');
  assert.equal(formatLedgerMethodPkrTotal(true), 'PKR 0');
});

test('13 ledger group: spaced wallet spellings keep their group', () => {
  assert.equal(ledgerMethodGroup('Jazz Cash'), 'jazzcash');
  assert.equal(ledgerMethodGroup('Easy Paisa'), 'easypaisa');
  assert.equal(ledgerMethodGroup('Naya Pay'), 'nayapay');
  assert.equal(ledgerMethodGroup('jazz-cash'), 'jazzcash');
  assert.equal(ledgerMethodGroup('Cheque'), 'other');
});

test('14 ledger filter: Raast and spaced labels normalize to their group', () => {
  assert.equal(normalizeLedgerMethodFilter('Raast'), 'bank_transfer');
  assert.equal(normalizeLedgerMethodFilter('Jazz Cash'), 'jazzcash');
  assert.equal(normalizeLedgerMethodFilter('Easy Paisa'), 'easypaisa');
  assert.equal(normalizeLedgerMethodFilter('Cheque'), 'all');
  assert.equal(isLedgerMethodFilter('raast'), true);
  assert.equal(isLedgerMethodFilter('Cheque'), false);
  assert.equal(isLedgerMethodFilter('all'), true);
});

test('15 ledger summary: Urdu/grouped read, bool/hex/negative never subtract, count positive only (batch20)', () => {
  assert.deepEqual(ledgerMethodSummary([
    { id: 'a', amount: '1,500' }, { id: 'b', amount: '۱۵۰۰' },
    { id: 'c', amount: true }, { id: 'd', amount: '0x10' },
    { id: 'e', amount: -500 },
  ]), { count: 4, total: 3000 });
});

test('16 ledger summary: duplicate id once, string-voided excluded', () => {
  assert.deepEqual(ledgerMethodSummary([
    { id: 1, amount: 1000 }, { id: 1, amount: 1000 },
    { id: 2, amount: 500, voided: 'true' },
  ]), { count: 1, total: 1000 });
});

test('17 ledger counts: duplicate id once, partition still sums', () => {
  const counts = ledgerMethodCounts([
    { id: 1, method: 'Cash' }, { id: 1, method: 'Cash' }, { id: 2, method: 'Raast' },
  ]);
  assert.equal(counts.total, 2);
  assert.equal(counts.cash + counts.bank_transfer, counts.total);
});

test('18 ledger range: Urdu bounds read, bad grouping rejected', () => {
  assert.equal(ledgerMethodDayRangeEmptyText('cash', '', '۱۵۰۰', '۳۰۰۰'),
    'No Cash entries between Rs 1,500 and Rs 3,000.');
  assert.equal(ledgerMethodDayRangeEmptyText('cash', '', '1,50,0', null),
    'No Cash entries.');
  assert.equal(ledgerMethodDayRangeEmptyText('cash', '', 'Rs 1,500', null),
    'No Cash entries of Rs 1,500 or more.');
});

test('19 shop cash: a shop must be named', () => {
  assert.equal(isShopCashLedgerMethod('Cash at Fake shop'), true);
  assert.equal(isShopCashLedgerMethod('Cash at shop'), false);
  assert.equal(ledgerMethodGroup('Cash at shop'), 'other');
  assert.equal(ledgerMethodGroup('Cash at Fake shop'), 'cash');
});

test('20 ledger search: duplicate id listed once, id-less kept', () => {
  const rows = searchLedgerByMethod([
    { id: 1, method: 'Cash' }, { id: 1, method: 'Cash' },
    { method: 'Cash' }, { method: 'Cash' }, { id: 2, method: 'Raast' },
  ], 'cash');
  assert.equal(rows.length, 3);
});
