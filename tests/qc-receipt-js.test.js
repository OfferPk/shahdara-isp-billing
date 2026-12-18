// Quick Collect receipt JS batch — pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { formatReceiptMoney, firstFiniteRemainingPayable, netArrearsBalanceRupees } from '../receipt-money.js';
import { receiptPreviewFigureCents, formatReceiptPreviewAmount, normalizeReceiptPreview, receiptPreviewMatchesReceipt, receiptPreviewLineText, receiptPreviewHtml } from '../receipt-preview.js';
import { receiptShareDraftFor, receiptShareDraftMatchesReceipt, receiptShareDraftLineText, receiptShareDraftFigureCents, formatReceiptShareDraftAmount } from '../receipt-share-draft.js';
import { generateReceiptNumber, shortReceiptNumber, buildReceiptPaymentHistory } from '../receipt.js';

const previewBase = { customerName: 'Fake Customer', customerNumber: '0012', area: 'Fake Mohalla, Fake Zone', amount: 1500, method: 'Cash', receiptNumber: '#0276', date: '2026-12-18', billMonth: '2026-12' };
const draftReceipt = { receiptNumber: 'RCPT-FAKE-1', customerName: 'Fake Customer', customerNumber: 12, amount: 1500, method: 'Cash', date: '2026-12-18', month: '2026-12', phone: '03000000000' };

