// Batch24 Due List (Chief, 2026-12-29) — 4 fix:
// 1) Exact-ID cap reserve + '#ID' sirf exact (phone-substring nahi);
//    bare digits ka purana partial qanoon barqarar.
// 2) Receipt ID shaklein shared canonical parser se, match+lift
//    dono, stored side bhi canonical, '#102a' match nahi.
// 3) Mohalla/priority filter exact ko rokay to banner + Clear
//    button, filter auto-clear nahi.
// 4) Installation rakam: type=text, Urdu/comma qabool, exponent/
//    sub-paisa reject, typed rakam re-render par mehfooz.
// Pattern-fake only — asal customer data kabhi nahi.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const store = {};
globalThis.localStorage = {
  getItem: (k) => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: (k) => { delete store[k]; },
};

const {
  recoveryRowMatches, compareRecoveryRows, sortRecoveryRows,
  selectRecoveryGroupRows, recoveryExactIdOutsideFilter,
  recoveryExactIdForQuery, parseRecoveryInstallAmount
} = await import('../owner-ui.js');
const {
  parseCanonicalCustomerNumber, customerMatchesSearchField
} = await import('../customer-search-filter.js');

const read = (n) => readFileSync(new URL(`../${n}`, import.meta.url), 'utf8');

const row = (customerNumber, extra = {}) => ({
  customerId: `pattern-${customerNumber}-${extra.group ?? 'Low Priority'}`,
  customerNumber,
  name: `Pattern ${customerNumber}`,
  area: 'Pattern Mohalla',
  package: '10 Mbps',
  group: 'Low Priority',
  phone: '03001234567',
  outstandingCents: 200000,
  priorityScore: 10,
  chargesCents: 0,
  installationPendingCents: 0,
  waadaDue: false,
  ...extra
});
const cust = (r, extra = {}) => ({
  id: r.customerId, customerNumber: r.customerNumber, name: r.name,
  phone: r.phone, area: r.area, ...extra
});
const matches = (r, query, filter = {}) =>
  recoveryRowMatches(r, cust(r), { query, mohalla: 'all', priority: 'all', ...filter });

// ---------- Fix 2: shared canonical parser, receipt shaklein ----------
test('B24 Due2: receipt shaklein sab canonical 102', () => {
  for (const shape of [
    '102', '#102', '#102.', '# 102', '##102', '0102', '#0102',
    'ID 102', 'ID:102', 'ID: 102', 'id 102', 'No.102', 'No. 102',
    'No102', 'number 102', 'customer id 102', 'connection id: 102',
    '102.0', '102.00', '102.', '۱۰۲', '#۱۰۲', '١٠٢',
    '１０２', '＃１０２', 'ＩＤ：１０２', '  #102  '
  ]) {
    assert.equal(parseCanonicalCustomerNumber(shape), '102', shape);
  }
  assert.equal(parseCanonicalCustomerNumber(102), '102');
  assert.equal(parseCanonicalCustomerNumber(102.0), '102');
  // Lamba number float rounding se parosi nahi banta.
  assert.equal(parseCanonicalCustomerNumber('9007199254740993'), '9007199254740993');
});

test('B24 Due2: ghair-ID shaklein null — #102a kabhi match nahi', () => {
  for (const shape of [
    '#102a', '102a', 'ID 102a', 'No.102a', '102.5', '102..0',
    '1 02', '', '   ', '#', 'ID', 'ali', '03001027777x',
    '0', '#0', '000', '0.0', '-102', '+102', '1e3'
  ]) {
    assert.equal(parseCanonicalCustomerNumber(shape), null, shape);
  }
  assert.equal(parseCanonicalCustomerNumber(null), null);
  assert.equal(parseCanonicalCustomerNumber(undefined), null);
  assert.equal(parseCanonicalCustomerNumber(true), null);
  assert.equal(parseCanonicalCustomerNumber(['102']), null);
  assert.equal(parseCanonicalCustomerNumber(102.5), null);
});

