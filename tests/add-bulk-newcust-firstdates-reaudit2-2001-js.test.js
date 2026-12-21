// Add Customer bulk/new-customers/first-dates re-audit 2 — pattern-fake only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parsePrivateRosterJson, parsePrivateRosterCsv, applyBulkSetup
} from '../bulk-onboarding-grid.js';
import { createInitialState, addCustomer } from '../core.js';
import {
  calculateNewCustomers, newCustomersSectionHtml, renderNewCustomers
} from '../dashboard-new-customers.js';
import {
  historyFirstDates, historyFirstDatesIsCharge, historyFirstDatesIsPayment,
  historyFirstDatesText, historyFirstDatesHtml
} from '../history-first-dates.js';

const REF = new Date('2026-12-20T12:00:00Z');
const nc = (over = {}) => ({ id: 'n1', name: 'Pattern New', mohalla: 'Bani', packageSpeed: '10Mbps', monthlySellingAmount: 1500, connectionDate: '2026-12-05', addedOn: '2026-12-05', ...over });

test('1 bulk compound placeholder absent, alias wins', () => {
  const r = parsePrivateRosterJson(JSON.stringify([{ name: 'unknown / n/a', customerName: 'Pattern Fake', phone: 'unknown / n/a', mobile: '03001234567', package: 'none - tbd', mohalla: 'n/a / unknown', nameUrdu: 'unknown / n/a' }]));
  assert.equal(r.entries.length, 1);
  assert.deepEqual([r.entries[0].name, r.entries[0].phone, r.entries[0].package, r.entries[0].mohalla, r.entries[0].nameUrdu],
    ['Pattern Fake', '+923001234567', null, '', '']);
});

test('2 bulk extended invisible strip', () => {
  const r = parsePrivateRosterJson(JSON.stringify([{ name: 'Pat\u034Ftern\uFE0F Fake\u061D', mohalla: 'Ba\u034Fni', package: '15\uFE0F Mbps' }]));
  assert.equal(r.entries[0].name, 'Pattern Fake');
  assert.equal(r.entries[0].mohalla, 'Bani');
  assert.equal(r.entries[0].package.packageId, '15mbps-unlimited');
});

test('3 bulk bracket paste unwrap', () => {
  const r = parsePrivateRosterJson(JSON.stringify([{ name: '[Pattern Fake]', mohalla: '(Bani)', phone: '[03001234567]', fee: '[1500]', connectionDate: '[2026-12-01]' }]));
  assert.deepEqual([r.entries[0].name, r.entries[0].mohalla, r.entries[0].phone, r.entries[0].package.fee, r.entries[0].connectionDate],
    ['Pattern Fake', 'Bani', '+923001234567', 1500, '2026-12-01']);
});

test('4 bulk snake_case aliases', () => {
  const r = parsePrivateRosterJson(JSON.stringify([{ customer_name: 'Pattern Fake', mobile_number: '03001234567', monthly_fee: 1500, package_name: '10 Mbps', mohalla_name: 'Bani', urdu_name: 'پیٹرن', is_free_connection: 'no' }]));
  assert.deepEqual([r.entries[0].name, r.entries[0].phone, r.entries[0].mohalla, r.entries[0].nameUrdu, r.entries[0].package.fee],
    ['Pattern Fake', '+923001234567', 'Bani', 'پیٹرن', 1500]);
});

test('5 bulk items wrapper and single object', () => {
  assert.equal(parsePrivateRosterJson(JSON.stringify({ items: [{ name: 'Pattern Fake' }] })).entries.length, 1);
  const r = parsePrivateRosterJson(JSON.stringify({ name: 'Pattern Two', mobile: '03007654321' }));
  assert.equal(r.entries[0].phone, '+923007654321');
});

test('6 bulk csv slash compound headers', () => {
  const r = parsePrivateRosterCsv('Customer / Name,WhatsApp / Mobile,Package / Speed,Fee / Amount,Mohalla / Area\nPattern Fake,03001234567,10 Mbps,1500,Bani');
  assert.deepEqual([r.entries[0].name, r.entries[0].phone, r.entries[0].package.fee, r.entries[0].mohalla],
    ['Pattern Fake', '+923001234567', 1500, 'Bani']);
});

