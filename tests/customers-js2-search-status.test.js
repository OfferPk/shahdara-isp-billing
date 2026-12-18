import test from 'node:test';
import assert from 'node:assert/strict';
import {
  customerMatchesSearchField,
  filterCustomersBySearchField,
  normalizePhoneDigits,
  buildMohallaUserCounts,
  buildMohallaCardStats,
} from '../customer-search-filter.js';
import {
  normalizeCustomerStatusFilter,
  customerStatusDuesCents,
  customerIsSuspended,
  customerIsNew,
  filterCustomersByStatus,
} from '../customer-status-filter.js';
import {
  customerIdLookupMatches,
  customerIdLookupIsIdQuery,
  customerIdLookupUnknownText,
} from '../customer-id-lookup.js';
import {
  scoreCustomerCompleteness,
  customerCompletenessFieldPresent,
  customerCompletenessSummary,
  customerCompletenessCsv,
} from '../customer-completeness.js';

// Pattern-fake only. Urdu digits below: ۰۱۲۳۴۵۶۷۸۹ = 0123456789.
const fake = {
  id: 'seed-102', customerNumber: 102,
  name: 'Muhammad Aslam', nameUrdu: 'محمد اسلم',
  landlordOrGuarantorName: 'Haji Ramzan Ali',
  phone: '0341-5277081', mohalla: 'BANI', area: 'BANI',
  bills: [{ month: '2026-12' }], addedOn: '2026-12-05',
};
const alloc = (map) => ({ forMonth: (id, month) => map[month] ?? null });

test('1 mobile search accepts Urdu and Arabic-Indic digits, typed or stored', () => {
  assert.equal(normalizePhoneDigits('۰۳۴۱-۵۲۷'), '0341527');
  assert.equal(normalizePhoneDigits('٠٣٤١٥٢٧'), '0341527');
  assert.equal(customerMatchesSearchField(fake, 'mobile', '۰۳۴۱۵۲۷'), true);
  assert.equal(customerMatchesSearchField({ ...fake, phone: '۰۳۴۱-۵۲۷۷۰۸۱' }, 'mobile', '0341527'), true);
});

test('2 mobile search treats +92 / 0092 / 92 and local 03 forms as the same number', () => {
  assert.equal(customerMatchesSearchField(fake, 'mobile', '+92 341 5277081'), true);
  assert.equal(customerMatchesSearchField(fake, 'mobile', '00923415277081'), true);
  assert.equal(customerMatchesSearchField({ ...fake, phone: '+92 341 5277081' }, 'mobile', '03415277081'), true);
  assert.equal(customerMatchesSearchField(fake, 'mobile', '+92 300 9999999'), false);
  assert.equal(customerMatchesSearchField(fake, 'mobile', '5277'), true);
});

test('3 user ID search accepts Urdu digits and a doubled hash', () => {
  assert.equal(customerMatchesSearchField(fake, 'userid', '#۱۰۲'), true);
  assert.equal(customerMatchesSearchField({ ...fake, customerNumber: '۱۰۲' }, 'userid', '102'), true);
  assert.equal(customerMatchesSearchField(fake, 'userid', '##102'), true);
  assert.equal(customerMatchesSearchField(fake, 'userid', '#۱۰۳'), false);
});

test('4 Urdu name search is multiword order and spacing tolerant', () => {
  assert.equal(customerMatchesSearchField(fake, 'name', 'اسلم محمد'), true);
  assert.equal(customerMatchesSearchField(fake, 'name', 'محمد  اسلم'), true);
  assert.equal(customerMatchesSearchField(fake, 'name', 'اسلم احمد'), false);
});

test('5 landlord name search is multiword order and spacing tolerant', () => {
  assert.equal(customerMatchesSearchField(fake, 'name', 'Ali Ramzan'), true);
  assert.equal(customerMatchesSearchField(fake, 'name', 'Haji  Ramzan'), true);
  assert.equal(customerMatchesSearchField(fake, 'name', 'Ramzan Khan'), false);
});

test('6 mohalla counts treat archived string false/0 as active, true/1 as archived', () => {
  assert.equal(buildMohallaUserCounts([{ ...fake, archived: 'false' }])[0]?.count, 1);
  assert.equal(buildMohallaUserCounts([{ ...fake, archived: '0' }])[0]?.count, 1);
  assert.deepEqual(buildMohallaUserCounts([{ ...fake, archived: 'true' }]), []);
  assert.deepEqual(buildMohallaUserCounts([{ ...fake, archived: 1 }]), []);
});

test('7 mohalla card stats count a duplicated bill month once', () => {
  const rows = buildMohallaCardStats(
    [{ ...fake, bills: [{ month: '2026-12' }, { month: '2026-12' }] }],
    alloc({ '2026-12': { balanceDueCents: 50000, billAmountCents: 100000 } }),
    '2026-12',
  );
  assert.equal(rows[0].billedCount, 1);
  assert.equal(rows[0].unpaidPKR, 500);
});

