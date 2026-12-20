// Slot 7 Customers re-audit 2026-12-20 19:59 PKT — duplicate-detection,
// name-prefix-lookup, profile-tab-counts. Dummy/pattern-fake data only.
// Stored customer ids are never rewritten; canonical keys match only.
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
const cust = (o = {}) => ({ id: 'cust-1', name: 'Fake Person', phone: '03001234567', mohalla: 'Pattern Mohalla', ...o });
const nc = (o = {}) => ({ id: 'cust-1', name: 'Raja Fake', mohalla: 'Pattern Mohalla', customerNumber: 1, ...o });
const pc = (o = {}) => ({ id: 'c1', bills: [], ...o });
const cmp = (o = {}) => ({ id: 'CMP-1', customerId: 'c1', status: 'Open', ...o });

test('1 duplicate: Urdu-digit and fullwidth CNIC match the saved card', () => {
  assert.equal(F([cust({ cnic: '35201-1234567-1' })], { name: 'Other Fake', cnic: '۳۵۲۰۱۱۲۳۴۵۶۷۱' }).length, 1);
  assert.equal(F([cust({ cnic: '3520112345671' })], { name: 'Other Fake', cnic: '３５２０１１２３４５６７１' }).length, 1);
});

test('2 duplicate: tatweel and soft-hyphen names are the same name', () => {
  assert.equal(F([cust({ name: 'احمد رضا' })], { name: 'احمـد رضا' }).length, 1);
  assert.equal(F([cust({ name: 'FakePerson' })], { name: 'Fake­Person' }).length, 1);
});

test('3 duplicate: Arabic-keyboard ي/ك spellings match Urdu ی/ک', () => {
  assert.equal(F([cust({ name: 'علی کریم' })], { name: 'علي كريم' }).length, 1);
});

test('4 duplicate: deleted flag variants and disguised deleted/merged status skipped', () => {
  assert.equal(F([cust({ deleted: 'true' }), cust({ id: 'cust-2', deleted: 1 }), cust({ id: 'cust-3', deleted: 'yes' })], { name: 'Fake Person' }).length, 0);
  assert.equal(F([cust({ status: 'ｄｅｌｅｔｅｄ' }), cust({ id: 'cust-2', status: 'mer​ged' }), cust({ id: 'cust-3', status: 'deleـted' })], { name: 'Fake Person' }).length, 0);
});

test('5 duplicate: throwing-getter row skipped, good row still found', () => {
  const bad = { id: 'cust-9' };
  Object.defineProperty(bad, 'name', { get() { throw new Error('boom'); } });
  assert.equal(F([bad, cust()], { name: 'Fake Person' }).length, 1);
});

test('6 duplicate: placeholder phone/CNIC never exact-match', () => {
  assert.equal(F([cust({ phone: '00000000000' })], { name: 'Other Fake', phone: '00000000000' }).length, 0);
  assert.equal(F([cust({ cnic: '1111111111111' })], { name: 'Other Fake', cnic: '1111111111111' }).length, 0);
});

test('7 duplicate: placeholder mohalla/zone add no context reason', () => {
  const r = F([cust({ mohalla: 'unknown', zone: 'n/a' })], { name: 'Fake Person', mohalla: 'unknown', zone: 'n/a' });
  assert.equal(r.length, 1);
  assert.ok(!r[0].reasons.some(x => x.type === 'context'));
});

test('8 duplicate: canonical id self-exclude/dedupe, placeholder customerId falls back, stored id unchanged', () => {
  assert.equal(F([cust({ id: '012' })], { customerId: '12​', name: 'Fake Person' }).length, 0);
  const rows = [cust({ id: '012' }), cust({ id: '12' })];
  assert.equal(F(rows, { name: 'Fake Person' }).length, 1);
  assert.equal(rows[0].id, '012');
  assert.equal(F([cust()], { customerId: 'unknown', id: 'cust-1', name: 'Fake Person' }).length, 0);
});

test('9 name-prefix: status archived/deleted and fullwidth archived flag excluded', () => {
  assert.equal(namePrefixLookupMatches([nc({ status: 'archived' }), nc({ id: 'cust-2', status: 'deleted' }), nc({ id: 'cust-3', deleted: true })], 'ra').length, 0);
  assert.equal(namePrefixLookupMatches([nc({ archived: 'ｔｒｕｅ' }), nc({ id: 'cust-2', archived: 'ｙｅｓ' })], 'ra').length, 0);
});

test('10 name-prefix: throwing-getter rows skipped in matches and HTML', () => {
  const bad = { id: 'cust-9' };
  Object.defineProperty(bad, 'name', { get() { throw new Error('boom'); } });
  assert.equal(namePrefixLookupMatches([bad, nc()], 'ra').length, 1);
  assert.ok(namePrefixLookupHtml([bad, nc()]).includes('Raja Fake'));
});

