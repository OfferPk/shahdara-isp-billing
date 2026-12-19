import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeCharityReservePct,
  sanitizeCharityReserveSettings,
  computeCharityReserve,
} from '../charity-reserve.js';
import {
  validExpenseApprovalDate,
  foldExpenseApprovalStatus,
  normalizeExpenseApproval,
  findExpenseApproval,
  expenseApprovalCsv,
} from '../expense-approval.js';
import {
  validShopDiaryDay,
  normalizeShopDiaryEntry,
  normalizeShopDiaryEntryLine,
  normalizeShopDiaryEntryList,
  findShopDiaryEntry,
  findShopDiaryEntryByDate,
  recordShopDiaryEntry,
  shopDiaryCsv,
} from '../shop-diary.js';

// Pattern-fake data only.
const ea = { id: 'EA-1', expense: 'Cable roll', category: 'Field material', amount: 12500, approver: 'Aqib', date: '2026-11-02', status: 'approved' };
const sd = { id: 'SD-1', date: '2026-11-05', entries: ['Cash counted.'], enteredBy: 'Saad' };

test('1 charity pct folds Urdu/Arabic/fullwidth digits', () => {
  assert.equal(sanitizeCharityReservePct('۵'), 5);
  assert.equal(sanitizeCharityReservePct('٥'), 5);
  assert.equal(sanitizeCharityReservePct('５'), 5);
});
test('2 charity pct boolean/array/object never switches reserve on', () => {
  assert.equal(sanitizeCharityReservePct(true), 0);
  assert.equal(sanitizeCharityReservePct([5]), 0);
  assert.equal(sanitizeCharityReservePct({ valueOf: () => 5 }), 0);
});
test('3 charity pct scientific/hex spellings refused', () => {
  assert.equal(sanitizeCharityReservePct('1e2'), 0);
  assert.equal(sanitizeCharityReservePct('0x10'), 0);
});
test('4 charity pct trailing percent sign is plain typing', () => {
  assert.equal(sanitizeCharityReservePct('5%'), 5);
  assert.equal(sanitizeCharityReservePct('۵٪'), 5);
});
test('5 charity profit Urdu digit string computes reserve', () => {
  assert.equal(computeCharityReserve('۱۰۰۰۰۰', 5).charityReserve, 5000);
});
test('6 charity profit boolean/array is never money', () => {
  assert.equal(computeCharityReserve(true, 5).shareEach, 0);
  assert.equal(computeCharityReserve([100000], 5).charityReserve, 0);
});
test('7 charity settings bare numeric string keeps the setting', () => {
  assert.equal(sanitizeCharityReserveSettings('5').charityReservePct, 5);
  assert.equal(sanitizeCharityReserveSettings('۵').charityReservePct, 5);
});
test('8 expense amount Urdu digits fold', () => {
  assert.equal(normalizeExpenseApproval({ ...ea, amount: '۱۲۵۰۰' }).amount, 12500);
});
test('9 expense amount past safe integer refused', () => {
  assert.equal(normalizeExpenseApproval({ ...ea, amount: '99999999999999999999' }), null);
  assert.equal(normalizeExpenseApproval({ ...ea, amount: 9007199254740993 }), null);
});
test('10 expense placeholder id never recorded or matched', () => {
  assert.equal(normalizeExpenseApproval({ ...ea, id: 'undefined' }), null);
  assert.equal(normalizeExpenseApproval({ ...ea, id: ' Null ' }), null);
  assert.equal(findExpenseApproval([{ ...ea, id: 'undefined' }], 'undefined'), null);
});
test('11 expense invisible-only words refused', () => {
  assert.equal(normalizeExpenseApproval({ ...ea, approver: '\u200b\ufeff' }), null);
  assert.equal(normalizeExpenseApproval({ ...ea, expense: '\u200c\u200d' }), null);
});
test('12 expense status boolean and Urdu spellings fold', () => {
  assert.equal(foldExpenseApprovalStatus(true), 'approved');
  assert.equal(foldExpenseApprovalStatus(false), 'declined');
  assert.equal(foldExpenseApprovalStatus('منظور'), 'approved');
  assert.equal(foldExpenseApprovalStatus('نامنظور'), 'declined');
});
test('13 expense date Urdu digits fold to ASCII date', () => {
  assert.equal(validExpenseApprovalDate('۲۰۲۶-۱۱-۰۲'), true);
  assert.equal(normalizeExpenseApproval({ ...ea, date: '۲۰۲۶-۱۱-۰۲' }).date, '2026-11-02');
});
test('14 expense CSV formula guard', () => {
  const csv = expenseApprovalCsv([{ ...ea, expense: '=SUM(A1:A2)', category: '+Field', approver: '@Aqib' }]);
  assert.equal(csv.includes('"\'=SUM(A1:A2)"'), true);
  assert.equal(csv.includes('"\'@Aqib"'), true);
});
test('15 diary date Urdu digits fold and lookup matches', () => {
  assert.equal(validShopDiaryDay('۲۰۲۶-۱۱-۰۵'), true);
  assert.equal(normalizeShopDiaryEntry({ ...sd, date: '۲۰۲۶-۱۱-۰۵' }).date, '2026-11-05');
  assert.equal(findShopDiaryEntryByDate([sd], '۲۰۲۶-۱۱-۰۵').id, 'SD-1');
});
test('16 diary placeholder id never recorded or matched', () => {
  assert.equal(normalizeShopDiaryEntry({ ...sd, id: 'undefined' }), null);
  assert.equal(findShopDiaryEntry([{ ...sd, id: 'null' }], 'null'), null);
});
test('17 diary invisible-only line/entered-by refused', () => {
  assert.equal(normalizeShopDiaryEntry({ ...sd, entries: ['\u200b'] }), null);
  assert.equal(normalizeShopDiaryEntry({ ...sd, enteredBy: '\ufeff\u200c' }), null);
  assert.equal(normalizeShopDiaryEntryLine('\u200d'), null);
});
test('18 diary line embedded newline folds, CSV stays one row', () => {
  assert.equal(normalizeShopDiaryEntry({ ...sd, entries: ['Cash\r\ncounted.'] }).entries[0], 'Cash counted.');
  assert.equal(shopDiaryCsv([{ ...sd, entries: ['Cash\ncounted.'] }]).split('\n').length, 2);
});
test('19 diary CSV formula guard', () => {
  assert.equal(shopDiaryCsv([{ ...sd, entries: ['=SUM(A1:A2)'] }]).includes("'=SUM(A1:A2)"), true);
  assert.equal(shopDiaryCsv([{ ...sd, enteredBy: '@Saad' }]).includes("'@Saad"), true);
});
test('20 diary same id in another case is one entry', () => {
  assert.equal(normalizeShopDiaryEntryList([sd, { ...sd, id: 'sd-1', date: '2026-11-04' }]).length, 1);
  assert.equal(recordShopDiaryEntry([sd], { ...sd, id: 'sd-1', date: '2026-11-04' }).length, 1);
});
