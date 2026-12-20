import test from 'node:test';
import assert from 'node:assert/strict';
import { unifiedPaymentsEmptyText, unifiedPaymentsSectionHtml } from '../unified-search.js';
import { filterCustomersByUnifiedIdentifier, unifiedIdentifierIsExplicitId, unifiedIdentifierMatches } from '../unified-identifier-search.js';
import { formatSearchResultsShareAmount, searchResultsShareDraftHtml, searchResultsShareDuesCents, searchResultsShareLineText } from '../search-results-share.js';

// Pattern-fake fixtures only.
const row = (extra) => ({ customerNumber: 102, customerName: 'Faisal Test', date: '2026-11-05', method: 'Cash', amount: 1500, ...extra });
const html = (entries, q = 'faisal') => unifiedPaymentsSectionHtml(entries, q, '2026-11-07');
const cards = (entries) => (html(entries).match(/fcs-card"/g) || []).length;

test('1 unified placeholder-variant name falls back and method reads Other', () => {
  assert.match(html([row({ customerName: 'unknown', paidBy: 'Payer Test' })]), /Payer Test/);
  assert.match(html([row({ customerName: 'TBD', paidBy: '--' })]), />Customer</);
  assert.match(html([row({ method: 'n.a.' })]), /· Other</);
});
test('2 unified taken-back variants read Voided, negation stays Paid', () => {
  for (const s of ['cancelled', 'canceled', 'reversed', 'trashed', 'voided.']) assert.match(html([row({ status: s })]), /Voided/, s);
  assert.match(html([row({ voided: 'on' })]), /Voided/);
  assert.match(html([row({ status: 'not voided' })]), /Paid/);
});
test('3 unified amount reads Arabic separators and lakh grouping', () => {
  assert.match(html([row({ amount: '1٬500٫50' })]), /PKR 1,501|PKR 1,500/);
  assert.match(html([row({ amount: '1,50,000' })]), /PKR 150,000/);
});
test('4 unified customer number hash-zero is no number, hash prefix reads', () => {
  assert.match(html([row({ customerNumber: '000' })]), /#—/);
  assert.match(html([row({ customerNumber: '#102' })]), /#102/);
});
test('5 unified date slash/padded variants read, impossible clock does not', () => {
  assert.match(html([row({ date: '2026/11/05' })]), /5 Nov 2026/);
  assert.match(html([row({ date: '2026-11-5' })]), /5 Nov 2026/);
  assert.match(html([row({ date: '2026-11-05T25:99' })]), /No date/);
});
test('6 unified hash-zero payment id lists once, placeholder id does not dedupe', () => {
  assert.equal(cards([row({ id: '000' }), row({ id: '0' })]), 1);
  assert.equal(cards([row({ id: '-' }), row({ id: '-' })]), 2);
});
test('7 unified getter-throw entry fields fall back without crashing', () => {
  const g = { ...row({ paidBy: 'Payer Test' }) };
  Object.defineProperty(g, 'customerName', { get() { throw new Error('x'); } });
  Object.defineProperty(g, 'paymentId', { get() { throw new Error('x'); } });
  assert.match(html([g]), /Payer Test/);
});
test('8 unified placeholder query stays inactive', () => {
  assert.equal(unifiedPaymentsEmptyText('unknown'), '');
  assert.equal(html([row({})], '---'), '');
});
test('9 identifier gone variants and merged-into never match, placeholder target stays', () => {
  for (const c of [{ deleted: 'on' }, { deleted: 'deleted.' }, { status: 'trashed' }, { status: 'removed' }, { status: 'merged' }, { mergedInto: 'seed-001' }]) {
    assert.equal(filterCustomersByUnifiedIdentifier([{ id: 'a1', name: 'Faisal Test', ...c }], 'faisal').length, 0, JSON.stringify(c));
  }
  assert.equal(filterCustomersByUnifiedIdentifier([{ id: 'a1', name: 'Faisal Test', mergedInto: 'unknown' }], 'faisal').length, 1);
});
test('10 identifier placeholder query matches nobody', () => {
  const list = [{ id: 'seed-001', name: 'Unknown', phone: '03012345678' }, { id: 'seed-002', name: 'Faisal Test', phone: '03012345679' }];
  assert.deepEqual(filterCustomersByUnifiedIdentifier(list, 'unknown'), []);
  assert.deepEqual(filterCustomersByUnifiedIdentifier(list, 'tbd'), []);
  assert.equal(unifiedIdentifierMatches(list[0], 'unknown'), false);
});
test('11 identifier canonical duplicate id appears once', () => {
  assert.equal(filterCustomersByUnifiedIdentifier([{ id: '#102', name: 'Faisal Test' }, { id: '102', name: 'Faisal Test' }], 'faisal').length, 1);
  assert.equal(filterCustomersByUnifiedIdentifier([{ id: '000', name: 'Faisal Test' }, { id: '0', name: 'Faisal Test' }], 'faisal').length, 1);
});
test('12 identifier getter-throw customer is skipped, others still match', () => {
  const g = { id: 'a1', name: 'Faisal Test' };
  Object.defineProperty(g, 'deleted', { get() { throw new Error('x'); } });
  const out = filterCustomersByUnifiedIdentifier([g, { id: 'seed-001', name: 'Faisal Test' }], 'faisal');
  assert.deepEqual(out.map((c) => c.id), ['seed-001']);
});
test('13 identifier dot and spaced-dash ids are explicit and exact', () => {
  assert.equal(unifiedIdentifierIsExplicitId('seed.001'), true);
  assert.equal(unifiedIdentifierIsExplicitId('seed - 001'), true);
  assert.deepEqual(filterCustomersByUnifiedIdentifier([{ id: 'seed.001', name: 'Faisal Test' }, { id: 'seed.002', name: 'Faisal Test' }], 'seed.001').map((c) => c.id), ['seed.001']);
  assert.deepEqual(filterCustomersByUnifiedIdentifier([{ id: 'seed-001', name: 'Faisal Test' }], 'seed - 001').map((c) => c.id), ['seed-001']);
});
test('14 identifier placeholder record id does not dedupe distinct rows', () => {
  assert.equal(filterCustomersByUnifiedIdentifier([{ id: 'unknown', name: 'Faisal Test' }, { id: 'unknown', name: 'Faisal Test' }], 'faisal').length, 2);
});
test('15 share placeholder-variant fields use fallbacks', () => {
  assert.match(searchResultsShareLineText({ name: 'unknown', mohalla: 'TBD', phone: '--', totalDues: 100 }), /^Customer · Unassigned · no phone/);
});
test('16 share dues and amount read Arabic separators and lakh grouping', () => {
  assert.equal(searchResultsShareDuesCents({ totalDues: '1٬500٫50' }), 150050);
  assert.equal(searchResultsShareDuesCents({ totalDues: '1,50,000' }), 15000000);
  assert.equal(formatSearchResultsShareAmount('1,50,000'), '1,500');
});
test('17 share billing status real variants canonicalise', () => {
  assert.match(searchResultsShareLineText({ name: 'Faisal Test', billingStatus: 'overdue' }), /· Overdue$/);
  assert.match(searchResultsShareLineText({ name: 'Faisal Test', billingStatus: 'paid.' }), /· Paid$/);
  assert.match(searchResultsShareLineText({ name: 'Faisal Test', billingStatus: 'partially-paid' }), /· Partial$/);
  assert.match(searchResultsShareLineText({ name: 'Faisal Test', billingStatus: 'unpaid' }), /· Unpaid$/);
});
test('18 share labels punct-twin dedupe and placeholder variants drop', () => {
  const line = searchResultsShareLineText({ name: 'Faisal Test', accountStatusLabels: ['Overdue', 'Overdue.', 'unknown', 'Due'] });
  assert.match(line, /· Overdue · Due$/);
});
test('19 share getter-throw row fields fall back without crashing', () => {
  const g = { name: 'Faisal Test' };
  Object.defineProperty(g, 'totalDues', { get() { throw new Error('x'); } });
  Object.defineProperty(g, 'accountStatusLabels', { get() { throw new Error('x'); } });
  assert.match(searchResultsShareLineText(g), /dues not recorded · status not recorded$/);
});
test('20 share placeholder-only draft renders nothing', () => {
  assert.equal(searchResultsShareDraftHtml('unknown'), '');
  assert.equal(searchResultsShareDraftHtml('--'), '');
});
