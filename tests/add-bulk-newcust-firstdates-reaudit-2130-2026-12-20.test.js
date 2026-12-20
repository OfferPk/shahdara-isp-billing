// Add Customer bulk/new-customers/first-dates re-audit — pattern-fake only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parsePrivateRosterJson, parsePrivateRosterCsv, importPrivateRoster,
  customerHasPackage, customerHasPhone, isIncompleteCustomer, applyBulkSetup
} from '../bulk-onboarding-grid.js';
import { createInitialState, addCustomer } from '../core.js';
import { calculateNewCustomers, newCustomersSectionHtml } from '../dashboard-new-customers.js';
import {
  historyFirstDates, historyFirstDatesIsCharge, historyFirstDatesIsPayment
} from '../history-first-dates.js';

const REF = new Date('2026-12-20T12:00:00Z');
const entry = (over = {}) => ({ name: 'Fake One', mohalla: 'Bani', free: false, phone: '', package: null, nameUrdu: '', connectionDate: '', ...over });
const nc = (over = {}) => ({ id: 'n1', name: 'Fake New', mohalla: 'CHARYAA', packageSpeed: '10Mbps', monthlySellingAmount: 1500, connectionDate: '2026-12-05', addedOn: '2026-12-05', ...over });

test('1 placeholder roster cells are absent, alias fallback wins', () => {
  const r = parsePrivateRosterJson(JSON.stringify([
    { name: 'unknown', customerName: 'Fake One', phone: '-', mobile: '03001234567' },
    { name: 'Fake Two', package: 'N/A', fee: '-', connectionDate: 'UNKNOWN!', mohalla: 'unknown', nameUrdu: '-' }
  ]));
  assert.equal(r.skipped.length, 0);
  assert.equal(r.entries[0].name, 'Fake One');
  assert.equal(r.entries[0].phone, '+923001234567');
  assert.deepEqual(
    [r.entries[1].package, r.entries[1].connectionDate, r.entries[1].mohalla, r.entries[1].nameUrdu],
    [null, '', '', '']);
});

test('2 free flag spellings: punctuation, fullwidth, on, Urdu yes', () => {
  const r = parsePrivateRosterJson(JSON.stringify(
    ['FREE.', 'haan!', 'ｆｒｅｅ', 'on', 'جی ہاں'].map((free, i) => ({ name: `Fake ${i}`, free }))));
  assert.deepEqual(r.entries.map(e => e.free), [true, true, true, true, true]);
});

test('3 hasPackage: placeholder/junk amount no, Urdu/comma amount yes', () => {
  assert.equal(customerHasPackage({ packageSpeed: '-' }), false);
  assert.equal(customerHasPackage({ monthlySellingAmount: true }), false);
  assert.equal(customerHasPackage({ monthlySellingAmount: '0x5dc' }), false);
  assert.equal(customerHasPackage({ monthlySellingAmount: [1500] }), false);
  assert.equal(customerHasPackage({ monthlySellingAmount: '۱٬۵۰۰' }), true);
  assert.equal(customerHasPackage({ monthlySellingAmount: '1,500' }), true);
});

test('4 hasPhone: placeholder is not a phone', () => {
  for (const phone of ['-', 'N/A', 'unknown', '—']) assert.equal(customerHasPhone({ phone }), false, phone);
  assert.equal(customerHasPhone({ phone: '03001234567' }), true);
});

test('5 gone/free variants: incomplete excludes gone, free is package-complete', () => {
  assert.equal(isIncompleteCustomer({ archived: 'true', phone: '', packageSpeed: '' }), false);
  assert.equal(isIncompleteCustomer({ isDeleted: true, phone: '', packageSpeed: '' }), false);
  assert.equal(isIncompleteCustomer({ status: 'deleted', phone: '', packageSpeed: '' }), false);
  assert.equal(isIncompleteCustomer({ isFreeConnection: 'yes', phone: '03001234567', packageSpeed: '' }), false);
  assert.equal(isIncompleteCustomer({ isFreeConnection: 1, phone: '03001234567', packageSpeed: '' }), false);
});

