// Slot 7 Customers re-audit 2, 2026-12-21 13:34 PKT — duplicate-detection,
// name-prefix-lookup, profile-tab-counts. Pattern-fake data only; stored
// ids/notes/schema/counters are never rewritten, canonical keys match only.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findPossibleDuplicateCustomers } from '../duplicate-detection.js';
import {
  namePrefixLookupHtml,
  namePrefixLookupMatches,
  namePrefixLookupMohalla,
} from '../name-prefix-lookup.js';
import { profileTabCounts } from '../profile-tab-counts.js';

const F = findPossibleDuplicateCustomers;
const cust = (o = {}) => ({ id: 'cust-1', name: 'Fake Person', mohalla: 'Pattern Mohalla', ...o });
const nc = (o = {}) => ({ id: 'cust-1', name: 'Raja Fake', mohalla: 'Pattern Mohalla', customerNumber: 1, ...o });
const pc = (o = {}) => ({ id: 'c1', bills: [], ...o });
const cmp = (o = {}) => ({ id: 'CMP-1', customerId: 'c1', status: 'Open', ...o });
const baq = (o = {}) => ({ id: 'b1', customerId: 'c1', remainingCents: 500, ...o });

test('1 duplicate: compound placeholder name/address/mohalla never matches, real compound kept', () => {
  assert.equal(F([cust({ name: 'Unknown / N/A', address: 'Unknown / N/A', mohalla: 'Unknown / N/A' })],
    { name: 'Unknown / N/A', address: 'Unknown / N/A', mohalla: 'Unknown / N/A' }).length, 0);
  assert.equal(F([cust({ name: 'Fake / Person' })], { name: 'Fake / Person' }).length, 1);
});

test('2 duplicate: zero id neither self-excludes nor collapses rows, draft zero falls back', () => {
  assert.equal(F([cust({ id: '0' }), cust({ id: '00' })], { name: 'Fake Person' }).length, 2);
  assert.equal(F([cust()], { customerId: '0', id: 'cust-1', name: 'Fake Person' }).length, 0);
});

test('3 duplicate: removed/trashed records skipped, archived still warns', () => {
  assert.equal(F([cust({ status: 'removed' }), cust({ id: 'c2', status: 'trashed' }), cust({ id: 'c3', deleted: 'removed' })],
    { name: 'Fake Person' }).length, 0);
  assert.equal(F([cust({ archived: true, status: 'archived' })], { name: 'Fake Person' }).length, 1);
});

test('4 duplicate: decorated customerNumber orders equal matches, stored shape kept', () => {
  const rows = [cust({ id: 'c10', customerNumber: 'No. 10' }), cust({ id: 'c2', customerNumber: 'No. 2' })];
  assert.equal(F(rows, { name: 'Fake Person' })[0].customer.id, 'c2');
  assert.equal(rows[1].customerNumber, 'No. 2');
});

test('5 duplicate: Latin accent spelling is the same name', () => {
  assert.equal(F([cust({ name: 'Faké Pérson' })], { name: 'Fake Person' }).length, 1);
});

test('6 duplicate: leading-zero house and mohalla numbers canonicalise', () => {
  const r = F([cust({ name: 'Other Fake', address: 'House 01 Pattern Street', mohalla: 'Mohalla 01' })],
    { name: 'Someone Else', address: 'House 1 Pattern Street', mohalla: 'Mohalla 1' });
  assert.equal(r.length, 1);
  assert.ok(r[0].reasons.some(x => x.field === 'address' && x.type === 'exact'));
  assert.ok(r[0].reasons.some(x => x.type === 'context'));
});

test('7 duplicate: no-id exact repeat warns once, different phone warns twice', () => {
  const row = { name: 'Fake Person', phone: '5550100' };
  assert.equal(F([row, { ...row }], { name: 'Fake Person' }).length, 1);
  assert.equal(F([{ name: 'Fake Person', phone: '5550100' }, { name: 'Fake Person', phone: '5550101' }],
    { name: 'Fake Person' }).length, 2);
});

test('8 name-prefix: compound placeholder name/id skipped, mohalla Unassigned, real compound kept', () => {
  assert.equal(namePrefixLookupMatches([nc({ name: 'Unknown / N/A' })], 'un').length, 0);
  assert.equal(namePrefixLookupMatches([nc({ id: 'unknown / n/a' })], 'ra').length, 0);
  assert.equal(namePrefixLookupMohalla(nc({ mohalla: 'Unknown / N/A', area: '' })), 'Unassigned');
  assert.equal(namePrefixLookupMatches([nc({ name: 'Raja / Fake' })], 'ra').length, 1);
});

test('9 name-prefix: hyphenated name second word and punctuated query match', () => {
  assert.equal(namePrefixLookupMatches([nc({ name: 'Fake-Person' })], 'person').length, 1);
  assert.equal(namePrefixLookupMatches([nc({ name: 'Fake Person' })], 'fake-per').length, 1);
});

test('10 name-prefix: zero id skipped in matches and HTML', () => {
  assert.equal(namePrefixLookupMatches([nc({ id: '0' }), nc({ id: '00' })], 'ra').length, 0);
  assert.equal(namePrefixLookupHtml([nc({ id: '0' })]), '');
});