test('B24 Due2: Customers userid bhi wohi parser — stored side canonical', () => {
  const byNumber = (customerNumber) => ({ id: 'pattern-x', customerNumber, name: 'Pattern' });
  for (const stored of [102, '102', '102.0', '#0102', '１０２', 'ID: 102']) {
    assert.equal(customerMatchesSearchField(byNumber(stored), 'userid', '#102.'), true, String(stored));
    assert.equal(customerMatchesSearchField(byNumber(stored), 'userid', 'ID 102'), true, String(stored));
  }
  assert.equal(customerMatchesSearchField(byNumber(102), 'userid', '#102a'), false);
  assert.equal(customerMatchesSearchField(byNumber(1020), 'userid', '#102'), false);
  assert.equal(customerMatchesSearchField(byNumber(0), 'userid', '0'), false);
  assert.equal(customerMatchesSearchField(byNumber(36), 'userid', '036'), true);
});

// ---------- Fix 1 (match hissa): #ID sirf exact, bare partial barqarar ----------
test('B24 Due1: #102 phone-substring wala #777 nahi laata', () => {
  const exact = row(102);
  const phoneTwin = row(777, { phone: '03001027777' });
  assert.equal(matches(exact, '#102'), true);
  assert.equal(matches(phoneTwin, '#102'), false);
  // Label/receipt shaklein bhi sirf exact hain.
  for (const shape of ['#102.', 'ID 102', 'ID:102', 'No.102', '102.0', '＃１０２']) {
    assert.equal(matches(exact, shape), true, shape);
    assert.equal(matches(phoneTwin, shape), false, shape);
  }
  // #102a kisi se nahi — exact se bhi nahi, phone se bhi nahi.
  assert.equal(matches(exact, '#102a'), false);
  assert.equal(matches(phoneTwin, '#102a'), false);
});

test('B24 Due1: bare digits purana partial — number hissa + phone substring', () => {
  const exact = row(102);
  const phoneTwin = row(777, { phone: '03001027777' });
  const longer = row(1020);
  assert.equal(matches(exact, '102'), true);
  assert.equal(matches(phoneTwin, '102'), true, 'bare 102 phone substring barqarar');
  assert.equal(matches(longer, '102'), true, 'bare 102 number partial barqarar');
  assert.equal(matches(row(555), '102'), false);
  // Urdu/fullwidth bare digits bhi partial hi hain.
  assert.equal(matches(phoneTwin, '۱۰۲'), true);
  assert.equal(matches(phoneTwin, '１０２'), true);
});

test('B24 Due2: stored shaklein Due match + lift dono mein', () => {
  for (const stored of ['102.0', '#0102', '１０２', 'ID: 102', 102]) {
    assert.equal(matches(row(stored), '#102'), true, String(stored));
    assert.equal(matches(row(stored), 'ID:102'), true, String(stored));
  }
  // Lift: receipt shakl par exact group mein sab se pehle, har sort.
  const rows = [row(555, { outstandingCents: 900000 }), row('102.0', { outstandingCents: 100 })];
  for (const sort of ['priority', 'due-desc', 'due-asc', 'days', 'name']) {
    const sorted = sortRecoveryRows(rows, { sort, query: 'ID:102', lang: 'en' });
    assert.equal(String(sorted[0].customerNumber), '102.0', sort);
  }
  assert.ok(compareRecoveryRows(row(102), row(555), { query: '#102.' }) < 0);
  assert.equal(recoveryExactIdForQuery('installation #102'), '102');
  assert.equal(recoveryExactIdForQuery('ali 102'), null);
  // Installation lafz AND barqarar: exact magar install pending nahi.
  assert.equal(matches(row(102), 'installation #102'), false);
  assert.equal(matches(row(102, { installationPendingCents: 50000 }), 'installation #102'), true);
});

