// QC priority / customer-card / quick-add re-audit JS batch pins.
// Pattern-fake data only. Each test names the counted fix it pins.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as qc2 from '../qc2-priority.js';
import * as qc3 from '../qc3-customer-card.js';
import * as qa from '../quick-collect-new-customer-quick-add.js';

const CAT = [{ label: '10Mbps Unlimited', id: '10mbps', price: 2500 }];
const throwing = (field) => Object.defineProperty({}, field, {
  enumerable: true,
  get() { throw new Error('damaged'); },
});

test('fix 1: a duplicate scorer row never shadows the first tier', () => {
  const m = qc2.qc2PriorityByCustomerId({ groups: [
    { customers: [{ customerId: '7', group: 'High Priority' }] },
    { customers: [{ customerId: '007', group: 'Low Priority' }] },
  ] });
  assert.equal(m.size, 1);
  assert.equal(m.get('7').group, 'High Priority');
});

test('fix 2: numeric and leading-zero customer ids canonicalise', () => {
  const m = qc2.qc2PriorityByCustomerId({ groups: [{ customers: [
    { customerId: 42, group: 'High Priority' },
    { customerId: '042', group: 'Low Priority' },
    { customerId: 0, group: 'Low Priority' },
    { customerId: -3, group: 'Low Priority' },
  ] }] });
  assert.equal(m.size, 1);
  assert.equal(m.get('42').group, 'High Priority');
});

test('fix 3: throwing scorer reads are missing fields, never a crash', () => {
  assert.equal(qc2.qc2PriorityByCustomerId(throwing('groups')).size, 0);
  const m = qc2.qc2PriorityByCustomerId({ groups: [{ customers: [
    throwing('customerId'),
    { customerId: '9', group: 'Low Priority' },
  ] }] });
  assert.equal(m.size, 1);
  assert.equal(qc2.qc2TopReason(throwing('reasons')), null);
  assert.deepEqual(qc2.qc2HighBalanceTiers(throwing('openBillCount')), []);
  assert.equal(qc2.qc2CardPriority(throwing('group')), null);
});

test('fix 4: sub-paisa and absurd dues are never a High balance', () => {
  assert.equal(qc2.qc2HasHighBalance(2000), true);
  assert.equal(qc2.qc2HasHighBalance('2,000.50'), true);
  assert.equal(qc2.qc2HasHighBalance(2000.001), false);
  assert.equal(qc2.qc2HasHighBalance(1000000000), false);
});

test('fix 5: fractional and absurd tier counts earn no tier label', () => {
  assert.deepEqual(qc2.qc2HighBalanceTiers({ openBillCount: 2, longestOverdueDays: 90 }),
    ['multi-month', 'long-overdue']);
  assert.deepEqual(qc2.qc2HighBalanceTiers({ openBillCount: 2.5, longestOverdueDays: 90.5 }), []);
  assert.deepEqual(qc2.qc2HighBalanceTiers({ openBillCount: 1201, longestOverdueDays: 36501 }), []);
});

test('fix 6: absurd-year months sort last and exact ties order by id', () => {
  const sorted = qc2.qc2SortByOldestFirst([
    { name: 'absurd-old', earliestUnpaidMonth: '1999-01', totalDues: 9000, customerNumber: 1, id: '1' },
    { name: 'tie-10', earliestUnpaidMonth: '2026-01', totalDues: 100, customerNumber: 5, id: '10' },
    { name: 'tie-9', earliestUnpaidMonth: '2026-01', totalDues: 100, customerNumber: 5, id: '9' },
    { name: 'absurd-future', earliestUnpaidMonth: '9999-12', totalDues: 8000, customerNumber: 2, id: '2' },
  ]);
  assert.deepEqual(sorted.map((e) => e.name), ['tie-9', 'tie-10', 'absurd-old', 'absurd-future']);
});

test('fix 7: oldest-first spellings fold and placeholder reasons skip', () => {
  assert.equal(qc2.qc2SortOrderFromValue('oldest-first'), 'oldest');
  assert.equal(qc2.qc2SortOrderFromValue('Oldest_First'), 'oldest');
  assert.equal(qc2.qc2TopReason({ reasons: ['unknown', 'tbd', '...', 'Real reason'] }), 'Real reason');
});

test('fix 8: placeholder package spellings name no package', () => {
  for (const packageSpeed of ['unknown', 'tbd', 'unassigned', '...']) {
    const actions = qc3.qc3CardActions({ packageSpeed }, CAT);
    assert.equal(actions.packageName, '');
    assert.equal(actions.monthlyPackage, null);
  }
});

test('fix 9: throwing customer fields are missing, the card still reads', () => {
  const customer = throwing('phone');
  customer.packageSpeed = '10Mbps Unlimited';
  Object.defineProperty(customer, 'unrelated', {
    enumerable: true,
    get() { throw new Error('damaged'); },
  });
  const actions = qc3.qc3CardActions(customer, CAT);
  assert.equal(actions.callHref, null);
  assert.equal(actions.packageName, '10Mbps Unlimited');
  assert.equal(actions.monthlyPackage, 2500);
  const damagedFee = throwing('monthlySellingAmount');
  damagedFee.packageSpeed = '10Mbps Unlimited';
  assert.equal(qc3.qc3MonthlyPackage(damagedFee, CAT), 2500);
});