test('8 mohalla card stats ignore non-finite balances', () => {
  const rows = buildMohallaCardStats([fake],
    alloc({ '2026-12': { balanceDueCents: Infinity, billAmountCents: 100000 } }), '2026-12');
  assert.equal(rows[0].unpaidPKR, 0);
  assert.equal(rows[0].paidCount, 0);
});

test('9 new-customer check rejects impossible days and accepts Urdu-digit dates', () => {
  assert.equal(customerIsNew({ addedOn: '2026-12-99' }, '2026-12'), false);
  assert.equal(customerIsNew({ addedOn: '2026-02-30' }, '2026-02'), false);
  assert.equal(customerIsNew({ addedOn: '۲۰۲۶-۱۲-۰۵' }, '2026-12'), true);
  assert.equal(customerIsNew({ addedOn: '2026-12-05' }, '2026-12'), true);
});

test('10 suspended check is id type-insensitive', () => {
  assert.equal(customerIsSuspended({ id: 102 }, ['102']), true);
  assert.equal(customerIsSuspended({ id: '102' }, new Set([102])), true);
  assert.equal(customerIsSuspended({ id: '103' }, ['102']), false);
});

test('11 status aliases normalize instead of silently widening to all', () => {
  assert.equal(normalizeCustomerStatusFilter('paid up'), 'paid-up');
  assert.equal(normalizeCustomerStatusFilter('paidup'), 'paid-up');
  assert.equal(normalizeCustomerStatusFilter('over-due'), 'overdue');
  assert.equal(normalizeCustomerStatusFilter('over due'), 'overdue');
  assert.equal(normalizeCustomerStatusFilter('bogus'), 'all');
});

test('12 status dues count a duplicated bill month once and ignore non-finite', () => {
  const dup = { ...fake, bills: [{ month: '2026-12' }, { month: '2026-12' }] };
  assert.equal(customerStatusDuesCents(dup, alloc({ '2026-12': { balanceDueCents: 1000 } })), 1000);
  assert.equal(customerStatusDuesCents(fake, alloc({ '2026-12': { balanceDueCents: Infinity } })), 0);
});

test('13 ID lookup accepts Urdu digits; an Urdu phone number is not an ID query', () => {
  assert.equal(customerIdLookupMatches(fake, '۱۰۲'), true);
  assert.equal(customerIdLookupMatches({ ...fake, customerNumber: '۱۰۲' }, '102'), true);
  assert.equal(customerIdLookupIsIdQuery('۱۰۲'), true);
  assert.equal(customerIdLookupUnknownText('۱۰۲'), 'No customer with ID #102 found. Check the ID and try again.');
  assert.equal(customerIdLookupIsIdQuery('۰۳۴۱۵۲۷۷۰۸۱'), false);
});

test('14 ID lookup accepts a doubled hash and underscore record ids', () => {
  assert.equal(customerIdLookupMatches(fake, '##102'), true);
  assert.equal(customerIdLookupIsIdQuery('seed_102'), true);
  assert.equal(customerIdLookupMatches({ ...fake, id: 'seed_102' }, 'SEED_102'), true);
});

test('15 completeness scores a numeric id instead of dropping the record', () => {
  const scored = scoreCustomerCompleteness({
    id: 102, name: 'Fake', phone: '03000000000', mohalla: 'BANI', address: 'Fake', package: '10Mbps',
  });
  assert.equal(scored.id, '102');
  assert.equal(scored.score, 100);
});

test('16 completeness counts area and customerPhone fallbacks as present', () => {
  const scored = scoreCustomerCompleteness({
    id: 'a', name: 'Fake', customerPhone: '03000000000', area: 'BANI', address: 'Fake', package: '10Mbps',
  });
  assert.equal(scored.score, 100);
});

test('17 completeness treats placeholder values as missing', () => {
  for (const v of ['-', 'N/A', 'n/a', 'null', 'none', '—']) {
    assert.equal(customerCompletenessFieldPresent(v), false, v);
  }
  assert.equal(customerCompletenessFieldPresent('03000000000'), true);
});

test('18 completeness summary and CSV survive malformed scored entries', () => {
  const summary = customerCompletenessSummary([{ present: 1, expected: 5, complete: false }, null]);
  assert.equal(summary.totalRecords, 1);
  assert.equal(summary.missingFieldCounts.phone, 0);
  assert.ok(customerCompletenessCsv([{ id: '1', name: 'Fake' }]).includes('Fake'));
});

test('19 completeness CSV neutralizes spreadsheet formula cells', () => {
  const csv = customerCompletenessCsv([{
    id: '1', name: '=2+5', present: 1, expected: 5, score: 20, complete: false, missingFields: ['phone'],
  }]);
  assert.ok(csv.includes("'=2+5"));
  assert.ok(!csv.includes(',=2+5'));
});

test('20 blank/all filters drop non-object entries so counts stay honest', () => {
  assert.equal(filterCustomersBySearchField([fake, null, 'x'], 'name', '').length, 1);
  assert.equal(filterCustomersByStatus([fake, null], 'all', {}).length, 1);
});
