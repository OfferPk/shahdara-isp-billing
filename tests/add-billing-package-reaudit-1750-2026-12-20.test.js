// Add Customer billing/package re-audit pins (2026-12-20, slot4 17:50):
// billing-address + billing-cycle-choice + package-catalog. Dummy data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validBillingAddressDate, normalizeBillingAddress, normalizeBillingAddressList,
  recordBillingAddress, removeBillingAddress, findBillingAddress, deliveryAddressFor,
} from '../billing-address.js';
import {
  normalizeBillingDueDay, isValidBillingCycleDate, normalizeBillingCycleChoice,
  normalizeBillingCycleChoices, findBillingCycleChoice, dueDateForBillMonth,
  dueDateForBill, billingCycleChoiceSummaryText,
} from '../billing-cycle-choice.js';
import {
  billPackageById, billPackageByLabel, effectiveBillPackage,
  dataLimitFromPackageLabel, validateBillPackageSnapshot,
} from '../package-catalog.js';

const a1 = { id: 'BA-1', customer: 'Dummy One', billingAddress: 'Shop 4, Main Bazaar', dateEffective: '2026-01-01', note: '' };

test('1 placeholder customer refused, even disguised', () => {
  assert.equal(normalizeBillingAddress({ ...a1, customer: 'unknown' }), null);
  assert.equal(normalizeBillingAddress({ ...a1, customer: 'unk\u00adnown' }), null);
});
test('2 placeholder billing address refused; placeholder service address delivers nowhere', () => {
  assert.equal(normalizeBillingAddress({ ...a1, billingAddress: 'نامعلوم' }), null);
  assert.equal(deliveryAddressFor([], 'Dummy One', 'unknown'), '');
});
test('3 placeholder note blanked, real note kept', () => {
  assert.equal(normalizeBillingAddress({ ...a1, note: 'N/A' }).note, '');
  assert.equal(normalizeBillingAddress({ ...a1, note: 'Pays from the shop' }).note, 'Pays from the shop');
});
test('4 fullwidth-digit effective date accepted and normalised', () => {
  assert.equal(validBillingAddressDate('２０２６-０１-０５'), true);
  assert.equal(normalizeBillingAddress({ ...a1, dateEffective: '２０２６-０１-０５' }).dateEffective, '2026-01-05');
});
test('5 absurd effective year refused', () => {
  assert.equal(validBillingAddressDate('9999-01-01'), false);
  assert.equal(validBillingAddressDate('0001-01-01'), false);
  assert.equal(validBillingAddressDate('2026-01-05'), true);
});
test('6 throwing-getter record skipped, list survives', () => {
  assert.equal(normalizeBillingAddress({ get id() { throw new Error('boom'); }, customer: 'x', billingAddress: 'y', dateEffective: '2026-01-01' }), null);
  assert.equal(normalizeBillingAddressList([a1, { get id() { throw new Error('boom'); } }]).length, 1);
});
test('7 canonical id duplicate/remove and numeric customer lookup, stored id unchanged', () => {
  assert.equal(recordBillingAddress([a1], { ...a1, customer: 'Dummy Two', id: 'BA\u0640-1' }), null);
  assert.equal(removeBillingAddress([a1], 'ＢＡ-１').length, 0);
  assert.equal(findBillingAddress([{ ...a1, customer: '00123' }], '123').id, 'BA-1');
});
test('8 placeholder cycle customerId refused', () => {
  assert.equal(normalizeBillingCycleChoice({ customerId: 'unknown', dueDay: 15 }), null);
  assert.equal(normalizeBillingCycleChoice({ customerId: 'C-12', dueDay: 15 }).customerId, 'C-12');
});
test('9 fullwidth due day accepted', () => {
  assert.equal(normalizeBillingDueDay('１５'), 15);
  assert.equal(normalizeBillingDueDay('۱۵'), 15);
});
test('10 fullwidth cycle date and month accepted', () => {
  assert.equal(isValidBillingCycleDate('２０２６-１１-０２'), true);
  assert.equal(dueDateForBillMonth(null, '２０２６-１１'), '2026-11-05');
});
test('11 absurd cycle year refused', () => {
  assert.equal(isValidBillingCycleDate('9999-11-02'), false);
  assert.equal(dueDateForBillMonth(null, '9999-11'), null);
});
test('12 throwing getters safe in choice and due-date input', () => {
  assert.equal(normalizeBillingCycleChoice({ get customerId() { throw new Error('boom'); }, dueDay: 15 }), null);
  assert.equal(dueDateForBill({ get choice() { throw new Error('boom'); }, month: '2026-11' }), '2026-11-05');
});
test('13 placeholder cycle note blanked in summary', () => {
  assert.equal(billingCycleChoiceSummaryText({ customerId: 'x1', dueDay: 15, note: 'unknown' }).includes('Note:'), false);
  assert.equal(billingCycleChoiceSummaryText({ customerId: 'x1', dueDay: 15, note: 'payday' }).includes('Note: payday'), true);
});
test('14 canonical cycle customer lookup, stored id unchanged', () => {
  assert.equal(findBillingCycleChoice([{ customerId: '00123', dueDay: 15 }], '123').customerId, '00123');
  assert.equal(findBillingCycleChoice([{ customerId: 'C-12', dueDay: 15 }], 'Ｃ-１２').dueDay, 15);
  assert.equal(normalizeBillingCycleChoices([{ customerId: 'C-12', dueDay: 15 }, { customerId: 'C\u0640-12', dueDay: 20 }]).length, 1);
});
test('15 canonical package id lookup', () => {
  assert.equal(billPackageById('５mbps-200gb').id, '5mbps-200gb');
  assert.equal(billPackageById(' 5mbps - 200gb ').id, '5mbps-200gb');
  assert.equal(billPackageById('unknown'), null);
});
test('16 disguised package label lookup', () => {
  assert.equal(billPackageByLabel('5Mbps\u0640 / 200GB').id, '5mbps-200gb');
  assert.equal(billPackageByLabel('\u20665Mbps / 200GB\u2069').id, '5mbps-200gb');
});
test('17 effective package throwing getter falls back to label', () => {
  assert.equal(effectiveBillPackage({ get monthlySellingAmount() { throw new Error('boom'); }, packageSpeed: '5Mbps / 200GB' }).id, '5mbps-200gb');
  assert.equal(effectiveBillPackage({ monthlySellingAmount: 2500, packageSpeed: '5Mbps / 200GB' }).id, '5mbps-500gb');
});
test('18 data limit negative, zero and absurd refused; sane kept', () => {
  assert.equal(dataLimitFromPackageLabel('Custom -5 GB'), '');
  assert.equal(dataLimitFromPackageLabel('Custom 0 GB'), '');
  assert.equal(dataLimitFromPackageLabel('Custom 999999 GB'), '');
  assert.equal(dataLimitFromPackageLabel('Custom 1.5 TB'), '1.5 TB');
});
test('19 snapshot fullwidth id and label validate to the canonical snapshot', () => {
  const snap = validateBillPackageSnapshot({ packageId: '５mbps-200gb', label: '５Mbps / ２００GB', nominalPrice: 2000, speedMbps: 5, packageType: 'Limited', dataLimit: '200GB' });
  assert.equal(snap.packageId, '5mbps-200gb');
  assert.equal(snap.label, '5Mbps / 200GB');
});
test('20 snapshot throwing getter safe; legacy snapshot still valid', () => {
  assert.equal(validateBillPackageSnapshot({ get packageId() { throw new Error('boom'); } }), null);
  assert.equal(validateBillPackageSnapshot({ packageId: '3mbps-100gb', label: '3Mbps / 100GB', nominalPrice: 100, speedMbps: 3, packageType: 'Limited', dataLimit: '100 GB' }).nominalPrice, 100);
});