test('fix 10: placeholder and absurd phones give no tel link', () => {
  assert.equal(qc3.qc3CardActions({ phone: '03333333333' }).callHref, null);
  assert.equal(qc3.qc3CardActions({ phone: '03000000000' }).callHref, null);
  assert.equal(qc3.qc3CardActions({ phone: '0301234567890123' }).callHref, null);
  assert.equal(qc3.qc3CardActions({ phone: '03012345678' }).callHref, 'tel:03012345678');
});

test('fix 11: signed and fallback GPS spellings read, 0,0 never maps', () => {
  assert.ok(qc3.qc3CardActions({ gpsLat: '+33.7', gpsLng: '+73.1' }).mapsUrl.includes('33.7,73.1'));
  assert.ok(qc3.qc3CardActions({ gpsLat: 'junk', lat: '33.7', lng: '73.1' }).mapsUrl.includes('33.7,73.1'));
  assert.equal(qc3.qc3CardActions({ lat: 0, lng: 0 }).mapsUrl, null);
  assert.equal(qc3.qc3CardActions({ gpsLat: '0.00', gpsLng: '0' }).mapsUrl, null);
});

test('fix 12: control characters never reach the package name', () => {
  assert.equal(qc3.qc3CardActions({ packageSpeed: '10Mbps\u0000 Unlimited' }, CAT).packageName,
    '10Mbps Unlimited');
});

test('fix 13: a catalogue id spelling shows its package label', () => {
  assert.equal(qc3.qc3CardActions({ packageSpeed: '10mbps' }, CAT).packageName, '10Mbps Unlimited');
  assert.equal(qc3.qc3CardActions({ packageSpeed: '10Mbps Unlimited' }, CAT).packageName,
    '10Mbps Unlimited');
});

const quickInput = (overrides = {}) => ({
  name: 'Pattern Customer A',
  phone: '03012345678',
  mohalla: 'Pattern Mohalla',
  packageId: '5mbps-150gb',
  ...overrides,
});

test('fix 14: placeholder mohalla spellings are refused', () => {
  for (const mohalla of ['unknown', 'N/A', 'mohalla', 'tbd']) {
    assert.ok(qa.validateQuickAddCustomer(quickInput({ mohalla })).errors.mohalla, mohalla);
  }
});

test('fix 15: placeholder customer names are refused', () => {
  for (const name of ['Unknown', 'N/A', 'Customer', 'tbd']) {
    assert.ok(qa.validateQuickAddCustomer(quickInput({ name })).errors.name, name);
  }
});

test('fix 16: numeric phone input reads, placeholder phone refused', () => {
  const numeric = qa.validateQuickAddCustomer(quickInput({ phone: 3012345678 }));
  assert.equal(numeric.errors.phone, undefined);
  assert.equal(numeric.values.phone, '3012345678');
  assert.ok(qa.validateQuickAddCustomer(quickInput({ phone: '03333333333' })).errors.phone);
  assert.ok(qa.validateQuickAddCustomer(quickInput({ phone: '03000000000' })).errors.phone);
});

test('fix 17: package label and Urdu-digit spellings resolve, none is blank', () => {
  assert.equal(qa.validateQuickAddCustomer(quickInput({ packageId: '5Mbps / 150GB' })).values.packageId,
    '5mbps-150gb');
  assert.equal(qa.validateQuickAddCustomer(quickInput({ packageId: '۵Mbps / ۱۵۰GB' })).values.packageId,
    '5mbps-150gb');
  const none = qa.validateQuickAddCustomer(quickInput({ packageId: 'none' }));
  assert.equal(none.errors.package, undefined);
  assert.equal(none.values.package, null);
});

test('fix 18: throwing quick-add input reads are missing fields', () => {
  const input = throwing('name');
  input.phone = '03012345678';
  input.mohalla = 'Pattern Mohalla';
  const result = qa.validateQuickAddCustomer(input);
  assert.ok(result.errors.name);
  assert.equal(result.errors.phone, undefined);
});

test('fix 19: negative, sub-paisa and absurd amounts are not set', () => {
  assert.equal(qa.formatQuickAddAmount(-5), 'Not set');
  assert.equal(qa.formatQuickAddAmount(10.001), 'Not set');
  assert.equal(qa.formatQuickAddAmount(1000000000), 'Not set');
  assert.equal(qa.formatQuickAddAmount(0), 'PKR 0');
  assert.equal(qa.formatQuickAddAmount(1500.5), 'PKR 1,500.5');
});

test('fix 20: summary placeholder and damaged fields stay honest', () => {
  assert.equal(qa.quickAddCustomerSummaryText({
    ok: true,
    customer: { customerNumber: '—', name: 'unknown', mohalla: 'n/a' },
    package: null,
    billed: null,
  }), 'New customer Customer (Mohalla not recorded) added · No package yet — type the amount');
  const damaged = throwing('package');
  damaged.ok = true;
  damaged.customer = { customerNumber: 7, name: 'Pattern Customer A', mohalla: 'Pattern Mohalla' };
  assert.equal(qa.quickAddCustomerSummaryText(damaged),
    'New customer #7 Pattern Customer A (Pattern Mohalla) added · No package yet — type the amount');
});
