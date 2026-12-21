import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../draft-language.js';
import * as S from '../swap-pairing.js';
import * as L from '../loan-tracker.js';

const pref = (o = {}) => ({ id: 'DL-01', customer: 'Ahmed', draftType: 'greeting', language: 'urdu', ...o });
const loan = (o = {}) => ({ id: 'LOAN-01', customerId: 'C-1', customerName: 'Ahmed', deviceType: 'onu', loanSerial: 'ONU-LOAN-1', dateIssued: '2026-01-05', expectedReturnDate: '2026-01-20', status: 'out', mohalla: 'Bani', ...o });
const swap = (o = {}) => ({ id: 'SW-01', customer: 'Ahmed', oldUnit: 'ONU-OLD-1', newUnit: 'ONU-NEW-1', date: '2026-01-10', reason: 'faulty', ...o });
const evil = (key, base = {}) => { const o = { ...base }; Object.defineProperty(o, key, { enumerable: true, get() { throw new Error('boom'); } }); return o; };

test('1 draft punct-placeholder/tatweel/SHY/apply', () => {
  assert.equal(D.normalizeDraftLanguage(pref({ customer: 'N/A.' })), null);
  assert.equal(D.normalizeDraftLanguage(pref({ id: '(unknown)' })), null);
  assert.equal(D.normalizeDraftLanguage(pref({ customer: 'Ah\u0640med\u00ad' })).customer, 'Ahmed');
  assert.equal(D.applyDraftLanguage([], 'Ahmed', 'greeting', 'n/a.', ''), '');
  assert.equal(D.applyDraftLanguage([pref()], 'Ahmed', 'greeting', 'Salam', '(none)'), 'Salam');
});
test('2 draft throwing getter', () => {
  assert.equal(D.normalizeDraftLanguage(evil('customer', pref())), null);
  assert.equal(D.normalizeDraftLanguageList([pref(), evil('language', pref({ id: 'DL-02', customer: 'Bilal' }))]).length, 1);
});
test('3 draft canonical id, stored id kept', () => {
  const list = D.normalizeDraftLanguageList([pref(), pref({ id: 'dl 01', customer: 'Bilal', draftType: 'notice' })]);
  assert.equal(list.length, 1); assert.equal(list[0].id, 'DL-01');
  assert.equal(D.findDraftLanguage([pref()], 'dl.01').id, 'DL-01');
  assert.equal(D.removeDraftLanguage([pref()], 'DL 01').length, 0);
  assert.equal(D.upsertDraftLanguage([pref()], pref({ id: 'dl-01', customer: 'Bilal', draftType: 'notice' })).length, 1);
});
test('4 draft language alias', () => {
  assert.equal(D.normalizeDraftLanguage(pref({ language: 'urdu_script' })).language, 'urdu');
  assert.equal(D.normalizeDraftLanguage(pref({ language: '(roman-urdu)' })).language, 'roman');
  assert.equal(D.normalizeDraftLanguage(pref({ language: 'urdu.' })).language, 'urdu');
});
test('5 draft pair canonical', () => {
  assert.equal(D.normalizeDraftLanguageList([pref(), pref({ id: 'DL-02', customer: 'Ahmed.', draftType: 'greeting.', language: 'roman' })]).length, 1);
  assert.equal(D.preferenceFor([pref()], 'AHMED.', 'Greeting'), 'urdu');
  assert.equal(D.draftLanguageCustomers([pref(), pref({ id: 'DL-02', customer: 'ahmed', draftType: 'notice' })]).length, 1);
});
test('6 CSV pipe/percent trio', () => {
  assert.ok(D.draftLanguageCsv([pref({ customer: '|cmd' })]).includes("'|cmd"));
  assert.ok(L.loanCsv([loan({ customerName: '%cmd' })]).includes("'%cmd"));
  assert.ok(S.swapPairingCsv([swap({ customer: '|cmd' })]).includes("'|cmd"));
});
test('7 loan punct-placeholder/tatweel', () => {
  assert.equal(L.normalizeLoan(loan({ customerId: 'unknown:' })), null);
  assert.equal(L.normalizeLoan(loan({ loanSerial: 'N/A.' })), null);
  assert.equal(L.normalizeLoan(loan({ loanSerial: 'ONU\u0640-LOAN\u00ad-1' })).loanSerial, 'ONU-LOAN-1');
});
test('8 loan throwing getter', () => {
  assert.equal(L.normalizeLoan(evil('status', loan())), null);
  assert.equal(L.loansFiltered([loan()], evil('status')).length, 1);
  assert.equal(L.loanSummaryText(evil('total')), 'No loans recorded.');
});
test('9 loan canonical id, stored id kept', () => {
  const list = L.normalizeLoanList([loan(), loan({ id: 'loan 01', customerId: 'C-2', loanSerial: 'ONU-LOAN-2' })]);
  assert.equal(list.length, 1); assert.equal(list[0].id, 'LOAN-01');
  assert.equal(L.findLoan([loan()], 'loan.01').id, 'LOAN-01');
  assert.equal(L.removeLoan([loan()], 'LOAN 01').length, 0);
});
test('10 loan slash/dot date normalize, strict validLoanDate', () => {
  const r = L.normalizeLoan(loan({ dateIssued: '2026/01/05', expectedReturnDate: '2026.01.20' }));
  assert.equal(r.dateIssued, '2026-01-05'); assert.equal(r.expectedReturnDate, '2026-01-20');
  assert.equal(L.validLoanDate('2026/01/05'), null);
  assert.equal(L.markLoanReturned([loan()], 'LOAN-01', '2026/01/15')[0].status, 'returned');
});
test('11 loan absurd year', () => {
  assert.equal(L.validLoanDate('0001-01-05'), null);
  assert.equal(L.validLoanDate('9999-01-05'), null);
  assert.equal(L.normalizeLoan(loan({ dateIssued: '1999-01-05' })), null);
});
test('12 loan deleted/archived gone', () => {
  assert.equal(L.normalizeLoan(loan({ deleted: true })), null);
  assert.equal(L.normalizeLoan(loan({ archived: 'yes' })), null);
  assert.equal(L.outLoans([loan({ deleted: 'deleted' })]).length, 0);
});
test('13 loan placeholder side-fields', () => {
  const r = L.normalizeLoan(loan({ customerName: 'N/A.', ticketId: '(none)', connectionId: 'unknown:', originalSerial: 'n/a', mohalla: 'unknown.' }));
  assert.equal(r.customerName, ''); assert.equal(r.ticketId, ''); assert.equal(r.connectionId, '');
  assert.equal(r.originalSerial, ''); assert.equal(r.mohalla, ''); assert.equal(r.mohallaKey, null);
});
test('14 loan serial canonical duplicate', () => {
  assert.equal(L.normalizeLoanList([loan(), loan({ id: 'LOAN-02', customerId: 'C-2', loanSerial: 'onu loan 1' })]).length, 1);
});
test('15 loan upsert serial clash', () => {
  assert.equal(L.upsertLoan([loan()], loan({ id: 'LOAN-02', customerId: 'C-2', loanSerial: 'onu.loan.1' })).length, 1);
  const changed = L.upsertLoan([loan(), loan({ id: 'LOAN-02', customerId: 'C-2', loanSerial: 'ONU-LOAN-2' })],
    loan({ id: 'LOAN-02', customerId: 'C-2', loanSerial: 'onu loan 1' }));
  assert.equal(changed.find((x) => x.id === 'LOAN-02').loanSerial, 'ONU-LOAN-2');
});
test('16 loan enum punct alias', () => {
  const r = L.normalizeLoan(loan({ status: 'out.', deviceType: '(ONU)' }));
  assert.equal(r.status, 'out'); assert.equal(r.deviceType, 'onu');
  assert.equal(L.loansFiltered([loan()], { status: 'out.' }).length, 1);
  assert.equal(L.loansFiltered([loan()], { status: 'bogus' }).length, 0);
});
test('17 loan converted note punct-placeholder', () => {
  assert.equal(L.normalizeLoan(loan({ status: 'converted', note: 'n/a.' })), null);
  assert.equal(L.convertLoanPermanent([loan()], 'LOAN-01', '(none)')[0].status, 'out');
});
test('18 swap placeholder/tatweel/canonical old-new', () => {
  assert.equal(S.normalizeSwapPairing(swap({ customer: '(none)' })), null);
  assert.equal(S.normalizeSwapPairing(swap({ oldUnit: 'ONU-01', newUnit: 'onu 01' })), null);
  const r = S.normalizeSwapPairing(swap({ reason: 'n/a.', oldUnit: 'ONU\u0640-OLD-1' }));
  assert.equal(r.reason, ''); assert.equal(r.oldUnit, 'ONU-OLD-1');
  assert.equal(S.swapPairingCustomers([swap(), swap({ id: 'SW-02', customer: 'Ahmed.', oldUnit: 'ONU-OLD-2', newUnit: 'ONU-NEW-2' })]).length, 1);
});
test('19 swap duplicate/canonical id dedupe, stored id kept', () => {
  const list = S.normalizeSwapPairingList([swap(), swap({ customer: 'Bilal', oldUnit: 'ONU-OLD-2', newUnit: 'ONU-NEW-2' }),
    swap({ id: 'sw 01', customer: 'Chen', oldUnit: 'ONU-OLD-3', newUnit: 'ONU-NEW-3' })]);
  assert.equal(list.length, 1); assert.equal(list[0].id, 'SW-01');
  assert.equal(S.findSwapPairing([swap()], 'sw.01').id, 'SW-01');
  assert.equal(S.removeSwapPairing([swap()], 'SW 01').length, 0);
});
test('20 swap slash/dot date, absurd year, getter', () => {
  assert.equal(S.normalizeSwapPairing(swap({ date: '2026/01/10' })).date, '2026-01-10');
  assert.equal(S.normalizeSwapPairing(swap({ date: '2026.01.10' })).date, '2026-01-10');
  assert.equal(S.normalizeSwapPairing(swap({ date: '9999-01-10' })), null);
  assert.equal(S.normalizeSwapPairing(evil('oldUnit', swap())), null);
});