test('11 name-prefix: removed/trashed/void gone, HTML drops gone rows', () => {
  assert.equal(namePrefixLookupMatches(
    [nc({ status: 'removed' }), nc({ id: 'c2', status: 'trashed' }), nc({ id: 'c3', status: 'void' }), nc({ id: 'c4', deleted: 'removed' })],
    'ra').length, 0);
  assert.ok(!namePrefixLookupHtml([nc({ status: 'archived' })]).includes('Raja Fake'));
});

test('12 name-prefix: decorated customerNumber parses for order, stored shape kept', () => {
  const rows = [nc({ id: 'c2', customerNumber: 'No. 2' }), nc({ id: 'c10', customerNumber: '1,000' })];
  const r = namePrefixLookupMatches(rows, 'ra');
  assert.equal(r[0].customerNumber, 2);
  assert.equal(r[1].customerNumber, 1000);
  assert.equal(rows[0].customerNumber, 'No. 2');
});

test('13 name-prefix: punctuated status labels honoured, compound placeholder dues hidden', () => {
  assert.ok(namePrefixLookupHtml([nc()], { 'cust-1': 'Baqaya PKR 500' }, { 'cust-1': ['overdue!'] }).includes('qc-dues-overdue'));
  assert.ok(namePrefixLookupHtml([nc()], { 'cust-1': 'Paid up' }, { 'cust-1': ['paid-up.'] }).includes('qc-name-paid-up'));
  assert.ok(!namePrefixLookupHtml([nc()], { 'cust-1': 'Unknown / N/A' }).includes('Unknown'));
});

test('14 name-prefix: throwing dues/status map getter guarded, row still renders', () => {
  const evil = {};
  Object.defineProperty(evil, 'cust-1', { get() { throw new Error('boom'); } });
  assert.ok(namePrefixLookupHtml([nc()], evil, evil).includes('Raja Fake'));
});

test('15 profile-tabs: slash/dot/full-date/single-digit months canonicalise, impossible refused', () => {
  const r = profileTabCounts(pc({ bills: [
    { month: '2026/12' }, { month: '2026.12' }, { month: '2026-12-01' }, { month: '2026-1' }, { month: '2026/13' },
  ] }), []);
  assert.equal(r.billingMonths, 2);
});

test('16 profile-tabs: done/completed/solved/withdrawn/invalid complaints are not open', () => {
  const rows = ['done', 'completed', 'solved', 'withdrawn', 'invalid']
    .map((status, i) => cmp({ id: `CMP-${i}`, status }));
  rows.push(cmp({ id: 'CMP-9', status: 'In Progress' }));
  assert.equal(profileTabCounts(pc(), rows).openComplaints, 1);
});

test('17 profile-tabs: cleared/written-off/completed baqaya not unpaid, signed/grouped cents count', () => {
  const r = profileTabCounts(pc(), [], [
    baq({ status: 'cleared' }), baq({ id: 'b2', status: 'written-off' }), baq({ id: 'b3', status: 'completed' }),
    baq({ id: 'b4', remainingCents: '+500' }), baq({ id: 'b5', remainingCents: '1,000' }),
  ]);
  assert.equal(r.unpaidBaqaya, 2);
});

test('18 profile-tabs: zero/compound customer id owns nothing, zero row ids never dedupe', () => {
  assert.equal(profileTabCounts(pc({ id: '0' }), [cmp({ customerId: '0' })]).openComplaints, 0);
  assert.equal(profileTabCounts(pc({ id: 'unknown / n/a' }), [cmp({ customerId: 'unknown / n/a' })]).openComplaints, 0);
  assert.equal(profileTabCounts(pc(), [cmp({ id: '0' }), cmp({ id: '00' })]).openComplaints, 2);
  assert.equal(profileTabCounts(pc(), [], [baq({ id: '0' }), baq({ id: '00' })]).unpaidBaqaya, 2);
});

test('19 profile-tabs: removed/trashed bill, complaint and baqaya rows never count', () => {
  const r = profileTabCounts(
    pc({ bills: [{ month: '2026-12', status: 'removed' }, { month: '2026-11', deleted: 'trashed' }, { month: '2026-10' }] }),
    [cmp({ status: 'removed' }), cmp({ id: 'CMP-2', deleted: 'trashed' }), cmp({ id: 'CMP-3' })],
    [baq({ status: 'trashed' }), baq({ id: 'b2', deleted: 'removed' }), baq({ id: 'b3' })],
  );
  assert.deepEqual(r, { billingMonths: 1, openComplaints: 1, unpaidBaqaya: 1 });
});

test('20 profile-tabs: placeholder/zero baqaya owner is unrecorded, placeholder complaint owner is not', () => {
  const r = profileTabCounts(pc(), [cmp({ customerId: 'unknown / n/a' })],
    [baq({ customerId: 'unknown / n/a' }), baq({ id: 'b2', customerId: '0' })]);
  assert.equal(r.openComplaints, 0);
  assert.equal(r.unpaidBaqaya, 2);
});