test('6 grid never prices a free-variant customer; archived-variant refused', () => {
  let st = addCustomer(createInitialState([]), 'Free Fake', REF, { mohalla: 'Bani', phone: '+923001234567' });
  st = { ...st, customers: st.customers.map(c => ({ ...c, isFreeConnection: 'yes' })) };
  const r = applyBulkSetup(st, [{ customerId: st.customers[0].id, packageId: '15mbps-unlimited', phone: '' }], { referenceDate: REF });
  assert.equal(r.updated[0].freePackageSkipped, true);
  assert.equal(r.nextState.customers[0].monthlySellingAmount || 0, 0);
  const st2 = { ...st, customers: st.customers.map(c => ({ ...c, isFreeConnection: false, archived: 'true' })) };
  const r2 = applyBulkSetup(st2, [{ customerId: st2.customers[0].id, phone: '03007654321' }], { referenceDate: REF });
  assert.match(r2.failed[0].error, /archived/);
  assert.equal(r2.nextState.customers[0].phone, '+923001234567');
});

test('7 grid id identity folds case/leading-zero, stored id unchanged', () => {
  let st = addCustomer(createInitialState([]), 'Bulk Fake', REF, { mohalla: 'Bani' });
  st = { ...st, customers: st.customers.map(c => ({ ...c, id: 'C001' })) };
  const r = applyBulkSetup(st, [{ customerId: 'c1', phone: '03001234567' }], { referenceDate: REF });
  assert.equal(r.failed.length, 0);
  assert.equal(r.nextState.customers[0].id, 'C001');
  assert.equal(r.nextState.customers[0].phone, '+923001234567');
});

test('8 import fee bool/array/hex refused with rollback', () => {
  for (const fee of [true, [1500], '0x5dc']) {
    const r = importPrivateRoster(createInitialState([]),
      [entry({ package: { packageId: null, packageLabel: 'Custom', fee } })], { referenceDate: REF });
    assert.equal(r.added, 0, String(fee));
    assert.equal(r.nextState.customers.length, 0);
    assert.match(r.failed[0].error, /Invalid fee/);
  }
});

test('9 CSV header with parenthetical currency still maps the fee', () => {
  const r = parsePrivateRosterCsv('Name,Monthly Fee (PKR),Mobile Number\nFake One,1500,03001234567');
  assert.equal(r.entries.length, 1);
  assert.equal(r.entries[0].package.fee, 1500);
  assert.equal(r.entries[0].phone, '+923001234567');
});

test('10 connection date slash/datetime read, absurd year refused', () => {
  for (const d of ['2026/12/01', '2026-12-01T10:00:00']) {
    assert.equal(parsePrivateRosterJson(JSON.stringify([{ name: 'Fake One', connectionDate: d }])).entries[0].connectionDate, '2026-12-01');
  }
  for (const d of ['0001-01-01', '9999-12-31']) {
    const r = parsePrivateRosterJson(JSON.stringify([{ name: 'Fake One', connectionDate: d }]));
    assert.equal(r.entries.length, 0, d);
  }
});

test('11 bulk throwing getter reads as absent, never crashes', () => {
  const c = { id: 'c1', name: 'Fake One' };
  Object.defineProperty(c, 'archived', { get() { throw new Error('boom'); } });
  assert.equal(isIncompleteCustomer(c), true);
  const e = entry();
  Object.defineProperty(e, 'phone', { get() { throw new Error('boom'); } });
  const r = importPrivateRoster(createInitialState([]), [e], { referenceDate: REF });
  assert.equal(r.added, 1);
});