test('7 bulk fee bracket rupees spellings', () => {
  const r = parsePrivateRosterJson(JSON.stringify([
    { name: 'Pattern Fake', package: '10 Mbps', fee: '(1,500) rupees' },
    { name: 'Pattern Two', package: '10 Mbps', fee: 'Rs. 1,500/-' }]));
  assert.equal(r.entries.length, 2);
  assert.ok(r.entries.every((e) => e.package.fee === 1500));
});

test('8 bulk grid bracket id/phone/package, compound placeholder untouched, edits merge', () => {
  let st = addCustomer(createInitialState([]), 'Pattern Fake', REF, { mohalla: 'Bani' });
  st = { ...st, customers: st.customers.map((c) => ({ ...c, id: 'C001' })) };
  const g = applyBulkSetup(st, [
    { customerId: '[C001]', phone: 'unknown / n/a', packageId: '' },
    { customerId: 'c1', phone: '(03001234567)', packageId: '[15mbps-unlimited]' }
  ], { referenceDate: REF });
  assert.equal(g.failed.length, 0);
  assert.equal(g.updated.length, 1);
  assert.equal(g.nextState.customers[0].id, 'C001');
  assert.equal(g.nextState.customers[0].phone, '+923001234567');
  assert.ok(g.nextState.customers[0].packageSpeed);
});

test('9 dashboard compound placeholder blank, area fallback', () => {
  const s = calculateNewCustomers({ customers: [nc({ name: 'unknown / n/a', packageSpeed: 'none - tbd', mohalla: 'n/a / unknown', area: 'Gangall' })] }, REF);
  assert.deepEqual([s.customers[0].name, s.customers[0].package, s.customers[0].mohalla], ['', '', 'Gangall']);
});

test('10 dashboard extended invisible strip', () => {
  const s = calculateNewCustomers({ customers: [nc({ name: 'Pat\u034Ftern\uFE0F New\u061D', packageSpeed: '10\u034F Mbps', mohalla: 'Gang\uFE0Fall' })] }, REF);
  assert.deepEqual([s.customers[0].name, s.customers[0].package, s.customers[0].mohalla],
    ['Pattern New', '10 Mbps', 'Gangall']);
});

test('11 dashboard bracket paste and bracket id dedupe', () => {
  const s = calculateNewCustomers({ customers: [
    nc({ id: '[C001]', name: '[Pattern New]', packageSpeed: '(10 Mbps)', connectionDate: '[2026-12-05]' }),
    nc({ id: 'c1', name: 'Pattern Two' })] }, REF);
  assert.equal(s.customerCount, 1);
  assert.deepEqual([s.customers[0].name, s.customers[0].package, s.customers[0].joinedDate],
    ['Pattern New', '10 Mbps', '2026-12-05']);
});

test('12 dashboard snake_case backup fields', () => {
  const s = calculateNewCustomers({ customers: [{ id: 'n9', customer_name: 'Pattern Snake', mohalla_name: 'Bani', package_speed: '10 Mbps', monthly_selling_amount: 1500, connection_date: '2026-12-06', added_on: '2026-12-06' }] }, REF);
  assert.equal(s.customerCount, 1);
  assert.deepEqual([s.customers[0].name, s.customers[0].duesCents, s.customers[0].joinedDate],
    ['Pattern Snake', 150000, '2026-12-06']);
});

test('13 dashboard amount bracket rupees spellings', () => {
  const s = calculateNewCustomers({ customers: [
    nc({ monthlySellingAmount: '(1,500) rupees' }),
    nc({ id: 'n2', name: 'Pattern Two', monthlySellingAmount: '[1500]' })] }, REF);
  assert.equal(s.customers.length, 2);
  assert.ok(s.customers.every((c) => c.duesCents === 150000));
});

