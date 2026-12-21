import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../customer-search-filter.js';
import * as T from '../customer-status-filter.js';
import * as I from '../customer-id-lookup.js';
const alloc = (map) => ({ forMonth: (id, m) => map[m] });
const VS = '\uFE0F';
const checks = [
 ['S1 variation-selector field/name/userid cleaned', () => S.normalizeCustomerSearchField('mob' + VS + 'ile') === 'mobile'
   && S.customerMatchesSearchField({ name: 'Ahm' + VS + 'ad' }, 'name', 'Ahmad')
   && S.customerMatchesSearchField({ customerNumber: 102 }, 'userid', '#10' + VS + '2')],
 ['S2 compound placeholder name/id/mohalla refused, real compound kept', () =>
   !S.customerMatchesSearchField({ name: 'N/A - unknown' }, 'name', 'N/A - unknown')
   && !S.customerMatchesSearchField({ id: 'unknown / n/a' }, 'userid', 'unknown / n/a')
   && S.buildMohallaUserCounts([{ id: 'c1', mohalla: 'N/A - unknown', area: 'Bani' }, { id: 'c2', mohalla: 'unknown / tbd' }])[0].count === 1
   && S.customerMatchesSearchField({ name: 'Ahmad - Raza' }, 'name', 'Ahmad - Raza')],
 ['S3 zero userid refused, 036 kept', () => !S.customerMatchesSearchField({ customerNumber: 0 }, 'userid', '0')
   && S.customerMatchesSearchField({ customerNumber: '036' }, 'userid', '36')],
 ['S4 dedupe compound/zero id records kept', () =>
   S.filterCustomersBySearchField([{ id: 'N/A - unknown', name: 'A' }, { id: 'unknown / n/a', name: 'B' }], 'name', '').length === 2
   && S.filterCustomersBySearchField([{ id: '0', name: 'A' }, { id: '00', name: 'B' }], 'name', '').length === 2],
 ['S5 variation-selector archived/free flags', () =>
   S.buildMohallaUserCounts([{ id: 'c1', mohalla: 'Bani', archived: 'tr' + VS + 'ue' }, { id: 'c2', mohalla: 'Bani' }])[0].count === 1
   && S.buildMohallaCardStats([{ id: 'c1', mohalla: 'Bani', isFreeConnection: 'fr' + VS + 'ee', bills: [{ month: '2026-11' }] }],
     alloc({ '2026-11': { balanceDueCents: 10000, billAmountCents: 10000 } }), '2026-11')[0].freeCount === 1],
 ['S6 dot/month-name bill month card canonical', () => {
   const r = S.buildMohallaCardStats(
     [{ id: 'c1', mohalla: 'Bani', bills: [{ month: '2026.11' }] }, { id: 'c2', mohalla: 'Bani', bills: [{ month: 'Nov 2026' }] }],
     alloc({ '2026-11': { balanceDueCents: 10000, billAmountCents: 10000 } }), '2026.11')[0];
   return r.unpaidPKR === 200 && r.billedCount === 2;
 }],
 ['S7 Urdu field aliases', () => S.normalizeCustomerSearchField('موبائل') === 'mobile'
   && S.normalizeCustomerSearchField('علاقہ') === 'area'
   && S.normalizeCustomerSearchField('شناخت') === 'userid'
   && S.normalizeCustomerSearchField('نام') === 'name'],
 ['S8 userid label prefix', () => S.customerMatchesSearchField({ customerNumber: 102 }, 'userid', 'ID: 102')
   && S.customerMatchesSearchField({ customerNumber: 102 }, 'userid', 'No. 102')],
 ['T9 variation-selector status filter/label', () => T.normalizeCustomerStatusFilter('over' + VS + 'due') === 'overdue'
   && T.customerStatusFilterLabel('pa' + VS + 'id-up') === 'Paid up'],
 ['T10 dot/month-name addedOn and current month new', () => T.customerIsNew({ addedOn: '2026.12.01' }, '2026-12')
   && T.customerIsNew({ addedOn: '01 Dec 2026' }, 'Dec 2026')
   && !T.customerIsNew({ addedOn: '31 Feb 2026' }, '2026-02')],
 ['T11 dot/month-name bill month dues canonical', () =>
   T.customerStatusDuesCents({ id: 'c1', bills: [{ month: '2026.11' }] }, alloc({ '2026-11': { balanceDueCents: 100 } })) === 100
   && T.customerStatusDuesCents({ id: 'c2', bills: [{ month: 'Nov 2026' }] }, alloc({ '2026-11': { balanceDueCents: 100 } })) === 100
   && T.customerStatusDuesCents({ id: 'c3', bills: [{ month: 'Foo 2026' }] }, alloc({ '2026-11': { balanceDueCents: 100 } })) === 0],
 ['T12 suspended variation-selector id, zero/compound refused', () =>
   T.customerIsSuspended({ id: 'seed' + VS + '-001' }, ['seed-001'])
   && !T.customerIsSuspended({ id: '0' }, ['0'])
   && !T.customerIsSuspended({ id: 'N/A - unknown' }, ['N/A - unknown'])],
 ['T13 dedupe compound/zero status list kept', () =>
   T.filterCustomersByStatus([{ id: 'N/A - unknown' }, { id: 'unknown / n/a' }], 'all').length === 2
   && T.filterCustomersByStatus([{ id: '0' }, { id: '00' }], 'all').length === 2],
 ['I14 variation-selector id/query/number cleaned', () => I.customerIdLookupMatches({ id: 'seed-001' }, 'seed' + VS + '-001')
   && I.customerIdLookupMatches({ id: 'seed' + VS + '-001' }, 'seed-001')
   && I.normalizeCustomerIdQuery('#10' + VS + '2') === '102'],
 ['I15 compound placeholder lookup refused', () => !I.customerIdLookupMatches({ id: 'N/A - unknown' }, 'N/A - unknown')
   && I.customerIdLookupUnknownText('unknown / n/a') === 'No customer with that ID found. Check the ID and try again.'],
 ['I16 zero id refused, 036 kept', () => !I.customerIdLookupMatches({ customerNumber: 0 }, '0')
   && !I.customerIdLookupIsConnectionId('0') && !I.customerIdLookupIsIdQuery('0')
   && I.customerIdLookupMatches({ customerNumber: '036' }, '36')],
 ['I17 opted-out/compound gone lookup excluded', () =>
   I.findCustomerById([{ id: 'c1', optedOut: true, name: 'A' }, { id: 'c1', name: 'B' }], 'c1').name === 'B'
   && I.findCustomerById([{ id: 'c2', status: 'deleted / archived', name: 'A' }], 'c2') === null],
 ['I18 variation-selector archived flag lookup', () =>
   I.findCustomerById([{ id: 'c1', archived: 'tr' + VS + 'ue', name: 'A' }], 'c1') === null],
 ['I19 id label prefix and trailing hash', () => I.customerIdLookupMatches({ customerNumber: 102 }, 'ID: 102')
   && I.customerIdLookupMatches({ customerNumber: 102 }, '102#')],
 ['I20 unknown variation-selector clean', () =>
   I.customerIdLookupUnknownText('#10' + VS + '2') === 'No customer with ID #102 found. Check the ID and try again.'],
];
for (const [name, fn] of checks) test(name, () => assert.equal(fn(), true));
