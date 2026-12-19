import test from 'node:test';
import assert from 'node:assert/strict';
import { searchUnifiedPayments, unifiedPaymentsEmptyText, unifiedPaymentsSectionHtml } from '../unified-search.js';
import { unifiedIdentifierIsExplicitId, unifiedIdentifierMatches, filterCustomersByUnifiedIdentifier, unifiedIdentifierEmptyText } from '../unified-identifier-search.js';
import { searchResultsShareDuesCents, formatSearchResultsShareAmount, searchResultsShareLineText, searchResultsShareText, searchResultsShareDraftHtml } from '../search-results-share.js';

// Pattern-fake fixtures only.
const C = [
  { id: 'seed-001', customerNumber: 102, name: 'Faisal Test', phone: '03012345678' },
  { id: 'seed_002', customerNumber: 103, name: 'Faisal Test', phone: '03012345679' },
  { id: 'seed-003', customerNumber: 104, name: 'Bilal Test', phone: '03012345670', archived: true },
  { id: 'seed-004', customerNumber: 105, name: 'Deleted Test', phone: '03012345671', deleted: true },
  { id: 'seed-005', customerNumber: 106, name: 'Gone Test', phone: '03012345672', deleted: 'true' },
];
const row = (extra) => ({ customerNumber: 102, customerName: 'Faisal Test', date: '2026-11-05', method: 'Cash', amount: 1500, ...extra });
const html = (entries, q = 'faisal') => unifiedPaymentsSectionHtml(entries, q, '2026-11-07');

