// Customers list profile JS batch pin: tab counts, freshness stamp and
// verification tick guards. Pattern-fake data only.
import assert from 'node:assert/strict';
import test from 'node:test';
import { profileTabCounts } from '../profile-tab-counts.js';
import {
  isStrictProfileFreshnessDate,
  latestFieldChangeDateForCustomer,
  latestVerificationDateForCustomer,
  profileFreshnessStampHtml,
  profileFreshnessStampText,
} from '../profile-freshness-stamp.js';
import {
  cleanProfileVerificationTickFields,
  isStrictProfileVerificationTickDate,
  normalizeProfileVerificationTick,
  normalizeProfileVerificationTickList,
  profileVerificationTickForCustomer,
  profileVerificationTickSectionHtml,
  recordProfileVerificationTick,
} from '../profile-verification-tick.js';

const tick = (overrides = {}) => ({
  id: 'PVT-1', customerId: 'CUST-1', verifiedBy: 'Verifier A',
  verifiedDate: '2026-11-05', fieldsChecked: ['name'], ...overrides,
});

test('1 tab months: Urdu-digit/padded variants fold, impossible months refused', () => {
  const c = { id: 'c1', bills: [{ month: '2026-11' }, { month: ' 2026-11 ' }, { month: '۲۰۲۶-۱۱' }, { month: '2026-13' }, { month: '0000-01' }, { month: '2026-00' }, { month: '2026-1' }, { month: '2026-12' }] };
  assert.equal(profileTabCounts(c, []).billingMonths, 2);
});

test('2 tab months: void/cancelled/deleted bills never count, deleted:false does', () => {
  const c = { id: 'c1', bills: [{ month: '2026-11', status: 'Void' }, { month: '2026-12', deleted: true }, { month: '2026-10', status: 'cancelled' }, { month: '2026-09' }, { month: '2026-08', deleted: 'false' }] };
  assert.equal(profileTabCounts(c, []).billingMonths, 2);
});

test('3 complaints: resolved status folds case and padding', () => {
  const cs = [{ customerId: 'c1', status: 'resolved' }, { customerId: 'c1', status: ' Resolved ' }, { customerId: 'c1', status: 'RESOLVED' }, { customerId: 'c1', status: 'Open' }, { customerId: 'c1' }];
  assert.equal(profileTabCounts({ id: 'c1' }, cs).openComplaints, 2);
});

test('4 complaints: duplicate ids count once, numeric/string ids fold', () => {
  const cs = [{ id: 7, customerId: 'C1', status: 'Open' }, { id: '7', customerId: ' c1 ', status: 'Open' }, { customerId: 'C1', status: 'Open' }, { customerId: 'C1', status: 'Open' }];
  assert.equal(profileTabCounts({ id: 'C1' }, cs).openComplaints, 3);
  assert.equal(profileTabCounts({ id: 5 }, [{ customerId: ' 5 ', status: 'Open' }]).openComplaints, 1);
});

test('5 baqaya: strict cents only, duplicate entries count once', () => {
  const es = [{ id: 'B1', remainingCents: '۵۰۰' }, { id: 'b1', remainingCents: 500 }, { remainingCents: '1,000' }, { remainingCents: true }, { remainingCents: Infinity }, { remainingCents: 0.5 }, { remainingCents: '0x10' }, { remainingCents: -5 }];
  assert.equal(profileTabCounts({ id: 'c1' }, [], es).unpaidBaqaya, 2);
});

test('6 tab counts: a profile with no usable id owns no complaints', () => {
  assert.equal(profileTabCounts({ bills: [] }, [{ customerId: 'c2', status: 'Open' }]).openComplaints, 0);
  assert.equal(profileTabCounts({ id: '  ' }, [{ customerId: '', status: 'Open' }]).openComplaints, 0);
  assert.deepEqual(profileTabCounts([], []), { billingMonths: 0, openComplaints: 0, unpaidBaqaya: 0 });
});

test('7 freshness: numeric and string customer ids are one customer', () => {
  assert.equal(latestFieldChangeDateForCustomer([{ customerId: '5', date: '2026-11-01' }], 5), '2026-11-01');
  assert.equal(latestVerificationDateForCustomer([{ customerId: 5, verifiedDate: '2026-11-02' }], ' 5 '), '2026-11-02');
});

test('8 freshness: Urdu-digit dates fold, year zero is not a date', () => {
  assert.equal(latestFieldChangeDateForCustomer([{ customerId: 'c1', date: '۲۰۲۶-۱۱-۰۵' }], 'c1'), '2026-11-05');
  assert.equal(isStrictProfileFreshnessDate('0000-01-01'), false);
});

test('9 freshness: duplicate ticks read the latest valid date', () => {
  const ts = [{ customerId: 'c1', verifiedDate: 'bad' }, { customerId: 'c1', verifiedDate: '2026-11-05' }, { customerId: 'c1', verifiedDate: '2026-11-09' }];
  assert.equal(latestVerificationDateForCustomer(ts, 'c1'), '2026-11-09');
});