// ---------- Fix 1 (cap hissa): exact budget reserve ----------
test('B24 Due1: Low exact 100 High phone-match ke peeche nahi chhupta', () => {
  const high = Array.from({ length: 100 }, (_, i) =>
    row(1000 + i, { group: 'High Priority', phone: '03001020000', priorityScore: 100 - i }));
  const exact = row(102, { group: 'Low Priority' });
  // Bare '102': sab 101 match (High phone substring, Low exact).
  const filtered = [high, [], [exact]];
  const selection = selectRecoveryGroupRows(filtered, { limit: 100, query: '102', sort: 'priority' });
  assert.equal(selection.exactCount, 1);
  assert.equal(selection.visibleByGroup[0].length, 99, 'ghair-exact limit-1');
  assert.deepEqual(selection.visibleByGroup[2].map(r => r.customerNumber), [102]);
  assert.equal(selection.renderedCount, 100, 'showing hisaab sach: 100 of 101');
  // Show More (+100) par sab aa jatay hain.
  const more = selectRecoveryGroupRows(filtered, { limit: 200, query: '102', sort: 'priority' });
  assert.equal(more.renderedCount, 101);
});

test('B24 Due1: duplicate exact number utni jagah reserve', () => {
  const high = Array.from({ length: 100 }, (_, i) =>
    row(2000 + i, { group: 'High Priority', priorityScore: 100 - i }));
  const exactA = row(102, { group: 'Medium Priority', customerId: 'pattern-dup-a' });
  const exactB = row('102.0', { group: 'Low Priority', customerId: 'pattern-dup-b' });
  const selection = selectRecoveryGroupRows([high, [exactA], [exactB]],
    { limit: 100, query: '#102', sort: 'priority' });
  assert.equal(selection.exactCount, 2);
  assert.equal(selection.visibleByGroup[0].length, 98);
  assert.equal(selection.visibleByGroup[1].length, 1);
  assert.equal(selection.visibleByGroup[2].length, 1);
  assert.equal(selection.renderedCount, 100);
});

test('B24 Due1: exact count limit se zyada ho tab bhi exact hamesha render', () => {
  const exacts = [1, 2, 3].map(i => row(102, { customerId: `pattern-exact-${i}` }));
  const others = Array.from({ length: 5 }, (_, i) => row(3000 + i, { group: 'High Priority' }));
  const selection = selectRecoveryGroupRows([others, [], exacts],
    { limit: 2, query: '#102', sort: 'priority' });
  assert.equal(selection.exactCount, 3);
  assert.equal(selection.visibleByGroup[0].length, 0, 'ghair-exact budget 0');
  assert.equal(selection.visibleByGroup[2].length, 3);
  assert.equal(selection.renderedCount, 3, 'showing 3 of 8 sach');
});

test('B24 Due1: exact query na ho to cap purana qanoon', () => {
  const high = Array.from({ length: 100 }, (_, i) =>
    row(4000 + i, { group: 'High Priority', priorityScore: 100 - i }));
  const low = [row(102)];
  const selection = selectRecoveryGroupRows([high, [], low],
    { limit: 100, query: 'pattern', sort: 'priority' });
  assert.equal(selection.exactCount, 0);
  assert.equal(selection.visibleByGroup[0].length, 100);
  assert.equal(selection.visibleByGroup[2].length, 0);
  assert.equal(selection.renderedCount, 100);
});

// ---------- Fix 3: banner, filter auto-clear nahi ----------
test('B24 Due3: mohalla/priority filter exact rokay to banner number', () => {
  const result = { groups: [
    { name: 'High Priority', customers: [row(777, { group: 'High Priority' })] },
    { name: 'Low Priority', customers: [row(102)] }
  ] };
  assert.equal(recoveryExactIdOutsideFilter(result,
    { query: '#102', mohalla: 'all', priority: 'High Priority' }), '102');
  assert.equal(recoveryExactIdOutsideFilter(result,
    { query: '#102', mohalla: 'k:doosra-mohalla', priority: 'all' }), '102');
  assert.equal(recoveryExactIdOutsideFilter(result,
    { query: '102', mohalla: 'all', priority: 'waada' }), '102');
  // Filter exact ko guzarne de to banner nahi.
  assert.equal(recoveryExactIdOutsideFilter(result,
    { query: '#102', mohalla: 'all', priority: 'Low Priority' }), null);
  assert.equal(recoveryExactIdOutsideFilter(result,
    { query: '#102', mohalla: 'all', priority: 'all' }), null);
  // Exact list mein hi nahi (settled) to banner nahi.
  assert.equal(recoveryExactIdOutsideFilter(result,
    { query: '#999', mohalla: 'all', priority: 'High Priority' }), null);
  // Naam query par banner kabhi nahi.
  assert.equal(recoveryExactIdOutsideFilter(result,
    { query: 'pattern', mohalla: 'k:doosra-mohalla', priority: 'all' }), null);
});

