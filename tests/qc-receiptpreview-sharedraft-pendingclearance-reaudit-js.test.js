import test from 'node:test';
import assert from 'node:assert/strict';
import * as prev from '../receipt-preview.js';
import * as share from '../receipt-share-draft.js';
import * as pend from '../pending-clearance-flag.js';
let n = 0;
function chk(name, cond) { n++; test(`${n} ${name}`, () => assert.equal(cond(), true)); }
const D = '2026-12-19';
const base = { customerName: 'Fake Customer', customerNumber: 12, area: 'Fake Mohalla, Zone 1', amount: 1500, amountWords: 'One thousand five hundred', salesTaxCents: 19500, method: 'Cash', receiptNumber: '#0276', date: D, billMonth: '2026-12', remainingBalanceCents: 30000 };
const receipt = { receiptNumber: 'RCPT-FAKE-1', customerName: 'Fake Customer', customerNumber: 12, amount: 1500, method: 'Cash', date: '2026-12-18', month: '2026-12', phone: '03000000000' };
const TAT = '\u0640', SHY = '\u00ad';
// Preview 1-7
chk('p1 placeholder variants', () => prev.normalizeReceiptPreview({ ...base, customerName: 'Ｎ／Ａ' }) === null
  && prev.normalizeReceiptPreview({ ...base, customerName: `not${TAT} set` }) === null
  && prev.normalizeReceiptPreview({ ...base, method: `n${SHY}/a` })?.method === 'Cash'
  && prev.normalizeReceiptPreview({ ...base, area: 'Ｎ／Ａ, —' })?.area === 'Not recorded'
  && prev.normalizeReceiptPreview({ ...base, amountWords: 'ｎｏｎｅ' })?.amountWords === '');
chk('p2 absurd+fractional format', () => prev.normalizeReceiptPreview({ ...base, amount: 100000001 }) === null
  && prev.normalizeReceiptPreview({ ...base, salesTaxCents: 10000000001 })?.salesTaxCents === null
  && prev.normalizeReceiptPreview({ ...base, remainingBalanceCents: 10000000001 })?.remainingBalanceCents === null
  && prev.formatReceiptPreviewAmount(150050.5) === '' && prev.formatReceiptPreviewAmount(10000000001) === '');
chk('p3 lakh+arabic decimal', () => prev.receiptPreviewFigureCents('1,00,000') === 10000000
  && prev.receiptPreviewFigureCents('1500\u066b50') === 150050
  && prev.receiptPreviewFigureCents('1,0,000') === null);
chk('p4 gone refuse', () => ['voided', 'Deleted', 'archived', 'cancelled', 'inactive', `void${TAT}ed`, 'ＶＯＩＤＥＤ'].every((s) => prev.normalizeReceiptPreview({ ...base, status: s }) === null)
  && prev.receiptPreviewFor({ customer: { name: 'Fake Customer', customerNumber: 12, status: 'deleted' }, area: base.area, amount: 1500, method: 'Cash', receiptNumber: '#0276', date: D, billMonth: '2026-12' }) === null);
chk('p5 throwing getters', () => {
  const bad = { ...base }; Object.defineProperty(bad, 'customerName', { get() { throw new Error('x'); } });
  const badCust = {}; Object.defineProperty(badCust, 'name', { get() { throw new Error('x'); } });
  return prev.normalizeReceiptPreview(bad) === null
    && prev.receiptPreviewFor({ customer: badCust, amount: 1500, receiptNumber: '#1', date: D, billMonth: '2026-12' }) === null;
});
chk('p6 date canonical+absurd year', () => prev.normalizeReceiptPreview({ ...base, date: '2026\uff0d12\uff0d19', billMonth: `2026${TAT}-12` })?.date === D
  && prev.normalizeReceiptPreview({ ...base, date: '9999-12-19' }) === null
  && prev.normalizeReceiptPreview({ ...base, billMonth: '1899-12' }) === null);
const goodPrev = prev.normalizeReceiptPreview(base);
chk('p7 match canonical+forged absurd', () => prev.receiptPreviewMatchesReceipt(goodPrev, { customerName: 'Fake Customer', customerId: '１２', paidAmount: '1,500', paymentMethod: 'Ｃａｓｈ', receiptSequence: '０２７６', paymentDate: D, servicePeriodStart: '2026-12-01', area: 'Fake Mohalla, Zone 1, —', salesTaxCents: 19500 }) === true
  && prev.receiptPreviewLineText({ ...goodPrev, amountCents: 10000000001 }) === ''
  && prev.receiptPreviewLineText({ ...goodPrev, receiptNumber: '#9999999999999' }) === '');
// Share 8-14
chk('s8 throwing getters', () => {
  const bad = { ...receipt }; Object.defineProperty(bad, 'amount', { get() { throw new Error('x'); } });
  const badLeg = { method: 'Cash', receiptNumber: 'RCPT-A' }; Object.defineProperty(badLeg, 'amount', { get() { throw new Error('x'); } });
  return share.receiptShareDraftFor(bad, 'Fake text') === null
    && share.receiptShareDraftFor({ ...receipt, splitTender: { legs: [badLeg, { method: 'JazzCash', receiptNumber: 'RCPT-B', amount: 500 }], totalReceivedCents: 150000, date: receipt.date, month: receipt.month } }, 'Fake text') === null;
});
chk('s9 placeholder variants', () => share.receiptShareDraftFor({ ...receipt, customerName: 'Ｎ／Ａ' }, 'Fake text') === null
  && share.receiptShareDraftFor({ ...receipt, method: `not${TAT} set` }, 'Fake text') === null
  && share.receiptShareDraftFor(receipt, 'ｎｏｎｅ') === null
  && share.receiptShareDraftFor({ ...receipt, phone: 'Ｎ／Ａ' }, 'Fake text')?.phone === '');