test('10 stamp: forged texts fall back, placeholder-less template keeps the date', () => {
  assert.equal(profileFreshnessStampText({ date: '2026-11-05' }, { checkedOn: {}, neverChecked: 42 }), 'Checked on 2026-11-05.');
  assert.equal(profileFreshnessStampText({ date: '' }, { neverChecked: {} }), 'Not checked yet.');
  assert.ok(profileFreshnessStampText({ date: '2026-11-05' }, { checkedOn: 'Checked.' }).includes('2026-11-05'));
  assert.ok(profileFreshnessStampHtml({ id: 'c1' }, [], [], { heading: 123 }).includes('Profile freshness'));
  assert.ok(!profileFreshnessStampHtml({ id: 'c1' }, [], [], { heading: '   ' }).includes('<h4>'));
});

test('11 stamp: a throwing or junk formatter falls back to the ISO date', () => {
  const f = { date: '2026-11-05' };
  assert.equal(profileFreshnessStampText(f, {}, () => { throw new Error('x'); }), 'Checked on 2026-11-05.');
  assert.equal(profileFreshnessStampText(f, {}, () => ({})), 'Checked on 2026-11-05.');
  assert.equal(profileFreshnessStampText(f, {}, () => '  '), 'Checked on 2026-11-05.');
});

test('12 stamp: dollar signs in the formatted date stay literal', () => {
  assert.equal(profileFreshnessStampText({ date: '2026-11-05' }, {}, () => '$$&'), 'Checked on $$&.');
  const h = profileFreshnessStampHtml({ id: 'c1' }, [{ customerId: 'c1', date: '2026-11-05' }], [], {}, () => '$$&');
  assert.ok(!h.includes('{date}'));
  assert.ok(h.includes('$$&amp;'));
});

test('13 stamp: bidi and zero-width marks are stripped from labels', () => {
  const h = profileFreshnessStampHtml({ id: 'c1' }, [], [], { heading: 'Fresh\u202Eevil\u200B', neverChecked: 'None\u202E yet' });
  assert.ok(!h.includes('\u202E'));
  assert.ok(!h.includes('\u200B'));
});

test('14 tick: numeric ids normalize and look up as their string form', () => {
  const n = normalizeProfileVerificationTick(tick({ id: 7, customerId: 5 }));
  assert.equal(n.id, '7');
  assert.equal(n.customerId, '5');
  assert.equal(profileVerificationTickForCustomer([tick({ customerId: 5 })], 5).id, 'PVT-1');
});

test('15 tick: invisible-only verifier refused, cap never splits a character', () => {
  assert.equal(normalizeProfileVerificationTick(tick({ verifiedBy: ' \u200B\u202E ' })), null);
  assert.equal(normalizeProfileVerificationTick(tick({ verifiedBy: 'Verifier\u202E\nA' })).verifiedBy, 'Verifier A');
  const by = normalizeProfileVerificationTick(tick({ verifiedBy: '😀'.repeat(70) })).verifiedBy;
  assert.equal([...by].length, 60);
});

test('16 tick: fields-checked folds case, padding and fullwidth', () => {
  assert.deepEqual(
    cleanProfileVerificationTickFields([' Name ', 'MOHALLA', 'ｐａｃｋａｇｅ', 'number\u200B']),
    ['name', 'number', 'mohalla', 'package'],
  );
});

test('17 tick: another customer id collision refused, zero-width duplicate deduped', () => {
  const out = recordProfileVerificationTick([tick()], tick({ id: 'pvt-1', customerId: 'CUST-2' }));
  assert.equal(out.length, 1);
  assert.equal(out[0].customerId, 'CUST-1');
  assert.equal(normalizeProfileVerificationTickList([tick(), tick({ id: 'PVT\u200B-1', customerId: 'CUST-2' })]).length, 1);
});

test('18 tick: Urdu-digit date folds, year zero refused', () => {
  assert.equal(normalizeProfileVerificationTick(tick({ verifiedDate: '۲۰۲۶-۱۱-۰۵' })).verifiedDate, '2026-11-05');
  assert.equal(normalizeProfileVerificationTick(tick({ verifiedDate: '0000-01-01' })), null);
  assert.equal(isStrictProfileVerificationTickDate('0000-06-01'), false);
});

test('19 tick section: forged labels fall back to defaults', () => {
  assert.ok(profileVerificationTickSectionHtml({ id: 'CUST-1' }, [], null).includes('Profile verification'));
  assert.ok(profileVerificationTickSectionHtml({ id: 'CUST-1' }, [], 'x').includes('Profile verification'));
  const h = profileVerificationTickSectionHtml({ id: 'CUST-1' }, [], { fields: { name: {} } });
  assert.ok(h.includes('Name'));
  assert.ok(!h.includes('[object'));
});

test('20 tick section: junk formatter falls back, numeric profile shows its tick', () => {
  const h = profileVerificationTickSectionHtml({ id: 5 }, [tick({ customerId: 5 })], {}, () => { throw new Error('x'); });
  assert.ok(h.includes('2026-11-05'));
  const h2 = profileVerificationTickSectionHtml({ id: 'CUST-1' }, [tick()], {}, () => ({}));
  assert.ok(h2.includes('2026-11-05'));
  assert.ok(!h2.includes('[object'));
});