test('B24 Due3: banner + Clear wiring — sirf mohalla/priority saaf, query rehti hai', () => {
  const src = read('owner-ui.js');
  assert.match(src, /data-recovery-clear-exact-filters/);
  assert.match(src, /due_exact_id_outside_filter/);
  assert.match(src, /Exact customer #\$\{exactOutsideFilter\} is outside the mohalla\/priority filter\./);
  const handler = src.slice(src.indexOf('[data-recovery-clear-exact-filters]'),
    src.indexOf('[data-recovery-show-more]'));
  assert.match(handler, /mohalla:'all',priority:'all'/);
  assert.doesNotMatch(handler, /query:''/, 'Clear query saaf nahi karta');
  assert.match(handler, /recoveryMohallaFilter/);
  assert.match(handler, /data-recovery-priority/);
});

// ---------- Fix 4: installation rakam parser + draft ----------
test('B24 Due4: Urdu/Arabic/fullwidth/comma rakam qabool, cents exact', () => {
  const cases = [
    ['500', 50000], ['۵۰۰', 50000], ['٥٠٠', 50000], ['５００', 50000],
    ['1,500', 150000], ['۱٬۵۰۰', 150000], ['１，５００', 150000],
    ['1500.50', 150050], ['۵۰۰٫۵۰', 50050], ['0.01', 1],
    [' 500 ', 50000], ['0500', 50000], ['500.5', 50050]
  ];
  for (const [input, cents] of cases) {
    const parsed = parseRecoveryInstallAmount(input);
    assert.equal(parsed.ok, true, input);
    assert.equal(parsed.cents, cents, input);
    assert.equal(parsed.amount, cents / 100, input);
  }
});

test('B24 Due4: exponent/sub-paisa/zero/ghalat rakam reject — jhoota toast nahi', () => {
  for (const input of [
    '1e3', '1E3', '0.004', '0.001', '500.555', '0', '0.00', '۰۰',
    '', '   ', '-500', '+500', '.5', '500.', 'abc', '500a',
    ',500', '500,', '1,,500', '1.5,0', '1 500', 'Rs500'
  ]) {
    assert.equal(parseRecoveryInstallAmount(input).ok, false, input);
  }
  assert.equal(parseRecoveryInstallAmount(null).ok, false);
  assert.equal(parseRecoveryInstallAmount(true).ok, false);
});

test('B24 Due4: editor type=text + draft map, collect sakht parser se', () => {
  const src = read('owner-ui.js');
  assert.match(src, /<input type="text" inputmode="decimal" autocomplete="off"[^>]*data-recovery-install-input/);
  assert.doesNotMatch(src, /data-recovery-install-input[^>]*type="number"/);
  assert.match(src, /recoveryInstallDraftByCustomer\.get\(String\(row\.customerId\)\)/);
  assert.match(src, /recoveryInstallDraftByCustomer\.set\(String\(installDraftInput\.dataset\.recoveryInstallInput\)/);
  assert.match(src, /recoveryInstallDraftByCustomer\.delete\(String\(customerId\)\)/);
  assert.match(src, /parseRecoveryInstallAmount\(rawAmount\)/);
  assert.match(src, /parsedAmount\.cents>row\.installationPendingCents/);
  assert.doesNotMatch(src, /Number\(String\(input\?\.value/);
});

// ---------- Zero regression: puranay match qanoon ----------
test('B24 Due: naam/phone/mohalla/priority purana match barqarar', () => {
  const r = row(102, { name: 'Pattern Ali', phone: '03415277081' });
  assert.equal(matches(r, 'ali'), true);
  assert.equal(matches(r, '0341527'), true);
  assert.equal(matches(r, '5277081'), true);
  assert.equal(matches(r, 'ali', { priority: 'High Priority' }), false);
  assert.equal(matches(r, 'ali', { priority: 'Low Priority' }), true);
  assert.equal(matches(r, '', { mohalla: 'k:doosra-mohalla' }), false);
  assert.equal(matches(r, ''), true);
});
