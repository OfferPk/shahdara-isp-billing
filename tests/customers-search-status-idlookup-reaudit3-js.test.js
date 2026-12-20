import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../customer-search-filter.js';
import * as T from '../customer-status-filter.js';
import * as I from '../customer-id-lookup.js';
const alloc = (map) => ({ forMonth: (id, m) => map[m] });
const bad = (obj, key) => { Object.defineProperty(obj, key, { get() { throw new Error('x'); } }); return obj; };
const checks = [
 ['S1 tatweel/ALM/shy field+query', () => S.normalizeCustomerSearchField('mob\u0640ile') === 'mobile'
   && S.normalizeCustomerSearchField('user\u061cid') === 'userid'
   && S.customerMatchesSearchField({ customerNumber: 102 }, 'userid', '#10\u06402')
   && S.customerMatchesSearchField({ name: 'Ah\u00admad' }, 'name', 'Ahmad')],
 ['S2 placeholder variants search', () => !S.customerMatchesSearchField({ name: 'tbd' }, 'name', 'tbd')
   && !S.customerMatchesSearchField({ id: 'نامعلوم' }, 'userid', 'نامعلوم')
   && S.buildMohallaUserCounts([{ id: 'c1', mohalla: 'tbd', area: 'Bani' }, { id: 'c2', mohalla: 'notset' }])[0].count === 1],
 ['S3 throwing getters search', () => {
   const c = bad({ customerPhone: '03415277081', landlordOrGuarantorName: 'Pattern B' }, 'phone');
   bad(c, 'name');
   return S.customerMatchesSearchField(c, 'mobile', '0341527')
     && S.customerMatchesSearchField(c, 'name', 'Pattern B');
 }],
 ['S4 userid trailing-dot/float-string', () => S.customerMatchesSearchField({ customerNumber: 102 }, 'userid', '#102.')
   && S.customerMatchesSearchField({ customerNumber: '102.0' }, 'userid', '102')],
 ['S5 dedupe array-forge + tatweel id', () =>
   S.filterCustomersBySearchField([{ id: [102], name: 'A' }, { id: [102], name: 'B' }], 'name', '').length === 2
   && S.filterCustomersBySearchField([{ id: 'seed\u0640-001', name: 'A' }, { id: 'seed-001', name: 'B' }], 'name', '').length === 1],
 ['S6 archived/free flag variants', () =>
   S.buildMohallaUserCounts([{ id: 'c1', mohalla: 'Bani', archived: 'ہاں' }, { id: 'c2', mohalla: 'Bani', status: 'archived!' }, { id: 'c3', mohalla: 'Bani' }])[0].count === 1
   && S.buildMohallaCardStats([{ id: 'c1', mohalla: 'Bani', isFreeConnection: 'free-connection', bills: [{ month: '2026-11' }] }, { id: 'c2', mohalla: 'Bani', isFreeConnection: 'fr\u0640ee', bills: [{ month: '2026-11' }] }], alloc({ '2026-11': { balanceDueCents: 10000, billAmountCents: 10000 } }), '2026-11')[0].freeCount === 2],
 ['S7 card absurd month/unsafe balance', () => {
   const r = S.buildMohallaCardStats([{ id: 'c1', mohalla: 'Bani', bills: [{ month: '9999-01' }, { month: '2026-11' }] }],
     alloc({ '9999-01': { balanceDueCents: 50000, billAmountCents: 50000 }, '2026-11': { balanceDueCents: 9007199254740992, billAmountCents: 9007199254740992 } }), '9999-01')[0];
   return r.unpaidPKR === 0 && r.billedCount === 0;
 }],
 ['S8 throwing getters counts/stats', () => {
   const c = bad({ id: 'c1', area: 'Bani', bills: [{ month: '2026-11' }, bad({}, 'month')] }, 'mohalla');
   const summary = bad({ billAmountCents: 10000 }, 'balanceDueCents');
   const r = S.buildMohallaCardStats([c], alloc({ '2026-11': summary }), '2026-11');
   return r.length === 1 && r[0].count === 1 && r[0].unpaidPKR === 0;
 }],
 ['T9 status tatweel/Urdu aliases', () => T.normalizeCustomerStatusFilter('over\u0640due') === 'overdue'
   && T.normalizeCustomerStatusFilter('معطل') === 'suspended'
   && T.normalizeCustomerStatusFilter('نیا') === 'new'
   && T.normalizeCustomerStatusFilter('ادا شدہ') === 'paid-up'],
 ['T10 fullwidth month/due/reference/addedOn', () =>
   T.customerHasOverdueBill({ id: 'c1', bills: [{ month: '２０２６-１０', dueDate: '２０２６-１０-０５' }] }, alloc({ '2026-10': { balanceDueCents: 100 } }), '２０２６-１１-０１')
   && T.customerStatusDuesCents({ id: 'c1', bills: [{ month: '２０２６-１１' }] }, alloc({ '2026-11': { balanceDueCents: 100 } })) === 100
   && T.customerIsNew({ addedOn: '２０２６-１２-０１' }, '2026-12')],
 ['T11 absurd year status', () => !T.customerIsNew({ addedOn: '9999-01-01' }, '9999-01')
   && T.customerStatusDuesCents({ id: 'c1', bills: [{ month: '9999-01' }] }, alloc({ '9999-01': { balanceDueCents: 100 } })) === 0
   && !T.customerHasOverdueBill({ id: 'c1', bills: [{ month: '0001-01', dueDate: '0001-01-05' }] }, alloc({ '0001-01': { balanceDueCents: 100 } }), '2026-11-01')],
 ['T12 throwing getters status', () => {
   const c = bad({ id: 'c1' }, 'bills'); bad(c, 'addedOn');
   const summary = bad({}, 'balanceDueCents');
   return T.customerStatusDuesCents(c, alloc({})) === 0
     && T.customerStatusDuesCents({ id: 'c1', bills: [{ month: '2026-11' }, bad({}, 'month')] }, alloc({ '2026-11': summary })) === 0
     && T.customerIsNew(c, '2026-12') === false
     && T.filterCustomersByStatus([bad({ name: 'A' }, 'id'), { id: 'c2' }], 'all').length === 2;
 }],
 ['T13 suspended tatweel/placeholder id', () => T.customerIsSuspended({ id: 'seed\u0640-001' }, ['seed-001'])
   && !T.customerIsSuspended({ id: 'tbd' }, ['tbd'])],
 ['T14 unsafe/non-integer balance status', () =>
   T.customerStatusDuesCents({ id: 'c1', bills: [{ month: '2026-11' }] }, alloc({ '2026-11': { balanceDueCents: 9007199254740992 } })) === 0
   && T.customerStatusDuesCents({ id: 'c1', bills: [{ month: '2026-11' }] }, alloc({ '2026-11': { balanceDueCents: 100.9 } })) === 0],
 ['I15 tatweel/ALM/shy id lookup', () => I.customerIdLookupMatches({ id: 'seed-001' }, 'seed\u0640-001')
   && I.customerIdLookupMatches({ id: 'seed\u061c-001' }, 'seed-001')
   && I.normalizeCustomerIdQuery('#10\u00ad2') === '102'],
 ['I16 placeholder variants lookup', () => !I.customerIdLookupMatches({ id: 'tbd' }, 'tbd')
   && I.customerIdLookupUnknownText('نامعلوم') === 'No customer with that ID found. Check the ID and try again.'],
 ['I17 throwing getters lookup', () => {
   const c = bad({ customerNumber: 102 }, 'id'); bad(c, 'archived'); bad(c, 'status');
   return I.findCustomerById([c], '102') === c
     && I.customerIdLookupOpensProfileDirectly('102', [c]) === true;
 }],
 ['I18 archived flag variants lookup', () =>
   I.findCustomerById([{ id: 'c1', archived: 'ہاں', name: 'A' }, { id: 'c1', name: 'B' }], 'c1').name === 'B'
   && I.findCustomerById([{ id: 'c2', status: 'archived!', name: 'A' }], 'c2') === null
   && I.findCustomerById([{ id: 'c3', archived: 'tr\u0640ue', name: 'A' }], 'c3') === null],
 ['I19 trailing dot / float-string number', () => I.customerIdLookupMatches({ customerNumber: 102 }, '#102.')
   && I.customerIdLookupMatches({ customerNumber: '102.0' }, '102')],
 ['I20 id-shape dotted/tatweel + unknown clean', () => I.customerIdLookupIsIdQuery('seed.001')
   && I.customerIdLookupIsIdQuery('seed\u0640-001')
   && I.customerIdLookupUnknownText('#10\u06402') === 'No customer with ID #102 found. Check the ID and try again.'],
];
for (const [name, fn] of checks) test(name, () => assert.equal(fn(), true));
