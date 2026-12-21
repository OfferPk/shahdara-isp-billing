import test from 'node:test';
import assert from 'node:assert/strict';
import { unifiedPaymentsEmptyText, unifiedPaymentsSectionHtml } from '../unified-search.js';
import { filterCustomersByUnifiedIdentifier, unifiedIdentifierEmptyText, unifiedIdentifierIsExplicitId } from '../unified-identifier-search.js';
import { formatSearchResultsShareAmount, searchResultsShareDraftHtml, searchResultsShareDuesCents, searchResultsShareLineText } from '../search-results-share.js';

// Pattern-fake fixtures only. Re-audit 2 of unified/identifier/share.
const row = (x = {}) => ({ customerNumber: 102, customerName: 'Faisal Test', date: '2026-11-05', method: 'Cash', amount: 1500, ...x });
const html = (e, q = 'faisal') => unifiedPaymentsSectionHtml(e, q, '2026-11-07');
const cust = (x = {}) => ({ id: 'c1', name: 'Faisal Test', phone: '03012345678', ...x });
const filt = (list, q = 'faisal') => filterCustomersByUnifiedIdentifier(list, q);
const line = (x = {}) => searchResultsShareLineText({ name: 'Faisal Test', mohalla: 'Test Mohalla', phone: '03012345678', totalDues: 100, ...x });