test('14 dashboard section/render bracket numbers and bracket labels', () => {
  const html = newCustomersSectionHtml({ customers: [{ name: '[Pattern New]', package: '(10 Mbps)', mohalla: '[Bani]', duesCents: '(150000)' }] });
  assert.ok(html.includes('Pattern New') && html.includes('Bani · 10 Mbps') && html.includes('1,500'));
  const totalEl = { textContent: '' }; const rowsEl = { innerHTML: '' }; const emptyEl = { hidden: false };
  renderNewCustomers(
    { getElementById: (id) => ({ ncmNewTotal: totalEl, ncmNewRows: rowsEl, ncmNewEmpty: emptyEl }[id]) },
    { customerCount: '[2]', customers: [{ name: 'Pattern New', package: '10 Mbps', mohalla: 'Bani', duesCents: 150000 }] });
  assert.equal(totalEl.textContent, '2');
  assert.equal(emptyEl.hidden, true);
});

test('15 history type synonyms bill/invoice/paid/receipt', () => {
  assert.equal(historyFirstDatesIsCharge({ type: 'bill', amountCents: 100 }), true);
  assert.equal(historyFirstDatesIsCharge({ type: 'invoice', amountCents: 100 }), true);
  assert.equal(historyFirstDatesIsPayment({ type: 'paid', amountCents: 100 }), true);
  assert.equal(historyFirstDatesIsPayment({ type: 'receipt', amountCents: 100 }), true);
});

test('16 history bracket/extended-invisible type, status, date', () => {
  assert.equal(historyFirstDatesIsPayment({ type: '[pay\u034Fment]', amountCents: 100 }), true);
  assert.equal(historyFirstDatesIsPayment({ type: 'payment', amountCents: 100, status: '[voided]' }), false);
  assert.equal(historyFirstDates([{ type: 'charge', amountCents: 100, date: '[2026-12-01]' }]).firstBillDate, '2026-12-01');
});

test('17 history snake_case entry fields', () => {
  const d = historyFirstDates([
    { entry_type: 'charge', amount_cents: 100, transaction_date: '2026-12-01' },
    { kind: 'payment', amount_cents: 100, entry_date: '2026-12-02', is_voided: false }]);
  assert.deepEqual([d.firstBillDate, d.firstPaymentDate], ['2026-12-01', '2026-12-02']);
  // Stored-shape strictness stays: a string amount never counts.
  assert.equal(historyFirstDatesIsPayment({ type: 'payment', amount_cents: '100' }), false);
});

test('18 history items wrapper and single entry', () => {
  assert.equal(historyFirstDates({ items: [{ type: 'charge', amountCents: 100, date: '2026-12-01' }] }).firstBillDate, '2026-12-01');
  assert.equal(historyFirstDates({ type: 'payment', amountCents: 100, date: '2026-12-02' }).firstPaymentDate, '2026-12-02');
  assert.ok(historyFirstDatesHtml({ items: [{ type: 'charge', amountCents: 100, date: '2026-12-01' }] }).includes('2026-12-01'));
});

test('19 history dot and month-name dates', () => {
  const d = historyFirstDates([
    { type: 'charge', amountCents: 100, date: '2026.12.01' },
    { type: 'payment', amountCents: 100, date: '2 Dec 2026' },
    { type: 'charge', amountCents: 100, date: 'Dec 3, 2026' }]);
  assert.deepEqual([d.firstBillDate, d.firstPaymentDate], ['2026-12-01', '2026-12-02']);
});

test('20 history text snake_case keys, slash/bracket dates', () => {
  assert.equal(
    historyFirstDatesText({ has_bill: true, first_bill_date: '2026/12/01', has_payment: true, first_payment_date: '[2026-12-02]' }),
    'First bill: 2026-12-01 · First payment: 2026-12-02');
  // Damaged flags still forge nothing.
  assert.equal(
    historyFirstDatesText({ has_bill: 'false', first_bill_date: '2026-01-01', has_payment: 1, first_payment_date: '2026-01-02' }),
    'First bill: No bill yet · First payment: no payment yet');
});
