// Quick Collect cash JS batch — cash-reconciliation, cash-in-hand,
// cash-change-calculator, denomination-count guards. Pattern-fake
// data only; no real customer, amount, or date from the ledger.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cashChangeFigureCents, cashChangeLineText, formatCashChangeAmount } from '../cash-change-calculator.js';
import {
  normalizeCashReceipt, normalizeCashReceipts, normalizeCashLimitSettings,
  sumCashInHand, validCashDate, cashInHandCsv, formatCashCents,
} from '../cash-in-hand.js';
import {
  validCashReconDate, validCashReconMonth, normalizeCashRecon,
  lockCashRecon, verifyAgainstSnapshot, cashReconCsv,
} from '../cash-reconciliation.js';
import {
  buildDenominationCount, compareDenominationCount,
  denominationCountMatchesCounted, attachDenominationCountToHandover,
  PKR_DENOMINATIONS, denominationCountSummaryText,
} from '../denomination-count.js';

const receipt = { id: 'P-FAKE-1', date: '2026-12-18', amount: 1000, method: 'cash', customerName: 'Fake A', collectorName: 'Ali' };
const recon = { id: 'CR-FAKE-1', month: '2026-12', date: '2026-12-31', operator: 'Fake Op', ledgerCash: 1000, counted: 400, deposited: 400, inHand: 200 };

test('1 cash-change: Urdu and Arabic-Indic digits read as the typed figure', () => {
  assert.equal(cashChangeFigureCents('۵۰۰۰'), 500000);
  assert.equal(cashChangeFigureCents('٥٠٠٠'), 500000);
  assert.equal(cashChangeLineText('۵۰۰۰', '۳۰۰۰'), 'Change due: PKR 2,000');
});

test('2 cash-change: hex, binary, exponent, array, and malformed commas are not amounts', () => {
  for (const bad of ['0x10', '0b101', '0o17', '1e3', [500], '1,2,3', '1,,000', {}]) {
    assert.equal(cashChangeFigureCents(bad), null, String(bad));
  }
  assert.equal(cashChangeFigureCents('5,000'), 500000);
});

test('3 cash-change: overflow refused and paisa fraction converts exactly', () => {
  assert.equal(cashChangeFigureCents('99999999999999999999'), null);
  assert.equal(cashChangeFigureCents('1.005'), 101);
  assert.equal(cashChangeFigureCents('2.675'), 268);
});

test('4 cash-change format: boolean, null, blank, array, negative, overflow print nothing', () => {
  for (const bad of [true, null, '', [], -500, 1e20, NaN]) {
    assert.equal(formatCashChangeAmount(bad), '', String(bad));
  }
  assert.equal(formatCashChangeAmount(200000), 'PKR 2,000');
});

test('5 cash-in-hand: the same payment id supplied twice counts once', () => {
  const sum = sumCashInHand([receipt, { ...receipt }], { date: '2026-12-18' });
  assert.equal(sum.receiptCount, 1);
  assert.equal(sum.heldCents, 100000);
  assert.equal(normalizeCashReceipts([{ ...receipt, id: undefined, paymentId: 'P-FAKE-9' },
    { ...receipt, id: undefined, paymentId: 'P-FAKE-9' }]).length, 1);
  // Rows with no id cannot be told apart and still all count.
  assert.equal(normalizeCashReceipts([{ date: '2026-12-18', amount: 100 },
    { date: '2026-12-18', amount: 100 }]).length, 2);
});

test('6 cash-in-hand amount: Urdu digits work, hex/exponent refuse, digit-string cents work', () => {
  assert.equal(normalizeCashReceipt({ date: '2026-12-18', amount: '۱۰۰۰' }).amountCents, 100000);
  assert.equal(normalizeCashReceipt({ date: '2026-12-18', amount: '0x10' }), null);
  assert.equal(normalizeCashReceipt({ date: '2026-12-18', amount: '1e3' }), null);
  assert.equal(normalizeCashReceipt({ date: '2026-12-18', amountCents: '۵۰۰۰۰' }).amountCents, 50000);
});

test('7 cash-in-hand amount: fractional, negative, or overflow cents refuse the row', () => {
  assert.equal(normalizeCashReceipt({ date: '2026-12-18', amountCents: 100.6 }), null);
  assert.equal(normalizeCashReceipt({ date: '2026-12-18', amountCents: -5, amount: 100 }), null);
  assert.equal(normalizeCashReceipt({ date: '2026-12-18', amountCents: 1e20 }), null);
  assert.equal(normalizeCashReceipt({ date: '2026-12-18', amount: true }), null);
});

test('8 cash-in-hand: voided/cancelled/archived and string-false cash never count', () => {
  for (const extra of [{ voided: 'true' }, { status: 'voided' }, { status: 'Cancelled' },
    { status: 'archived' }, { deleted: true }, { isCash: 'false' }]) {
    assert.equal(normalizeCashReceipt({ ...receipt, ...extra }), null, JSON.stringify(extra));
  }
});

test('9 cash-in-hand date: Urdu-digit date works, array and year-zero refuse', () => {
  assert.equal(validCashDate('۲۰۲۶-۱۲-۱۸'), true);
  assert.equal(validCashDate(['2026-12-18']), false);
  assert.equal(validCashDate('0000-01-01'), false);
  assert.equal(normalizeCashReceipt({ ...receipt, date: '۲۰۲۶-۱۲-۱۸' }).date, '2026-12-18');
});