test('1 money format: bool/hex/exponent/array/blank is not money; Urdu/grouped reads; sub-cent rounds', () => {
  for (const bad of [true, false, '0x10', '1e3', [1500], '  ', {}]) assert.equal(formatReceiptMoney(bad), '—');
  assert.equal(formatReceiptMoney('۱۵۰۰'), 'PKR 1,500');
  assert.equal(formatReceiptMoney('1,500.50'), 'PKR 1,500.50');
  assert.equal(formatReceiptMoney(0.001), 'PKR 0');
});
test('2 firstFinite: blank/bool/hex/array/negative skipped to real fallback', () => {
  for (const bad of ['', ' ', true, '0x10', [], -200]) {
    assert.equal(firstFiniteRemainingPayable({ payableRemaining: bad, newTotalDues: 500 }), 500);
  }
  assert.equal(firstFiniteRemainingPayable({ payableRemaining: '۵۰۰' }), 500);
});
test('3 netArrears: negative/fractional balanceDueCents clamped/rounded', () => {
  assert.equal(netArrearsBalanceRupees({ balanceDueCents: -5000 }), 0);
  assert.equal(netArrearsBalanceRupees({ balanceDueCents: 150.5 }), 1.51);
});
test('4 netArrears gross: blank/bool/hex is unknown, Urdu reads', () => {
  for (const bad of ['', true, '0x3e8', [1000]]) assert.equal(netArrearsBalanceRupees({ arrearsBreakdown: { balanceDue: bad } }), null);
  assert.equal(netArrearsBalanceRupees({ arrearsBreakdown: { balanceDue: '۱۰۰۰' } }), 1000);
});
test('5 netArrears waivers: bool/hex ignored, Urdu waiver nets', () => {
  assert.equal(netArrearsBalanceRupees({ arrearsBreakdown: { balanceDue: 1000 }, concessionAmount: true, referralCreditAmount: '0x10' }), 1000);
  assert.equal(netArrearsBalanceRupees({ arrearsBreakdown: { balanceDue: 1000 }, concessionAmount: '۲۰۰' }), 800);
});
test('6 preview cents: hex/exponent/array rejected, Urdu/grouped reads', () => {
  for (const bad of ['0x10', '1e3', [1500], true]) assert.equal(receiptPreviewFigureCents(bad), null);
  assert.equal(receiptPreviewFigureCents('۱۵۰۰'), 150000);
  assert.equal(receiptPreviewFigureCents('1,500'), 150000);
});
test('7 preview amount format: bool/hex/array blank, fractional cents round', () => {
  for (const bad of [true, '0x10', [150]]) assert.equal(formatReceiptPreviewAmount(bad), '');
  assert.equal(formatReceiptPreviewAmount(150.5), 'PKR 1.51');
});
test('8 preview normalize: Urdu amount + numeric receipt number; zero customer number blank', () => {
  const p = normalizeReceiptPreview({ ...previewBase, amount: '۱۵۰۰', receiptNumber: 276 });
  assert.equal(p.amountCents, 150000); assert.equal(p.receiptNumber, '276');
  assert.equal(normalizeReceiptPreview({ ...previewBase, customerNumber: '000' }).customerNumber, '');
  assert.equal(normalizeReceiptPreview({ ...previewBase, customerNumber: '۰۰۱۲' }).customerNumber, '0012');
});
test('9 preview match: leading-zero customer, method case/space, area spacing agree', () => {
  const p = normalizeReceiptPreview(previewBase);
  const receipt = { customerName: 'Fake Customer', customerId: '12', paidAmount: 1500, paymentMethod: ' cash ', receiptSequence: 276, paymentDate: '2026-12-18', servicePeriodStart: '2026-12-01', area: 'Fake Mohalla,Fake Zone', salesTaxCents: null };
  assert.equal(receiptPreviewMatchesReceipt(p, receipt), true);
  assert.equal(receiptPreviewMatchesReceipt(p, { ...receipt, receiptSequence: true, receiptNumber: '#0276' }), true);
});
test('10 preview line/html: incomplete preview prints nothing, never undefined', () => {
  assert.equal(receiptPreviewLineText({}), '');
  assert.equal(receiptPreviewHtml({}), '');
  assert.equal(receiptPreviewLineText({ ...normalizeReceiptPreview(previewBase), amountCents: 0 }), '');
});
test('11 preview line/html: stale amount/remaining text never prints over cents', () => {
  const p = { ...normalizeReceiptPreview({ ...previewBase, remainingBalanceCents: 30000 }), amountText: 'PKR 9,999', remainingBalanceText: 'PKR 9,999' };
  assert.match(receiptPreviewLineText(p), /Amount: PKR 1,500/);
  assert.match(receiptPreviewLineText(p), /Remaining balance: PKR 300/);
  assert.doesNotMatch(receiptPreviewHtml(p), /9,999/);
});
test('12 share draft cents: hex/exponent/array rejected, Urdu/grouped reads', () => {
  for (const bad of ['0x5dc', '1e3', [1500]]) assert.equal(receiptShareDraftFigureCents(bad), null);
  assert.equal(receiptShareDraftFigureCents('۱۵۰۰'), 150000);
  assert.equal(formatReceiptShareDraftAmount('0x10'), '0');
});
test('13 share draft: zero/negative amount yields no draft', () => {
  assert.equal(receiptShareDraftFor({ ...draftReceipt, amount: 0 }, 'Fake text'), null);
  assert.equal(receiptShareDraftFor({ ...draftReceipt, amount: -500 }, 'Fake text'), null);
});
test('14 share draft split: duplicate leg numbers refused, duplicate method once', () => {
  const legs = [{ method: 'Cash', receiptNumber: 'RCPT-A', amount: 1000 }, { method: 'cash', receiptNumber: 'RCPT-B', amount: 500 }];
  const ok = receiptShareDraftFor({ ...draftReceipt, splitTender: { legs, totalReceivedCents: 150000, date: '2026-12-18', month: '2026-12' } }, 'Fake text');
  assert.equal(ok.method, 'Cash');
  const dup = receiptShareDraftFor({ ...draftReceipt, splitTender: { legs: [legs[0], { ...legs[1], receiptNumber: 'rcpt-a' }], totalReceivedCents: 150000, date: '2026-12-18', month: '2026-12' } }, 'Fake text');
  assert.equal(dup, null);
});
test('15 share draft split: total disagreeing with leg amounts refused', () => {
  const legs = [{ method: 'Cash', receiptNumber: 'RCPT-A', amount: 1000 }, { method: 'JazzCash', receiptNumber: 'RCPT-B', amount: 500 }];
  assert.equal(receiptShareDraftFor({ ...draftReceipt, splitTender: { legs, totalReceivedCents: 999999, date: '2026-12-18', month: '2026-12' } }, 'Fake text'), null);
});
test('16 share draft customer number: bool/object/float/zero blank, Urdu reads', () => {
  for (const bad of [true, {}, 12.5, '000']) assert.equal(receiptShareDraftFor({ ...draftReceipt, customerNumber: bad }, 'Fake text').customerNumber, '');
  assert.equal(receiptShareDraftFor({ ...draftReceipt, customerNumber: '۰۰۱۲' }, 'Fake text').customerNumber, '0012');
});
test('17 share draft line/match: incomplete draft blank, missing receiptNumbers no crash', () => {
  assert.equal(receiptShareDraftLineText({ customerName: 'Fake' }), '');
  assert.equal(receiptShareDraftMatchesReceipt({ text: 'Fake text', receiptNumber: 'RCPT-FAKE-1' }, draftReceipt), false);
});
test('18 generateReceiptNumber: invalid date/customer/id never invents segments; Urdu customer reads', () => {
  assert.equal(generateReceiptNumber({ customerNumber: 12, paymentDate: '2026-13-45', paymentId: 'fake1', billMonth: '2026-12' }), 'REC-2612-0012-AKE1');
  assert.equal(generateReceiptNumber({ customerNumber: true, paymentDate: 'bad', paymentId: true, billMonth: '2026-13' }), 'REC-2601-0000-1001');
  assert.equal(generateReceiptNumber({ customerNumber: '۰۰۱۲', paymentDate: '2026-12-18', paymentId: 'fake1' }), 'REC-2612-0012-AKE1');
});
test('19 shortReceiptNumber: zero/unsafe sequence stays full form', () => {
  assert.equal(shortReceiptNumber('RCPT-12-202612-000'), 'RCPT-12-202612-000');
  assert.equal(shortReceiptNumber('RCPT-12-202612-03'), 'RCPT-3');
});
test('20 history: duplicate payment once; bool/hex amount 0, Urdu amount reads', () => {
  const pay = { id: 'fake-pay-1', date: '2026-11-05', amount: '۱۵۰۰', method: 'Cash', receiptNumber: 'RCPT-FAKE-1' };
  const customer = { bills: [
    { month: '2026-11', payments: [pay, { ...pay }] },
    { month: '2026-10', payments: [{ id: 'fake-pay-2', date: '2026-10-05', amount: true, method: 'Cash' }, { id: 'fake-pay-3', date: '2026-10-04', amount: '0x10', method: 'Cash' }] },
  ] };
  const history = buildReceiptPaymentHistory(customer, null, '');
  assert.deepEqual(history.map((r) => r.amount), [1500, 0, 0]);
});