test('12 new-customers placeholder name/package/mohalla never print', () => {
  const s = calculateNewCustomers({ customers: [nc({ name: 'UNKNOWN!', packageSpeed: '-', mohalla: 'N/A!', area: 'Gangall' })] }, REF);
  assert.equal(s.customers[0].name, '');
  assert.equal(s.customers[0].package, '');
  assert.notEqual(s.customers[0].mohalla, 'N/A!');
  const html = newCustomersSectionHtml({ customers: [{ name: 'unknown', package: '-', mohalla: 'N/A', duesCents: 150000 }] });
  assert.ok(!html.includes('unknown') && !html.includes('N/A'));
});

test('13 new-customers gone variants never appear', () => {
  for (const over of [{ archived: 'deleted' }, { archived: 'voided' }, { isDeleted: true }, { isArchived: 'yes' }, { status: 'trashed' }]) {
    assert.equal(calculateNewCustomers({ customers: [nc(over)] }, REF).customerCount, 0, JSON.stringify(over));
  }
});

test('14 new-customers free spellings owe PKR 0', () => {
  for (const f of ['haan', 'free', 'FREE.']) {
    assert.equal(calculateNewCustomers({ customers: [nc({ isFreeConnection: f })] }, REF).customers[0].duesCents, 0, f);
  }
});

test('15 new-customers amount suffix spellings parse', () => {
  for (const a of ['1500/-', 'Rs. 1,500', '1500 Rs']) {
    assert.equal(calculateNewCustomers({ customers: [nc({ monthlySellingAmount: a })] }, REF).customers[0].duesCents, 150000, a);
  }
});

test('16 placeholder connection date falls back; slash date reads', () => {
  const s = calculateNewCustomers({ customers: [nc({ connectionDate: 'UNKNOWN!', addedOn: '2026-12-06' })] }, REF);
  assert.equal(s.customers[0].joinedDate, '2026-12-06');
  assert.equal(calculateNewCustomers({ customers: [nc({ connectionDate: '2026/12/05' })] }, REF).customerCount, 1);
});

test('17 duplicate id identity counted once', () => {
  const s = calculateNewCustomers({ customers: [
    nc({ id: 'C001' }), nc({ id: 'c1', name: 'Fake Two' }), nc({ id: 'ｃ００１', name: 'Fake Three' })
  ] }, REF);
  assert.equal(s.customerCount, 1);
});

test('18 dashboard throwing getter reads as absent', () => {
  const c = nc();
  Object.defineProperty(c, 'archived', { get() { throw new Error('boom'); } });
  assert.equal(calculateNewCustomers({ customers: [c] }, REF).customerCount, 1);
});

test('19 first-dates voided/status variants never count', () => {
  for (const over of [{ voided: 'deleted' }, { voided: 'cancelled!' }, { status: 'void' }, { isVoided: true }]) {
    assert.equal(historyFirstDatesIsPayment({ type: 'payment', amountCents: 100, ...over }), false, JSON.stringify(over));
  }
  assert.equal(historyFirstDatesIsCharge({ type: 'charge', amountCents: 100, status: 'deleted' }), false);
});

test('20 first-dates type/date spellings, absurd year, getter safety', () => {
  assert.equal(historyFirstDatesIsPayment({ type: 'payment!', amountCents: 100 }), true);
  assert.equal(historyFirstDatesIsPayment({ type: 'ادائیگی', amountCents: 100 }), true);
  assert.equal(historyFirstDatesIsCharge({ type: 'بل', amountCents: 100 }), true);
  const d = historyFirstDates([
    { type: 'charge', amountCents: 100, date: '2026-12-01T10:00:00' },
    { type: 'payment', amountCents: 100, date: '2026/12/02' },
    { type: 'charge', amountCents: 100, date: '0000-01-01' }
  ]);
  assert.deepEqual([d.firstBillDate, d.firstPaymentDate], ['2026-12-01', '2026-12-02']);
  const e = { type: 'charge', amountCents: 100 };
  Object.defineProperty(e, 'date', { get() { throw new Error('boom'); } });
  assert.equal(historyFirstDates([e]).hasBill, true);
});