test('11 name-prefix: tatweel name, Arabic-alias query, bidi-control query all match', () => {
  assert.equal(namePrefixLookupMatches([nc({ name: 'احمـد رضا' })], 'احمد').length, 1);
  assert.equal(namePrefixLookupMatches([nc({ name: 'علی کریم' })], 'علي').length, 1);
  assert.equal(namePrefixLookupMatches([nc()], '‮ra').length, 1);
});

test('12 name-prefix: N.A. placeholder name skipped, Urdu placeholder mohalla is Unassigned', () => {
  assert.equal(namePrefixLookupMatches([nc({ name: 'N.A.' })], 'n.').length, 0);
  assert.equal(namePrefixLookupMohalla(nc({ mohalla: 'نامعلوم', area: '' })), 'Unassigned');
});

test('13 name-prefix: canonical id rows list once, dues map canonical key honoured', () => {
  assert.equal(namePrefixLookupMatches([nc({ id: '012' }), nc({ id: '12' }), nc({ id: '１２' })], 'ra').length, 1);
  assert.ok(namePrefixLookupHtml([nc({ id: '012' })], { '12': 'Baqaya PKR 500' }).includes('Baqaya PKR 500'));
});

test('14 name-prefix: negative customerNumber becomes 0, fullwidth overdue label honoured', () => {
  assert.equal(namePrefixLookupMatches([nc({ customerNumber: -5 })], 'ra')[0].customerNumber, 0);
  assert.ok(namePrefixLookupHtml([nc()], { 'cust-1': 'Baqaya PKR 500' }, { 'cust-1': ['ｏｖｅｒｄｕｅ'] }).includes('qc-dues-overdue'));
});

test('15 profile-tabs: void/closed/rejected/cancelled complaints not open, missing status still open', () => {
  assert.equal(profileTabCounts(pc(), [cmp({ status: 'Void' }), cmp({ id: 'CMP-2', status: 'Closed' }), cmp({ id: 'CMP-3', status: 'Rejected' }), cmp({ id: 'CMP-4', status: 'Cancelled' })]).openComplaints, 0);
  const c = cmp(); delete c.status;
  assert.equal(profileTabCounts(pc(), [c]).openComplaints, 1);
});

test('16 profile-tabs: disguised resolved and deleted-flag complaints not counted', () => {
  assert.equal(profileTabCounts(pc(), [cmp({ status: 'resolـved' }), cmp({ id: 'CMP-2', status: 'ｒｅｓｏｌｖｅｄ' })]).openComplaints, 0);
  assert.equal(profileTabCounts(pc(), [cmp({ deleted: 'yes' }), cmp({ id: 'CMP-2', deleted: 1 })]).openComplaints, 0);
});

test('17 profile-tabs: dead, paid-status and other-customer baqaya not counted', () => {
  assert.equal(profileTabCounts(pc(), [], [{ id: 'b1', remainingCents: 500, status: 'void' }, { id: 'b2', remainingCents: 500, deleted: 'true' }]).unpaidBaqaya, 0);
  assert.equal(profileTabCounts(pc(), [], [{ id: 'b1', customerId: 'c2', remainingCents: 500 }]).unpaidBaqaya, 0);
  assert.equal(profileTabCounts(pc(), [], [{ id: 'b1', remainingCents: 500, status: 'paid' }, { id: 'b2', remainingCents: 500, status: 'settled' }]).unpaidBaqaya, 0);
});

test('18 profile-tabs: absurd and tiny bill years are not billing months', () => {
  assert.equal(profileTabCounts(pc({ bills: [{ month: '9999-12' }, { month: '2026-10' }] }), []).billingMonths, 1);
  assert.equal(profileTabCounts(pc({ bills: [{ month: '1900-01' }, { month: '2026-10' }] }), []).billingMonths, 1);
});

test('19 profile-tabs: throwing-getter bill/complaint/baqaya rows skipped', () => {
  const badBill = {}; Object.defineProperty(badBill, 'month', { get() { throw new Error('boom'); } });
  const badCmp = { id: 'CMP-9' }; Object.defineProperty(badCmp, 'customerId', { get() { throw new Error('boom'); } });
  const badBaq = { id: 'b9' }; Object.defineProperty(badBaq, 'remainingCents', { get() { throw new Error('boom'); } });
  const r = profileTabCounts(pc({ bills: [badBill, { month: '2026-10' }] }), [badCmp, cmp()], [badBaq, { id: 'b1', remainingCents: 100 }]);
  assert.deepEqual(r, { billingMonths: 1, openComplaints: 1, unpaidBaqaya: 1 });
});

test('20 profile-tabs: placeholder customer id owns nothing, canonical complaint id dedupes', () => {
  assert.equal(profileTabCounts(pc({ id: 'unknown' }), [cmp({ customerId: 'unknown' })]).openComplaints, 0);
  assert.equal(profileTabCounts(pc(), [cmp({ id: '012' }), cmp({ id: '12' })]).openComplaints, 1);
  assert.equal(profileTabCounts(pc(), [cmp({ id: 'unknown' }), cmp({ id: 'n/a' })]).openComplaints, 2);
});