test('1 unified compound placeholder name/method/query nobody', () => {
  assert.match(html([row({ customerName: 'Unknown Father', paidBy: 'Payer Test' })]), /Payer Test/);
  assert.match(html([row({ method: 'Unknown Method' })]), /· Other</);
  assert.equal(unifiedPaymentsEmptyText('unknown father'), '');
  assert.equal(html([row({})], 'unknown father'), '');
});
test('2 unified SHY/ALM invisible marks fold in name and method', () => {
  assert.match(html([row({ customerName: 'Fai\u00adsal\u061c Test' })]), /Faisal Test/);
  assert.match(html([row({ method: 'Jazz\u00adCash' })]), /JazzCash/);
});
test('3 unified taken-back variants read Voided', () => {
  for (const v of ['y', 'yes.', '(voided)']) assert.match(html([row({ voided: v })]), /Voided/, v);
  for (const s of ['refunded', 'returned.', '(chargeback)', 'opt/out', 'merged-into']) assert.match(html([row({ status: s })]), /Voided/, s);
});
test('4 unified voidedAt/isVoided/deletedAt voided, negation Paid', () => {
  assert.match(html([row({ voidedAt: '2026-11-06' })]), /Voided/);
  assert.match(html([row({ isVoided: true })]), /Voided/);
  assert.match(html([row({ deletedAt: '2026-11-06' })]), /Voided/);
  assert.match(html([row({ status: 'not voided' })]), /Paid/);
});
test('5 unified currency/plus/trailing-dot amounts qualify', () => {
  for (const a of ['Rs 1,500', 'PKR 1500', '+1500', '1500.']) assert.match(html([row({ amount: a })]), /PKR 1,500/, a);
});
test('6 unified space-grouped and invisible amounts qualify', () => {
  assert.match(html([row({ amount: '1 500' })]), /PKR 1,500/);
  assert.match(html([row({ amount: '1 50 000' })]), /PKR 150,000/);
  assert.match(html([row({ amount: '1\u00ad500' })]), /PKR 1,500/);
});
test('7 unified dot date reads, impossible zone offset is no date', () => {
  assert.match(html([row({ date: '2026.11.5' })]), /5 Nov 2026/);
  assert.match(html([row({ date: '2026-11-05T10:00+99:99' })]), /No date/);
});
test('8 unified canonical customer number and payment id dedupe', () => {
  for (const n of ['+102', '102.', '1 02']) assert.match(html([row({ customerNumber: n })]), /#102/, n);
  const cards = (html([row({ id: 'P-001' }), row({ id: 'p001' }), row({ id: 'p.001' }), row({ id: '#p 001' })]).match(/fcs-card"/g) || []).length;
  assert.equal(cards, 1);
});
test('9 identifier deleted/status spelling variants never match', () => {
  for (const v of ['y', 'yes.', '(deleted)']) assert.equal(filt([cust({ deleted: v })]).length, 0, v);
  for (const s of ['(deleted)', 'opt/out', 'merged-into']) assert.equal(filt([cust({ status: s })]).length, 0, s);
});
test('10 identifier isDeleted/deletedAt gone, archivedAt stays', () => {
  assert.equal(filt([cust({ isDeleted: true })]).length, 0);
  assert.equal(filt([cust({ deletedAt: '2026-01-01' })]).length, 0);
  assert.equal(filt([cust({ archivedAt: '2026-01-01' })]).length, 1);
});
test('11 identifier compound placeholder mergedInto stays, query nobody', () => {
  assert.equal(filt([cust({ mergedInto: 'Unknown Father' })]).length, 1);
  assert.equal(filt([cust({ name: 'Unknown Father' })], 'unknown father').length, 0);
});
test('12 identifier canonical duplicate id appears once', () => {
  assert.equal(filt([cust({ id: '+1007' }), cust({ id: '1007.' }), cust({ id: '1 007' })]).length, 1);
  assert.equal(filt([cust({ id: 'C-007' }), cust({ id: 'c007' }), cust({ id: 'c.007' })]).length, 1);
});
test('13 identifier slash id is explicit, exact, and earns unknown text', () => {
  assert.equal(unifiedIdentifierIsExplicitId('seed/001'), true);
  assert.deepEqual(filt([cust({ id: 'seed/001' }), cust({ id: 'seed/002' })], 'seed/001').map((c) => c.id), ['seed/001']);
  assert.match(unifiedIdentifierEmptyText('seed/999'), /seed\/999/);
  assert.equal(unifiedIdentifierEmptyText('unknown father'), '');
});
test('14 identifier plus-prefixed id answers exactly', () => {
  assert.deepEqual(filt([cust({ id: '102' }), cust({ id: '1021' })], '+102').map((c) => c.id), ['102']);
});
test('15 share compound placeholder fields/label/billing fall back', () => {
  assert.match(line({ name: 'Unknown Father', mohalla: 'Unknown Area', phone: 'Unknown Number' }), /^Customer · Unassigned · no phone/);
  const l = line({ accountStatusLabels: ['Unknown Status', 'Paid up'] });
  assert.doesNotMatch(l, /Unknown/);
  assert.match(line({ billingStatus: 'unknown status' }), /status not recorded$/);
});
test('16 share SHY/ALM marks fold and label twins dedupe', () => {
  assert.match(line({ name: 'Fai\u00adsal Test', mohalla: 'Test\u061c Mohalla' }), /^Faisal Test · Test Mohalla/);
  const l = line({ accountStatusLabels: ['Paid\u00ad up', 'Paid up'] });
  assert.equal((l.match(/Paid up/g) || []).length, 1);
});
test('17 share dues currency/plus/trailing-dot/space qualify', () => {
  for (const a of ['Rs 1,500', '+1500', '1500.', '1 500', '1\u00ad500']) assert.equal(searchResultsShareDuesCents({ totalDues: a }), 150000, a);
});
test('18 share amount format currency/plus/space qualifies', () => {
  for (const a of ['Rs 150000', '+150000', '1 50 000']) assert.equal(formatSearchResultsShareAmount(a), '1,500', a);
});
test('19 share compound placeholder draft empty, SHY draft folds', () => {
  assert.equal(searchResultsShareDraftHtml('Unknown Customer'), '');
  assert.match(searchResultsShareDraftHtml('Customer\u00ad list (1 customer)\n1. Faisal Test'), /Customer list/);
});
test('20 share throwing label element drops, rest renders', () => {
  const a = ['Overdue'];
  Object.defineProperty(a, '1', { get() { throw new Error('x'); } });
  a.length = 2;
  assert.match(line({ accountStatusLabels: a }), /· Overdue$/);
});
