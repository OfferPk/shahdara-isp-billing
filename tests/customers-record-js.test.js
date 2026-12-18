/**
 * customers-record-js.test.js — Customers record-quality JS batch.
 * 20 verified fixes over customer-completeness.js,
 * customer-delete-clean-check.js and customer-emergency-contact.js:
 * placeholder/invisible record fields, duplicate customer/bill/
 * payment rows, Urdu-digit ids, malformed scored/refusal shapes and
 * emergency-contact phone/load guards. Pattern-fake data only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  customerCompletenessFieldLabel,
  customerCompletenessFieldPresent,
  scoreCustomerCompleteness,
  scoreCustomerCompletenessList,
  customerCompletenessIncomplete,
  customerCompletenessSummary,
  customerCompletenessScoreText,
  customerCompletenessScoreHtml,
  customerCompletenessAllHtml,
  customerCompletenessCsv,
} from '../customer-completeness.js';
import {
  customerDeleteCleanCheck,
  customerDeleteRefusalText,
  customerDeleteFigureCents,
  formatCustomerDeleteAmount,
} from '../customer-delete-clean-check.js';
import {
  normalizeCustomerEmergencyContact,
  normalizeCustomerEmergencyContactList,
  loadCustomerEmergencyContactList,
  recordCustomerEmergencyContact,
  removeCustomerEmergencyContact,
  customerEmergencyContactForCustomer,
  customerEmergencyContactSectionHtml,
} from '../customer-emergency-contact.js';

const rec = (overrides = {}) => ({
  id: 'CUST-1', name: 'Fake One', phone: '03012345678',
  mohalla: 'Fake Mohalla', address: 'Fake House', package: '10 Mbps',
  ...overrides,
});
const contact = (overrides = {}) => ({
  id: 'EMC-1', customerId: 'CUST-1', name: 'Contact One',
  relationship: 'Brother', phone: '03012345678', ...overrides,
});
const cleanCustomer = (overrides = {}) => ({ id: 'CUST-1', bills: [], manualBaqaya: [], ...overrides });
const zeroFigures = { duesCents: 0, baqayaOutstandingCents: 0 };

test('fix1: invisible-only and placeholder-variant fields count as missing', () => {
  for (const value of ['​‮', 'N/A.', '​unknown', '--', '...', 'not-set', 'N / A', 'unknown.', 'nil.']) {
    assert.equal(customerCompletenessFieldPresent(value), false, JSON.stringify(value));
  }
  assert.equal(customerCompletenessFieldPresent('Fake Mohalla'), true);
  assert.equal(scoreCustomerCompleteness(rec({ name: '​', phone: 'N/A.' })).score, 60);
});

test('fix2: a boolean, zero or negative number is not a recorded field', () => {
  assert.equal(customerCompletenessFieldPresent(true), false);
  assert.equal(customerCompletenessFieldPresent(0), false);
  assert.equal(customerCompletenessFieldPresent(-5), false);
  assert.equal(customerCompletenessFieldPresent(1500), true);
  assert.equal(scoreCustomerCompleteness(rec({ package: true })).complete, false);
});

test('fix3: Urdu-digit/invisible id canonicalises and the scored name stays one line', () => {
  const scored = scoreCustomerCompleteness(rec({ id: ' ۱۰۲​', name: 'Fake\nForged ‮Name' }));
  assert.equal(scored.id, '102');
  assert.equal(scored.name, 'Fake Forged Name');
  assert.equal(scoreCustomerCompleteness(rec({ id: true })), null);
  assert.equal(scoreCustomerCompleteness(rec({ id: '​‮' })), null);
});

test('fix4: duplicate customer rows count once, most complete wins, numeric id order', () => {
  const list = scoreCustomerCompletenessList([
    rec({ phone: '' }),
    rec({ id: ' cust-1 ' }),
    rec({ id: 102, name: 'Same', phone: '' }),
    rec({ id: '۱۰۲', name: 'Same', phone: '' }),
    rec({ id: '10', name: 'Same', phone: '' }),
    rec({ id: '2', name: 'Same', phone: '' }),
  ]);
  assert.deepEqual(list.map((row) => row.id), ['2', '10', '102', 'cust-1']);
  assert.equal(list.find((row) => row.id === 'cust-1').score, 100);
  assert.equal(customerCompletenessSummary(list).totalRecords, 4);
});

test('fix5: field labels are case/padding tolerant and prototype keys never leak', () => {
  assert.equal(customerCompletenessFieldLabel(' Phone '), 'Phone');
  assert.equal(customerCompletenessFieldLabel('MOHALLA'), 'Mohalla');
  assert.equal(customerCompletenessFieldLabel('__proto__'), '__proto__');
  assert.equal(customerCompletenessFieldLabel('constructor'), 'constructor');
  assert.equal(typeof customerCompletenessFieldLabel({}), 'string');
});

test('fix6: summary and incomplete filter clamp malformed scored rows', () => {
  const summary = customerCompletenessSummary([
    { present: 99, expected: 5, complete: 'yes', missingFields: ['phone'] },
    { present: -3, expected: 5, complete: true, missingFields: [] },
  ]);
  // Present reconciles with the named missing field: 99 clamps to
  // the 4 fields that can be present while Phone is missing.
  assert.equal(summary.totalPresent, 4);
  assert.equal(summary.totalExpected, 10);
  assert.equal(summary.averageScore, 40);
  assert.equal(summary.completeRecords, 0);
  assert.equal(summary.incompleteRecords, 2);
  assert.deepEqual(
    customerCompletenessIncomplete([
      { complete: 'yes', missingFields: ['phone'] }, 'x', null,
      { complete: false, present: 4, expected: 5, missingFields: ['phone'] },
      { complete: true, present: 5, expected: 5, missingFields: [] },
    ]).length,
    2,
  );
});

test('fix7: score text, HTML and CSV survive malformed scored rows without forge lines', () => {
  assert.equal(customerCompletenessScoreText('x'), 'No completeness score.');
  assert.equal(customerCompletenessScoreHtml('x'), '');
  const text = customerCompletenessScoreText({
    id: {}, name: 'Fake\nForged‮', score: Number.NaN, present: Infinity,
    expected: 5, complete: false, missingFields: ['phone', '__proto__', 'phone'],
  });
  assert.ok(!/undefined|NaN|Infinity|object Object|\n|‮/.test(text), text);
  assert.match(text, /missing Phone\./);
  const csv = customerCompletenessCsv([{
    id: '1', name: 'Fake\rForged', present: Number.NaN, expected: Infinity,
    score: Number.NaN, complete: 'yes', missingFields: ['phone'],
  }]);
  assert.equal(csv.split('\n').length, 2);
  assert.ok(!/NaN|Infinity|\r/.test(csv), csv);
  assert.ok(csv.includes(',no,Phone'));
  assert.ok(!customerCompletenessAllHtml(['x', null]).includes('undefined'));
});

test('fix8: numeric and Urdu-digit customer ids are checkable; invisible id is not', () => {
  assert.equal(customerDeleteCleanCheck(cleanCustomer({ id: 102 }), zeroFigures).clean, true);
  assert.equal(customerDeleteCleanCheck(cleanCustomer({ id: '۱۰۲' }), zeroFigures).clean, true);
  assert.equal(customerDeleteCleanCheck(cleanCustomer({ id: '​' }), zeroFigures).clean, false);
  assert.equal(customerDeleteCleanCheck(cleanCustomer({ id: true }), zeroFigures).clean, false);
});

test('fix9: duplicate bill, payment and baqaya rows count once in the refusal', () => {
  const check = customerDeleteCleanCheck(cleanCustomer({
    bills: [
      { id: 'b1', payments: [{ id: 'p1' }, { id: ' P1 ' }] },
      { id: ' B1 ', payments: [{ id: 'p1' }] },
    ],
    manualBaqaya: [{ id: 'm1' }, { id: 'M1' }],
  }), zeroFigures);
  assert.equal(check.billCount, 1);
  assert.equal(check.paymentCount, 1);
  assert.equal(check.baqayaEntryCount, 1);
  const noIds = customerDeleteCleanCheck(cleanCustomer({
    bills: [{ payments: [{}] }, { payments: [{}] }],
  }), zeroFigures);
  assert.equal(noIds.billCount, 2);
  assert.equal(noIds.paymentCount, 2);
});

test('fix10: nested array rows are unreadable, never counted as records', () => {
  for (const customer of [
    cleanCustomer({ bills: [[]] }),
    cleanCustomer({ bills: [{ id: 'b1', payments: [[]] }] }),
    cleanCustomer({ manualBaqaya: [[]] }),
  ]) {
    const check = customerDeleteCleanCheck(customer, zeroFigures);
    assert.equal(check.clean, false);
    assert.ok(check.reasons.includes('record-unreadable'));
  }
});

test('fix11: a nonzero figure rounding to zero still blocks; unsafe figures are unknown', () => {
  const check = customerDeleteCleanCheck(cleanCustomer(), { duesCents: 0.4, baqayaOutstandingCents: -0.4 });
  assert.equal(check.clean, false);
  assert.ok(check.reasons.includes('has-dues'));
  assert.ok(check.reasons.includes('has-baqaya'));
  assert.equal(customerDeleteFigureCents(1500.4), 1500);
  assert.equal(customerDeleteFigureCents(1e21), null);
  assert.equal(customerDeleteCleanCheck(cleanCustomer(), { duesCents: 1e21, baqayaOutstandingCents: 0 }).clean, false);
});

test('fix12: amount formatting never shows NaN, infinity or a boolean as money', () => {
  assert.equal(formatCustomerDeleteAmount(3000), 'PKR 3,000');
  for (const value of [Number.NaN, Infinity, true, '3000', null, {}]) {
    assert.equal(formatCustomerDeleteAmount(value), 'PKR —', String(value));
  }
});

test('fix13: refusal text clamps malformed counts and never refuses without a reason', () => {
  const text = customerDeleteRefusalText({
    reasons: 'has-bills', billCount: '2', paymentCount: 1.5,
    baqayaEntryCount: -1, duesCents: Number.NaN, baqayaOutstandingCents: Infinity,
  });
  assert.ok(!/1\.5|NaN|Infinity/.test(text), text);
  assert.match(text, /1 payment recorded/);
  const nameless = customerDeleteRefusalText({
    reasons: ['has-bills'], billCount: 0, paymentCount: 0,
    baqayaEntryCount: 0, duesCents: 0, baqayaOutstandingCents: 0,
  });
  assert.match(nameless, /could not be checked|could not be read|could not be worked out/);
});

test('fix14: refusal names both unknown figures and baqaya advance beside an entry', () => {
  const both = customerDeleteRefusalText(customerDeleteCleanCheck(
    cleanCustomer({ bills: [{ id: 'b1', payments: [] }] }),
    { duesCents: null, baqayaOutstandingCents: null },
  ));
  assert.match(both, /amount still due could not be worked out/);
  assert.match(both, /manual baqaya amount could not be worked out/);
  const advance = customerDeleteRefusalText(customerDeleteCleanCheck(
    cleanCustomer({ manualBaqaya: [{ id: 'm1' }] }),
    { duesCents: 0, baqayaOutstandingCents: -50000 },
  ));
  assert.match(advance, /PKR 500 manual baqaya is still on the account/);
});

test('fix15: numeric and fullwidth emergency phones dial; separator-led phones refuse', () => {
  assert.equal(normalizeCustomerEmergencyContact(contact({ phone: 3012345678 })).phone, '3012345678');
  assert.equal(normalizeCustomerEmergencyContact(contact({ phone: '０３０１２３４５６７８' })).phone, '03012345678');
  assert.equal(normalizeCustomerEmergencyContact(contact({ phone: '-------1234567' })), null);
  assert.equal(normalizeCustomerEmergencyContact(contact({ phone: '+ 92 3012345678' })), null);
  assert.equal(normalizeCustomerEmergencyContact(contact({ phone: '+92 (301) 234-5678' })).phone, '+92 (301) 234-5678');
});

test('fix16: a placeholder contact name refuses and a placeholder relationship blanks', () => {
  assert.equal(normalizeCustomerEmergencyContact(contact({ name: 'Unknown' })), null);
  assert.equal(normalizeCustomerEmergencyContact(contact({ name: '-' })), null);
  assert.equal(normalizeCustomerEmergencyContact(contact({ relationship: 'N/A.' })).relationship, '');
});

test('fix17: Urdu-digit contact and customer ids match their ASCII spelling everywhere', () => {
  const stored = normalizeCustomerEmergencyContact(contact({ id: '۷', customerId: '۱۰۲' }));
  assert.deepEqual([stored.id, stored.customerId], ['7', '102']);
  assert.equal(customerEmergencyContactForCustomer([stored], 102).name, 'Contact One');
  assert.equal(normalizeCustomerEmergencyContactList([
    contact({ customerId: '102' }),
    contact({ id: 'EMC-2', customerId: '۱۰۲', name: 'Contact Two' }),
  ]).length, 1);
  assert.deepEqual(removeCustomerEmergencyContact([stored], '۱۰۲'), []);
  assert.equal(recordCustomerEmergencyContact([stored], contact({ id: 'EMC-9', customerId: '۱۰۲', name: 'Contact Two' })).length, 1);
});

test('fix18: stored emergency contacts survive BOM wrap and legacy shapes', () => {
  const bom = { getItem: () => '﻿' + JSON.stringify([contact()]) + '​' };
  assert.equal(loadCustomerEmergencyContactList(bom).length, 1);
  assert.equal(loadCustomerEmergencyContactList({ getItem: () => JSON.stringify({ contacts: [contact()] }) }).length, 1);
  assert.equal(loadCustomerEmergencyContactList({ getItem: () => JSON.stringify(contact()) }).length, 1);
  assert.deepEqual(loadCustomerEmergencyContactList({ getItem: () => 'not json' }), []);
});

test('fix19: control and Arabic-mark characters strip and the name cap never splits a pair', () => {
  assert.equal(
    normalizeCustomerEmergencyContact(contact({ name: 'Fake؜⁠ One' })).name,
    'Fake One',
  );
  const capped = normalizeCustomerEmergencyContact(contact({ name: 'x'.repeat(59) + '\u{1F600}yyyy' })).name;
  assert.equal([...capped].length, 60);
  assert.ok(capped.endsWith('\u{1F600}'));
});

test('fix20: the section renders nothing for a customer with no usable id', () => {
  assert.equal(customerEmergencyContactSectionHtml({}, [], {}), '');
  assert.equal(customerEmergencyContactSectionHtml({ id: '​' }, [], {}), '');
  assert.equal(customerEmergencyContactSectionHtml([], [], {}), '');
  const html = customerEmergencyContactSectionHtml({ id: '۱۰۲' }, [contact({ customerId: '102' })], {});
  assert.match(html, /Contact One/);
});
