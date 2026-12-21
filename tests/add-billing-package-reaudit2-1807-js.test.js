// Add Customer billing/package re-audit 2 pins (2026-12-21, slot4 18:07):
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
  billPackageById, billPackageByLabel, effectiveBillPackage, classifyPackagePrice,
  dataLimitFromPackageLabel, validateBillPackageSnapshot,
} from '../package-catalog.js';

const a1 = { id: 'BA-1', customer: 'Dummy One', billingAddress: 'Shop 4, Main Bazaar', dateEffective: '2026-01-01', note: '' };
const snap = { packageId: '5mbps-200gb', label: '5Mbps / 200GB', nominalPrice: 2000, speedMbps: 5, packageType: 'Limited', dataLimit: '200 GB' };

test('1 compound placeholder refused in address and cycle', () => {
  assert.equal(normalizeBillingAddress({ ...a1, customer: 'unknown / not available' }), null);
  assert.equal(normalizeBillingAddress({ ...a1, billingAddress: 'not known yet' }), null);
  assert.equal(normalizeBillingCycleChoice({ customerId: 'not known yet', dueDay: 15 }), null);
  assert.equal(normalizeBillingAddress({ ...a1, customer: 'Dummy Unknown Shop' }).customer, 'Dummy Unknown Shop');
});
test('2 extended invisible marks are cleaned in all three modules', () => {
  const rec = normalizeBillingAddress({ ...a1, customer: 'Dummy\u034f One\ufe0f', billingAddress: 'Shop\u061d 4' });
  assert.equal(rec.customer, 'Dummy One');
  assert.equal(rec.billingAddress, 'Shop 4');
  assert.equal(normalizeBillingCycleChoice({ customerId: 'C\u034f-12', dueDay: 15 }).customerId, 'C-12');
  assert.equal(billPackageByLabel('5Mbps\u034f / 200GB').id, '5mbps-200gb');
});
test('3 bracket, spaced and datetime dates store canonically', () => {
  assert.equal(normalizeBillingAddress({ ...a1, dateEffective: '[2026-01-05]' }).dateEffective, '2026-01-05');
  assert.equal(normalizeBillingAddress({ ...a1, dateEffective: '2026 - 01 - 05' }).dateEffective, '2026-01-05');
  assert.equal(normalizeBillingCycleChoice({ customerId: 'x1', dueDay: 15, changedAt: '2026-11-02T10:00:00' }).changedAt, '2026-11-02');
  assert.equal(dueDateForBillMonth(null, '[2026-11]'), '2026-11-05');
});
test('4 slash and dot dates and month fold to canonical figures', () => {
  assert.equal(validBillingAddressDate('2026/01/05'), true);
  assert.equal(normalizeBillingAddress({ ...a1, dateEffective: '2026/01/05' }).dateEffective, '2026-01-05');
  assert.equal(isValidBillingCycleDate('2026.11.02'), true);
  assert.equal(dueDateForBillMonth(null, '2026.11'), '2026-11-05');
  assert.equal(validBillingAddressDate('2026-02-30'), false);
});
test('5 canonical id lookup: hash and zero-pad match, stored id unchanged', () => {
  assert.equal(removeBillingAddress([a1], '#BA-001').length, 0);
  assert.equal(findBillingCycleChoice([{ customerId: 'C-12', dueDay: 15 }], '#C-0012').customerId, 'C-12');
  assert.equal(billPackageById('#5mbps-200gb').id, '5mbps-200gb');
});
test('6 zero, negative and placeholder ids are refused, numeric ids still kept', () => {
  assert.equal(normalizeBillingAddress({ ...a1, id: 0 }), null);
  assert.equal(normalizeBillingAddress({ ...a1, id: '-2' }), null);
  assert.equal(normalizeBillingAddress({ ...a1, id: 'unknown' }), null);
  assert.equal(normalizeBillingCycleChoice({ customerId: 0, dueDay: 15 }), null);
  assert.equal(normalizeBillingCycleChoice({ customerId: '-1', dueDay: 15 }), null);
  assert.equal(normalizeBillingCycleChoice({ customerId: 123, dueDay: 15 }).customerId, '123');
});
test('7 gone fields are refused in all three modules', () => {
  assert.equal(normalizeBillingAddress({ ...a1, deleted: true }), null);
  assert.equal(normalizeBillingAddress({ ...a1, status: 'archived' }), null);
  assert.equal(normalizeBillingCycleChoice({ customerId: 'x1', dueDay: 15, status: 'deleted' }), null);
  assert.equal(validateBillPackageSnapshot({ ...snap, deleted: true }), null);
  assert.equal(normalizeBillingAddress({ ...a1, moved: true }).id, 'BA-1');
});
test('8 single-object list shapes still load', () => {
  assert.equal(normalizeBillingAddressList(a1).length, 1);
  assert.equal(normalizeBillingCycleChoices({ customerId: 'x1', dueDay: 15 }).length, 1);
  assert.deepEqual(normalizeBillingAddressList('not a list'), []);
});
test('9 snake_case field aliases load in all three modules', () => {
  const rec = normalizeBillingAddress({ id: 'BA-9', customer_name: 'Dummy Nine', billing_address: 'Shop 9', date_effective: '2026-01-01' });
  assert.equal(rec.customer, 'Dummy Nine');
  assert.equal(rec.billingAddress, 'Shop 9');
  assert.equal(normalizeBillingCycleChoice({ customer_id: 'x9', due_day: 15, changed_at: '2026-11-02' }).dueDay, 15);
  assert.equal(dueDateForBill({ cycle_choice: { customerId: 'x9', dueDay: 15 }, bill_month: '2026-11' }), '2026-11-15');
  assert.equal(validateBillPackageSnapshot({ package_id: '5mbps-200gb', label: '5Mbps / 200GB', nominal_price: 2000, speed_mbps: 5, package_type: 'Limited', data_limit: '200 GB' }).packageId, '5mbps-200gb');
  assert.equal(effectiveBillPackage({ monthly_selling_amount: 2000, package_speed: '' }).id, '5mbps-200gb');
});
test('10 accent-fold same customer is one record, not two', () => {
  assert.equal(recordBillingAddress([{ ...a1, customer: 'José Dummy' }], { ...a1, id: 'BA-2', customer: 'Jose Dummy' }), null);
  assert.equal(findBillingAddress([{ ...a1, customer: 'José Dummy' }], 'Jose Dummy').id, 'BA-1');
});
test('11 bracketed paste shapes store unwrapped in all three modules', () => {
  const rec = normalizeBillingAddress({ ...a1, customer: '[Dummy One]', billingAddress: '(Shop 4, Main Bazaar)', note: '[Pays from shop]' });
  assert.equal(rec.customer, 'Dummy One');
  assert.equal(rec.billingAddress, 'Shop 4, Main Bazaar');
  assert.equal(rec.note, 'Pays from shop');
  const choice = normalizeBillingCycleChoice({ customerId: '[C-12]', dueDay: '(15)', note: '(payday)' });
  assert.equal(choice.customerId, 'C-12');
  assert.equal(choice.dueDay, 15);
  assert.equal(choice.note, 'payday');
  assert.equal(billPackageByLabel('(5Mbps / 200GB)').id, '5mbps-200gb');
});
test('12 trailing punctuation id and label still match', () => {
  assert.equal(removeBillingAddress([a1], 'BA-1.').length, 0);
  assert.equal(findBillingCycleChoice([{ customerId: 'C-12', dueDay: 15 }], 'C-12.').dueDay, 15);
  assert.equal(billPackageByLabel('5Mbps / 200GB.').id, '5mbps-200gb');
});
test('13 due-day spellings: plus, ordinal dot, day prefix, hash', () => {
  assert.equal(normalizeBillingDueDay('+15'), 15);
  assert.equal(normalizeBillingDueDay('15th.'), 15);
  assert.equal(normalizeBillingDueDay('day 15'), 15);
  assert.equal(normalizeBillingDueDay('#15'), 15);
  assert.equal(normalizeBillingDueDay('15.0'), null);
  assert.equal(normalizeBillingDueDay('15.5'), null);
});
test('14 amount paste shapes identify the effective package', () => {
  assert.equal(effectiveBillPackage({ monthlySellingAmount: 'PKR 2,000', packageSpeed: '' }).id, '5mbps-200gb');
  assert.equal(effectiveBillPackage({ monthlySellingAmount: '2000/-', packageSpeed: '' }).id, '5mbps-200gb');
  assert.equal(effectiveBillPackage({ monthlySellingAmount: 'Rs. 2,500', packageSpeed: '' }).id, '5mbps-500gb');
  assert.equal(classifyPackagePrice('(2,999)'), 'Limited');
});
test('15 data-limit spellings, unicode-minus negative refused', () => {
  assert.equal(dataLimitFromPackageLabel('Custom 200 gigabytes'), '200 GB');
  assert.equal(dataLimitFromPackageLabel('Custom 1.5 terabytes'), '1.5 TB');
  assert.equal(dataLimitFromPackageLabel('Custom \u22125 GB'), '');
  assert.equal(dataLimitFromPackageLabel('Custom 200 G.B.'), '200 GB');
});
test('16 snapshot spellings validate to the canonical snapshot', () => {
  const out = validateBillPackageSnapshot({ packageId: '5mbps-200gb', label: '(5Mbps / 200GB)', nominalPrice: 'PKR 2,000', speedMbps: '5 Mbps', packageType: 'limited', dataLimit: '200 gigabytes' });
  assert.equal(out.packageId, '5mbps-200gb');
  assert.equal(out.nominalPrice, 2000);
  assert.equal(validateBillPackageSnapshot({ packageId: '15mbps-unlimited', label: '15Mbps Unlimited', nominalPrice: 3000, speedMbps: 15, packageType: 'Unlimited', dataLimit: 'unlimited' }).dataLimit, '');
});
test('17 spaced label placeholders fill, placeholder label falls back', () => {
  const text = billingCycleChoiceSummaryText(
    { customerId: 'x1', dueDay: 15, changedAt: '2026-11-02' },
    { dueOn: 'Due { day }{ changed }', day: '{ day }{ suffix }', changedOn: ', changed { date }' });
  assert.ok(text.includes('Due 15th, changed 2026-11-02'), text);
  assert.ok(billingCycleChoiceSummaryText({ customerId: 'x1', dueDay: 15 }, { dueOn: 'unknown' }).includes('Due on the 15th'));
});
test('18 compound placeholder optional text reads as empty', () => {
  assert.equal(normalizeBillingAddress({ ...a1, note: 'unknown / not available' }).note, '');
  assert.equal(normalizeBillingCycleChoice({ customerId: 'x1', dueDay: 15, note: 'not known yet' }).note, '');
  assert.equal(deliveryAddressFor([], 'Dummy One', 'unknown / not available'), '');
});
test('19 canonical duplicate record stays one in both lists', () => {
  assert.equal(normalizeBillingAddressList([a1, { ...a1, id: '#BA-001', customer: 'Dummy Two' }]).length, 1);
  const choices = normalizeBillingCycleChoices([{ customerId: 'C-12', dueDay: 15 }, { customerId: '#C-0012', dueDay: 20 }]);
  assert.equal(choices.length, 1);
  assert.equal(choices[0].dueDay, 20);
});
test('20 bracket, accent and punctuation spelling lookup', () => {
  assert.equal(findBillingAddress([a1], '[dummy one].').id, 'BA-1');
  assert.equal(findBillingCycleChoice([{ customerId: 'C-12', dueDay: 15 }], '[c-12]').dueDay, 15);
  assert.equal(billPackageByLabel('5 Mbps, 200 GB').id, '5mbps-200gb');
  assert.equal(billPackageById('[5mbps-200gb]').id, '5mbps-200gb');
});