chk('s10 absurd+fractional', () => share.receiptShareDraftFor({ ...receipt, amount: 100000001 }, 'Fake text') === null
  && share.receiptShareDraftFor({ ...receipt, salesTaxCents: 10000000001 }, 'Fake text')?.salesTaxCents === null
  && share.formatReceiptShareDraftAmount(150050.5) === '0' && share.formatReceiptShareDraftAmount(10000000001) === '0');
chk('s11 lakh+arabic decimal', () => share.receiptShareDraftFigureCents('1,00,000') === 10000000
  && share.receiptShareDraftFigureCents('1500\u066b50') === 150050
  && share.receiptShareDraftFigureCents('1,0,000') === null);
chk('s12 date canonical+absurd year', () => share.receiptShareDraftFor({ ...receipt, date: '2026\uff0d12\uff0d18', month: `2026${TAT}-12` }, 'Fake text')?.date === '2026-12-18'
  && share.receiptShareDraftFor({ ...receipt, date: '9999-12-18' }, 'Fake text') === null
  && share.receiptShareDraftFor({ ...receipt, month: '1899-12' }, 'Fake text') === null);
chk('s13 gone refuse', () => ['voided', 'Deleted', 'archived', 'cancelled', 'inactive', `void${TAT}ed`].every((s) => share.receiptShareDraftFor({ ...receipt, status: s }, 'Fake text') === null)
  && share.receiptShareDraftFor({ ...receipt, splitTender: { legs: [{ method: 'Cash', receiptNumber: 'RCPT-A', amount: 1000, status: 'voided' }, { method: 'JazzCash', receiptNumber: 'RCPT-B', amount: 500 }], totalReceivedCents: 150000, date: receipt.date, month: receipt.month } }, 'Fake text') === null);
chk('s14 split canonical dedupe+forged', () => {
  const d = share.receiptShareDraftFor({ ...receipt, splitTender: { legs: [{ method: 'Cash', receiptNumber: 'RCPT-A', amount: 1000 }, { method: 'Ｃａｓｈ', receiptNumber: 'RCPT-B', amount: 500 }], totalReceivedCents: 150000, date: receipt.date, month: receipt.month } }, 'Fake text');
  const good = share.receiptShareDraftFor(receipt, 'Fake text');
  return d?.method === 'Cash' && share.receiptShareDraftLineText({ ...good, amountCents: 10000000001 }) === '';
});
// Pending 15-20
chk('c15 method canonical spellings', () => pend.pendingClearanceEntryFlagForMethod('Ｂａｎｋ Ｔｒａｎｓｆｅｒ') !== ''
  && pend.pendingClearanceEntryFlagForMethod(`bank${TAT} transfer`) !== ''
  && pend.pendingClearanceEntryFlagForMethod('bank\uff3ftransfer') !== ''
  && pend.pendingClearanceFlagForMethod(`bank${SHY} transfer`) !== '');
chk('c16 combined separators', () => pend.pendingClearanceFlagForReceipt({ method: 'Cash / Bank Transfer', amount: 1500 }) !== ''
  && pend.pendingClearanceFlagForReceipt({ method: 'Cash | Cheque', amount: 1500 }) !== ''
  && pend.pendingClearanceFlagForReceipt({ method: 'Cash and Bank Transfer', amount: 1500 }) !== '');
chk('c17 gone statuses+yes variants', () => ['deleted', 'archived', 'inactive', 'refunded', 'bounced', 'failed'].every((s) => pend.pendingClearanceFlagForReceipt({ method: 'Bank Transfer', amount: 1500, status: s }) === '')
  && pend.pendingClearanceFlagForReceipt({ method: 'Bank Transfer', amount: 1500, voided: '1' }) === ''
  && pend.pendingClearanceFlagForReceipt({ method: 'Bank Transfer', amount: 1500, voided: `tr${TAT}ue` }) === '');
chk('c18 no-money variants', () => pend.pendingClearanceFlagForReceipt({ method: 'Bank Transfer', amount: '٠' }) === ''
  && pend.pendingClearanceFlagForReceipt({ method: 'Bank Transfer', amount: '０' }) === ''
  && pend.pendingClearanceFlagForReceipt({ method: 'Bank Transfer', amount: '0.001' }) === ''
  && pend.pendingClearanceFlagForReceipt({ method: 'Bank Transfer', amount: 'PKR 0' }) === ''
  && pend.pendingClearanceFlagForReceipt({ method: 'Bank Transfer', amount: '1,00,000' }) !== '');
chk('c19 damaged legs fallback+array method', () => pend.pendingClearanceFlagForReceipt({ method: 'Cash + Bank Transfer', amount: 1500, legs: ['damaged', null] }) !== ''
  && pend.pendingClearanceFlagForReceipt({ method: ['Bank Transfer'], amount: 1500 }) !== '');
chk('c20 urdu tatweel+punct variants', () => pend.pendingClearanceEntryFlagForMethod(`بینک${TAT} ٹرانسفر`) !== ''
  && pend.pendingClearanceFlagForMethod(`چی${TAT}ک`) !== ''
  && pend.pendingClearanceFlagForMethod('(bank transfer)') !== '');
