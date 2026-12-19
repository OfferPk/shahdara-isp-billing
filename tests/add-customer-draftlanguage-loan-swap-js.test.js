import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../draft-language.js';
import * as S from '../swap-pairing.js';
import * as L from '../loan-tracker.js';

const pref = (o = {}) => ({ id: 'DL-1', customer: 'Ahmed', draftType: 'greeting', language: 'urdu', ...o });
const swap = (o = {}) => ({ id: 'S-1', customer: 'Ahmed', oldUnit: 'ONU-OLD-1', newUnit: 'ONU-NEW-1', date: '2026-01-10', reason: 'faulty', ...o });
const loan = (o = {}) => ({ id: 'LOAN-1', customerId: 'C-1', customerName: 'Ahmed', deviceType: 'onu', loanSerial: 'ONU-LOAN-1', dateIssued: '2026-01-05', expectedReturnDate: '2026-01-20', status: 'out', mohalla: 'Bani', ...o });

test('1 draft placeholder/forge/whitespace identity refused or folded', () => {
  assert.equal(D.normalizeDraftLanguage(pref({ customer: 'undefined' })), null);
  assert.equal(D.normalizeDraftLanguage(pref({ id: 'null' })), null);
  assert.equal(D.normalizeDraftLanguage(pref({ draftType: 'n/a' })), null);
  assert.equal(D.normalizeDraftLanguageList([pref(), pref({ id: 'DL-2', customer: 'Ahmed  ', draftType: ' greeting ', language: 'roman' })]).length, 1);
  assert.equal(D.normalizeDraftLanguage(pref({ customer: 'Ah\u200bmed' }))?.customer, 'Ahmed');
});
test('2 draft language fullwidth and label aliases canonical', () => {
  assert.equal(D.normalizeDraftLanguage(pref({ language: 'ｕｒｄｕ' }))?.language, 'urdu');
  assert.equal(D.normalizeDraftLanguage(pref({ language: 'Urdu script' }))?.language, 'urdu');
  assert.equal(D.normalizeDraftLanguage(pref({ language: 'Roman Urdu' }))?.language, 'roman');
  assert.equal(D.normalizeDraftLanguage(pref({ language: 'english' })), null);
});
test('3 draft change same-id applies, id-steal refused', () => {
  assert.equal(D.preferenceFor(D.changeDraftLanguage([pref()], pref({ language: 'roman' })), 'Ahmed', 'greeting'), 'roman');
  const two = [pref(), pref({ id: 'DL-2', customer: 'Bilal' })];
  assert.equal(D.changeDraftLanguage(two, pref({ id: 'DL-2', language: 'roman' })).length, 2);
  assert.equal(D.preferenceFor(D.changeDraftLanguage(two, pref({ id: 'DL-2', language: 'roman' })), 'Bilal', 'greeting'), 'urdu');
});
test('4 draft CSV formula guard', () => {
  assert.ok(D.draftLanguageCsv([pref({ customer: '=2+5' })]).includes("'=2+5"));
  assert.ok(D.draftLanguageCsv([pref({ customer: '@SUM(A1)' })]).includes("'@SUM"));
});
test('5 draft apply placeholder fallback and forge strip', () => {
  assert.equal(D.applyDraftLanguage([pref()], 'Ahmed', 'greeting', 'Salam', 'undefined'), 'Salam');
  assert.equal(D.applyDraftLanguage([], 'Ahmed', 'greeting', 'null', 'x'), '');
  assert.equal(D.applyDraftLanguage([pref()], 'Ahmed', 'greeting', 'Salam', '\u202eوعلیکم'), 'وعلیکم');
});
test('6 draft html/find/remove placeholder and trim id', () => {
  assert.ok(!D.draftLanguageCustomerHtml([], {}).includes('[object'));
  assert.ok(!D.draftLanguageCustomerHtml([], 'undefined').includes('undefined'));
  assert.equal(D.findDraftLanguage([pref()], ' DL-1 ')?.id, 'DL-1');
  assert.equal(D.removeDraftLanguage([pref()], ' DL-1 ').length, 0);
});
test('7 swap find/remove id trim and placeholder no-match', () => {
  assert.equal(S.findSwapPairing([swap()], ' S-1 ')?.id, 'S-1');
  assert.equal(S.removeSwapPairing([swap()], ' S-1 ').length, 0);
  assert.equal(S.findSwapPairing([swap({ id: 'undefined' })], 'undefined'), null);
  assert.equal(S.findSwapPairing([swap()], 'S-\u200b1')?.id, 'S-1');
});
test('8 swap old unit equal new unit refused', () => {
  assert.equal(S.normalizeSwapPairing(swap({ newUnit: 'onu-old-1' })), null);
  assert.equal(S.normalizeSwapPairing(swap({ newUnit: ' ONU-OLD-1 ' })), null);
});
test('9 swap placeholder/forge/whitespace, reason placeholder cleared', () => {
  assert.equal(S.normalizeSwapPairing(swap({ customer: 'unknown' })), null);
  assert.equal(S.normalizeSwapPairing(swap({ oldUnit: '-' })), null);
  assert.equal(S.normalizeSwapPairing(swap({ reason: 'n/a' }))?.reason, '');
  assert.equal(S.normalizeSwapPairing(swap({ customer: 'Ah\u200bmed  Khan' }))?.customer, 'Ahmed Khan');
});
test('10 swap date Urdu-digit fold, year 0000 refused', () => {
  assert.equal(S.normalizeSwapPairing(swap({ date: '۲۰۲۶-۰۱-۱۰' }))?.date, '2026-01-10');
  assert.equal(S.normalizeSwapPairing(swap({ date: '0000-01-10' })), null);
});
test('11 swap customer lookup forge-fold and placeholder refused', () => {
  assert.equal(S.customerSwaps([swap()], 'Ah\u200bmed').length, 1);
  assert.equal(S.customerSwaps([swap()], 'unknown').length, 0);
  assert.equal(S.swapPairingCustomers([swap({ customer: 'undefined' })]).length, 0);
});
test('12 swap output guards: CSV formula, quote escape, placeholder html', () => {
  assert.ok(S.swapPairingCsv([swap({ customer: '=cmd' })]).includes("'=cmd"));
  assert.ok(S.swapPairingAllHtml([swap({ reason: "a'b" })]).includes('a&#39;b'));
  assert.ok(!S.swapPairingCustomerHtml([], 'undefined').includes('undefined'));
});
test('13 loan strict string fields and placeholders refused', () => {
  assert.equal(L.normalizeLoan(loan({ id: true })), null);
  assert.equal(L.normalizeLoan(loan({ customerId: {} })), null);
  assert.equal(L.normalizeLoan(loan({ loanSerial: 'undefined' })), null);
  assert.equal(L.normalizeLoan(loan({ status: 'converted', note: 'null' })), null);
  assert.equal(L.normalizeLoan(loan({ customerName: 'Ah\u200bmed' }))?.customerName, 'Ahmed');
});
test('14 loan date strict, no truncation, Urdu fold, year 0000 refused', () => {
  assert.equal(L.validLoanDate('2026-01-05junk'), null);
  assert.equal(L.validLoanDate('2026-01-05T10:00:00'), null);
  assert.equal(L.validLoanDate('۲۰۲۶-۰۱-۰۵'), '2026-01-05');
  assert.equal(L.validLoanDate('0000-01-05'), null);
});
test('15 loan return needs real date on/after issue', () => {
  assert.equal(L.findLoan(L.markLoanReturned([loan()], 'LOAN-1', ''), 'LOAN-1')?.status, 'out');
  assert.equal(L.findLoan(L.markLoanReturned([loan()], 'LOAN-1', '2026-01-01'), 'LOAN-1')?.status, 'out');
  assert.equal(L.normalizeLoan(loan({ status: 'returned', returnDate: '2026-01-01' })), null);
  assert.equal(L.findLoan(L.markLoanReturned([loan()], 'LOAN-1', '2026-01-18'), 'LOAN-1')?.status, 'returned');
});
test('16 loan enum case/fullwidth fold', () => {
  assert.equal(L.normalizeLoan(loan({ status: 'OUT', deviceType: 'ONU' }))?.status, 'out');
  assert.equal(L.normalizeLoan(loan({ deviceType: 'ｒｏｕｔｅｒ' }))?.deviceType, 'router');
  assert.equal(L.normalizeLoan(loan({ status: 'lost' })), null);
});
test('17 loan first-wins id, one unit out to one customer', () => {
  assert.equal(L.normalizeLoanList([loan(), loan({ loanSerial: 'ONU-LOAN-2' })])[0].loanSerial, 'ONU-LOAN-1');
  assert.equal(L.normalizeLoanList([loan(), loan({ id: 'LOAN-2', customerId: 'C-2' })]).length, 1);
  assert.equal(L.normalizeLoanList([loan(), loan({ id: 'LOAN-2' })]).length, 2);
});
test('18 loan upsert cannot resurrect terminal loan', () => {
  assert.equal(L.findLoan(L.upsertLoan([loan({ status: 'returned', returnDate: '2026-01-18' })], loan()), 'LOAN-1')?.status, 'returned');
  assert.equal(L.findLoan(L.upsertLoan([loan()], loan({ loanSerial: 'ONU-LOAN-9' })), 'LOAN-1')?.loanSerial, 'ONU-LOAN-9');
});
test('19 loan mohalla prototype/placeholder guard, null filters safe', () => {
  assert.equal(L.loanMohallaKey('constructor'), 'CONSTRUCTOR');
  assert.equal(L.loanMohallaKey('undefined'), null);
  assert.ok(Array.isArray(L.loansFiltered([loan()], null)));
  assert.equal(L.loansFiltered([loan()], { status: 'OUT' }).length, 1);
});
test('20 loan CSV formula guard', () => {
  assert.ok(L.loanCsv([loan({ customerName: '=2+5' })]).includes("'=2+5"));
  assert.ok(L.loanCsv([loan({ loanSerial: '@SUM(A1)' })]).includes("'@SUM"));
});