test('1 unified query folds Urdu digits and invisible-only query stays inactive', () => {
  const state = { customers: [{ ...C[0], bills: [{ month: '2026-11', dueAmount: 1500, dueDate: '2026-11-10', status: 'pending', payments: [{ id: 'p1', amount: 1500, date: '2026-11-05', method: 'Cash' }] }] }] };
  assert.equal(searchUnifiedPayments(state, '۱۵۰۰').length, 1);
  assert.equal(html([], '\u200b\u200c\u200d'), '');
  assert.equal(unifiedPaymentsEmptyText('\u200b\u200c\u200d'), '');
  assert.equal(unifiedPaymentsEmptyText('zzz\u202e'), 'No payments match "zzz".');
});
test('2 unified amount is strict money: Urdu/grouped in, bool/hex/exp/array/sub-cent/negative out', () => {
  const out = html([row({ amount: '۱,۵۰۰' }), row({ amount: '2,500' }), row({ amount: true }), row({ amount: [1500] }), row({ amount: '0x10' }), row({ amount: '1e3' }), row({ amount: -500 }), row({ amount: '10.005' })]);
  assert.match(out, /PKR 1,500/); assert.match(out, /PKR 2,500/);
  assert.equal((out.match(/PKR —/g) || []).length, 6);
});
test('3 unified name falls back past blank/placeholder/invisible/object names', () => {
  assert.match(html([row({ customerName: '', paidBy: 'Payer Test' })]), /Payer Test/);
  assert.match(html([row({ customerName: 'undefined', paidBy: 'Payer Test' })]), /Payer Test/);
  assert.match(html([row({ customerName: {}, paidBy: 'Payer Test' })]), /Payer Test/);
  assert.match(html([row({ customerName: '\u200b', paidBy: null })]), />Customer</);
  assert.doesNotMatch(html([row({ customerName: 'A\u202eB' })]), /\u202e/);
});
test('4 unified customer number canonical: Urdu/leading zeros in, junk out', () => {
  assert.match(html([row({ customerNumber: '۰۱۰۲' })]), /#102/);
  for (const n of [{}, undefined, -5, 102.5, 'undefined', true]) assert.match(html([row({ customerNumber: n })]), /#—/);
});
test('5 unified method canonical and placeholder becomes Other', () => {
  assert.match(html([row({ method: 'cash' })]), /Cash/);
  assert.match(html([row({ method: 'JAZZ CASH' })]), /JazzCash/);
  assert.match(html([row({ method: 'easypaisa' })]), /Easypaisa/);
  for (const m of ['undefined', '\u200b', {}, null]) assert.match(html([row({ method: m })]), /Other/);
});
test('6 unified voided variants read Voided, false reads Paid', () => {
  for (const v of ['true', 1, 'Voided', 'yes']) assert.match(html([row({ voided: v })]), /Voided/);
  assert.match(html([row({ voided: 'false' })]), /Paid/);
  assert.match(html([row({ status: 'voided' })]), /Voided/);
});
test('7 unified date sanitized: Urdu/datetime in, impossible/year-zero/object out', () => {
  assert.match(html([row({ date: '۲۰۲۶-۱۱-۰۵' })]), /5 Nov 2026/);
  assert.match(html([row({ date: '2026-11-05T10:00:00' })]), /5 Nov 2026/);
  for (const d of ['2026-02-30', '0000-01-01', {}, 'garbage']) assert.match(html([row({ date: d })]), /No date/);
});
test('8 unified section drops non-objects and duplicate payment ids, count matches rows', () => {
  const out = html([null, 'x', row({ paymentId: 'p1' }), row({ paymentId: 'P1' }), row({}), row({})]);
  assert.match(out, /3 payments/);
  assert.equal((out.match(/fcs-card"/g) || []).length, 3);
});
test('9 identifier explicit id: underscore and Urdu-digit dashed ids', () => {
  assert.equal(unifiedIdentifierIsExplicitId('seed_002'), true);
  assert.equal(unifiedIdentifierIsExplicitId('seed-۰۰۱'), true);
  assert.deepEqual(filterCustomersByUnifiedIdentifier(C, 'seed_002').map((c) => c.id), ['seed_002']);
  assert.deepEqual(filterCustomersByUnifiedIdentifier(C, 'seed-۰۰۱').map((c) => c.id), ['seed-001']);
});
test('10 identifier hash with only invisible/punctuation is not an explicit id', () => {
  for (const q of ['#\u200b', '#-', '#\u202e', '# ']) assert.equal(unifiedIdentifierIsExplicitId(q), false, q);
  assert.equal(unifiedIdentifierIsExplicitId('# 102'), true);
  assert.deepEqual(filterCustomersByUnifiedIdentifier(C, '#\u200b'), []);
});
test('11 identifier deleted never matches, archived still does', () => {
  assert.deepEqual(filterCustomersByUnifiedIdentifier(C, 'deleted'), []);
  assert.deepEqual(filterCustomersByUnifiedIdentifier(C, 'gone'), []);
  assert.deepEqual(filterCustomersByUnifiedIdentifier(C, 'bilal').map((c) => c.id), ['seed-003']);
  assert.equal(unifiedIdentifierMatches(C[3], 'deleted'), false);
});
test('12 identifier blank/invalid query and invalid customer guards', () => {
  assert.equal(unifiedIdentifierMatches(null, ''), false);
  assert.equal(unifiedIdentifierMatches([], ''), false);
  assert.deepEqual(filterCustomersByUnifiedIdentifier(C, true), []);
  assert.deepEqual(filterCustomersByUnifiedIdentifier(C, {}), []);
  assert.equal(unifiedIdentifierMatches(C[0], {}), false);
  assert.equal(unifiedIdentifierEmptyText({}), '');
  assert.deepEqual(filterCustomersByUnifiedIdentifier(C, 102).map((c) => c.id), ['seed-001']);
});
test('13 identifier duplicate record id appears once in name results', () => {
  const dup = [C[0], { ...C[0] }, C[1]];
  assert.deepEqual(filterCustomersByUnifiedIdentifier(dup, 'faisal').map((c) => c.id), ['seed-001', 'seed_002']);
});
test('14 share fields clean invisible/placeholder/object with fallbacks', () => {
  assert.match(searchResultsShareLineText({ name: '\u200b', mohalla: 'undefined', area: 'Area Test', phone: {}, totalDues: 0 }), /^Customer · Area Test · no phone/);
  assert.match(searchResultsShareLineText({ name: 'A\u202eB', mohalla: 'null', area: '', phone: 'undefined' }), /^AB · Unassigned · no phone/);
});
test('15 share dues strict money: Urdu/grouped in, hex/exp/array/sub-cent/unsafe out', () => {
  assert.equal(searchResultsShareDuesCents({ totalDues: '۱,۵۰۰' }), 150000);
  assert.equal(searchResultsShareDuesCents({ totalDues: '1,500.50' }), 150050);
  assert.equal(searchResultsShareDuesCents({ totalDues: -500 }), -50000);
  for (const v of ['0x10', '1e3', [500], true, '10.005', '99999999999999999', {}]) assert.equal(searchResultsShareDuesCents({ totalDues: v }), null, String(v));
});
test('16 share amount format strict integer cents', () => {
  assert.equal(formatSearchResultsShareAmount('۱۵۰۰۰۰'), '1,500');
  assert.equal(formatSearchResultsShareAmount('150,000'), '1,500');
  for (const v of ['0x10', [150000], '1e5', 100.5, true]) assert.equal(formatSearchResultsShareAmount(v), '0', String(v));
  assert.equal(formatSearchResultsShareAmount(-0), '0');
});
test('17 share status labels deduped and junk labels dropped', () => {
  const line = searchResultsShareLineText({ name: 'Faisal Test', accountStatusLabels: ['Overdue', 'overdue', 'undefined', {}, '\u200b', 'Due'] });
  assert.match(line, /Overdue · Due$/);
});
test('18 share billing status separator variants canonical', () => {
  for (const s of ['paid_up', 'Paid-Up', 'paidup']) assert.match(searchResultsShareLineText({ name: 'Faisal Test', billingStatus: s }), /· Paid$/);
  assert.match(searchResultsShareLineText({ name: 'Faisal Test', billingStatus: 'part-paid' }), /· Partial$/);
  assert.match(searchResultsShareLineText({ name: 'Faisal Test', billingStatus: 'xyz' }), /· Not set$/);
});
test('19 share phone folds Urdu digits', () => {
  assert.match(searchResultsShareLineText({ name: 'Faisal Test', phone: '۰۳۰۱ ۲۳۴۵۶۷۸' }), /0301 2345678/);
});
test('20 share draft strips bidi/invisible and share text keeps duplicate rows', () => {
  const draft = searchResultsShareDraftHtml('List \u202eevil\u200b <b>');
  assert.doesNotMatch(draft, /[\u202e\u200b]/);
  assert.match(draft, /&lt;b&gt;/);
  const text = searchResultsShareText([{ name: 'Faisal Test' }, { name: 'Faisal Test' }]);
  assert.match(text, /\(2 customers\)/);
});