test('10 cash-in-hand limit: sub-cent limit is no limit, Urdu limit works, hex refuses', () => {
  assert.equal(normalizeCashLimitSettings({ limitCents: 0.4 }).limitCents, null);
  assert.equal(normalizeCashLimitSettings({ limit: 0.001 }).limitCents, null);
  assert.equal(normalizeCashLimitSettings({ limit: '۵۰۰۰' }).limitCents, 500000);
  assert.equal(normalizeCashLimitSettings({ limit: '0x10' }).limitCents, null);
  assert.equal(normalizeCashLimitSettings({ limitCents: '500000' }).limitCents, 500000);
});

test('11 cash-in-hand collector filter ignores case and extra spaces', () => {
  assert.equal(sumCashInHand([receipt], { collector: ' ali ' }).receiptCount, 1);
  assert.equal(sumCashInHand([{ ...receipt, collectorName: 'Ali  Raza' }], { collector: 'ali raza' }).receiptCount, 1);
});

test('12 cash-in-hand CSV: formula cells defused and CR quoted; format guards overflow', () => {
  const csv = cashInHandCsv([{ date: '2026-12-18', amount: 100, customerName: '=cmd', collectorName: '@x' }]);
  assert.match(csv, /'=cmd,'@x/);
  assert.match(cashInHandCsv([{ date: '2026-12-18', amount: 100, customerName: 'a\rb' }]), /"a\rb"/);
  assert.equal(formatCashCents(1e20), '—');
  assert.equal(formatCashCents(-40), '-Rs. 0.40');
});

test('13 reconciliation date: month 00 and month 13 are not dates, Urdu date/month work', () => {
  assert.equal(validCashReconDate('2026-13-01'), null);
  assert.equal(validCashReconDate('2026-00-10'), null);
  assert.equal(validCashReconDate('۲۰۲۶-۱۲-۳۱'), '2026-12-31');
  assert.equal(validCashReconMonth('۲۰۲۶-۱۲'), '2026-12');
});

test('14 reconciliation money: plain and Urdu string figures work, hex refuses', () => {
  assert.equal(normalizeCashRecon({ ...recon, ledgerCash: '1,000' }).ledgerCashCents, 100000);
  assert.equal(normalizeCashRecon({ ...recon, ledgerCash: '۱۰۰۰' }).ledgerCashCents, 100000);
  assert.equal(normalizeCashRecon({ ...recon, ledgerCash: '0x10' }), null);
  assert.equal(normalizeCashRecon({ ...recon, ledgerCash: true }), null);
});

test('15 reconciliation money: fractional or overflow cents refuse, no silent fallback', () => {
  assert.equal(normalizeCashRecon({ ...recon, ledgerCashCents: 100.5 }), null);
  assert.equal(normalizeCashRecon({ ...recon, ledgerCashCents: 1e20 }), null);
  assert.equal(normalizeCashRecon({ ...recon, countedCents: Number.MAX_SAFE_INTEGER,
    depositedCents: Number.MAX_SAFE_INTEGER, inHandCents: 0 }), null);
});

test('16 reconciliation lock: capital Locked honoured, lock before record date refused, id trimmed', () => {
  assert.equal(normalizeCashRecon({ ...recon, status: 'Locked', lockedDate: '2026-12-31' }).status, 'locked');
  assert.equal(normalizeCashRecon({ ...recon, status: 'locked', lockedDate: '2026-12-01' }), null);
  assert.equal(lockCashRecon([recon], ' CR-FAKE-1 ', '2026-12-31')[0].status, 'locked');
  assert.equal(lockCashRecon([recon], 'CR-FAKE-1', '2026-01-01')[0].status, 'open');
});

test('17 reconciliation snapshot and CSV: negative snapshot no answer, formula defused', () => {
  assert.equal(verifyAgainstSnapshot(recon, -500), null);
  assert.equal(verifyAgainstSnapshot(recon, 100000).agrees, true);
  assert.match(cashReconCsv([{ ...recon, operator: '=cmd', explanation: '@x' }]), /'@x,'=cmd/);
});

test('18 denomination count: boolean, null, blank, hex, exponent, array counts invalid; Urdu works', () => {
  for (const bad of [true, null, '', '0x10', '1e2', [3]]) {
    const sheet = buildDenominationCount({ 'note-100': bad });
    assert.equal(sheet.total, 0, String(bad));
    assert.deepEqual(sheet.invalid, ['note-100']);
  }
  assert.equal(buildDenominationCount({ 'note-100': '۳' }).total, 300);
  assert.equal(buildDenominationCount({ ' NOTE-100 ': 2 }).total, 200);
});

test('19 denomination duplicate rows add up and invalid ids report once', () => {
  const sheet = buildDenominationCount([
    { id: 'note-100', count: 2 }, { id: 'note-100', count: 3 },
    { id: 'note-2000', count: 1 }, { id: 'note-2000', count: 1 },
  ]);
  assert.equal(sheet.total, 500);
  assert.equal(sheet.pieces, 5);
  assert.deepEqual(sheet.invalid, ['note-2000']);
  assert.equal(buildDenominationCount({ 'note-5000': 1e15 }).invalid.length, 1);
});

test('20 denomination compare: unusable expected gives no verdict, catalogue frozen, array handover untouched', () => {
  for (const bad of [true, null, -500, '0x10']) {
    assert.equal(compareDenominationCount({ 'note-100': 1 }, bad).difference, null, String(bad));
    assert.equal(denominationCountMatchesCounted({}, bad), false, String(bad));
  }
  assert.equal(compareDenominationCount({ 'note-100': 1 }, '۱۰۰').status, 'balanced');
  assert.equal(Object.isFrozen(PKR_DENOMINATIONS[0]), true);
  const arr = [1, 2];
  assert.equal(attachDenominationCountToHandover(arr, { 'coin-1': 1 }), arr);
  assert.match(denominationCountSummaryText({}, 500), /difference: Rs\. -500/);
});
