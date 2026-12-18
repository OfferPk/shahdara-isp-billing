import test from 'node:test';
import assert from 'node:assert/strict';
import {
  customerCompletenessFieldPresent, customerCompletenessIncomplete,
  customerCompletenessScoreText, customerCompletenessSummary,
  customerCompletenessCsv, scoreCustomerCompletenessList,
} from '../customer-completeness.js';
import {
  purgeCustomerHistoryStores, restoreCustomerHistoryStores,
} from '../customer-history-purge.js';
import {
  customerDeleteCleanCheck, customerDeleteRefusalText, formatCustomerDeleteAmount,
} from '../customer-delete-clean-check.js';

// Pattern-fake data only.
test('1 archived/deleted records leave the completeness list', () => {
  const rows = scoreCustomerCompletenessList([
    { id: '1', name: 'Seed One', archived: true },
    { id: '2', name: 'Seed Two', deleted: true },
    { id: '3', name: 'Seed Three', status: 'deleted' },
    { id: '4', name: 'Seed Four' },
  ]);
  assert.deepEqual(rows.map((r) => r.id), ['4']);
});
test('2 duplicate scored ids count once in summary/incomplete/CSV', () => {
  const rows = [
    { id: '1', name: 'Seed', present: 1, expected: 5, missingFields: ['phone'], complete: false },
    { id: ' ۱ ', name: 'Seed', present: 1, expected: 5, missingFields: ['phone'], complete: false },
  ];
  assert.equal(customerCompletenessSummary(rows).totalRecords, 1);
  assert.equal(customerCompletenessIncomplete(rows).length, 1);
  assert.equal(customerCompletenessCsv(rows).split('\n').length, 2);
});
test('3 missing fields read in expected order; 4 present reconciles with missing', () => {
  assert.equal(
    customerCompletenessScoreText({ id: '1', name: 'Seed', present: 5, expected: 5, missingFields: ['package', 'phone'], complete: false }),
    '1 (Seed): 60% complete — 3 of 5 fields present; missing Phone, Package.');
});
test('5 zero-only strings and 6 import placeholders are not present', () => {
  for (const v of ['0', '000', '0.0', 'false', 'undefined', 'NaN']) {
    assert.equal(customerCompletenessFieldPresent(v), false, v);
  }
  assert.equal(customerCompletenessFieldPresent('0300-1111111'), true);
});
test('7-9 purge matches numeric/padded/Urdu-digit owners and numeric customerId', () => {
  const out = purgeCustomerHistoryStores({
    shahdara_wada_records_v1: [{ customer: ' 1 ' }, { customer: 1 }, { customer: '2' }],
    shahdara_optical_acceptance_v1: [{ customer: { id: '۱' } }],
  }, { customerId: 1 });
  assert.deepEqual(out.stores.shahdara_wada_records_v1, [{ customer: '2' }]);
  assert.deepEqual(out.stores.shahdara_optical_acceptance_v1, []);
});
test('10 route progress purge removes every duplicate; restore puts both back once', () => {
  const stores = { shahdara_field_route_progress: { date: '2026-01-01', collectedIds: ['C1', 'C1', 'C2'] } };
  const { stores: kept, removed } = purgeCustomerHistoryStores(stores, { customerId: 'C1' });
  assert.deepEqual(kept.shahdara_field_route_progress.collectedIds, ['C2']);
  const once = restoreCustomerHistoryStores(kept, removed);
  assert.deepEqual(once.shahdara_field_route_progress.collectedIds, ['C1', 'C1', 'C2']);
  assert.deepEqual(restoreCustomerHistoryStores(once, removed), once);
});
test('11 route map key spellings purge together', () => {
  const { stores } = purgeCustomerHistoryStores(
    { shahdara_field_route_notes: { notes: { ' C1 ': 'a', C2: 'b' } } }, { customerId: 'C1' });
  assert.deepEqual(stores.shahdara_field_route_notes.notes, { C2: 'b' });
});
test('12 empty complaint ref purges nothing; padded/numeric refs match', () => {
  const { stores } = purgeCustomerHistoryStores({
    shahdara_complaint_followups_v1: [{ complaintRef: '' }, { complaintRef: ' T1 ' }, { complaintRef: 9 }],
  }, { customerId: 'C1', complaintRefs: ['', 'T1', 9] });
  assert.deepEqual(stores.shahdara_complaint_followups_v1, [{ complaintRef: '' }]);
});
test('13 numeric dispute case id purges its resolutions', () => {
  const { stores } = purgeCustomerHistoryStores({
    shahdara_dispute_cases_v1: [{ id: 7, customerId: 'C1' }],
    shahdara_dispute_resolutions_v1: [{ caseId: '7' }, { caseId: 8 }],
  }, { customerId: 'C1' });
  assert.deepEqual(stores.shahdara_dispute_resolutions_v1, [{ caseId: 8 }]);
});
test('14 negative restore index clamps; 15 undo twice does not duplicate', () => {
  const bundle = { shahdara_wada_records_v1: [{ index: -1, row: { customer: 'X' } }] };
  const once = restoreCustomerHistoryStores({ shahdara_wada_records_v1: [{ customer: 'A' }] }, bundle);
  assert.deepEqual(once.shahdara_wada_records_v1, [{ customer: 'X' }, { customer: 'A' }]);
  const bundle0 = { shahdara_wada_records_v1: [{ index: 0, row: { customer: 'X' } }] };
  assert.deepEqual(restoreCustomerHistoryStores(once, bundle0), once);
});
test('16 restore never clobbers a newer route entry', () => {
  const out = restoreCustomerHistoryStores(
    { shahdara_field_route_notes: { notes: { C1: 'new' } } },
    { shahdara_field_route_notes: { C1: 'old' } });
  assert.equal(out.shahdara_field_route_notes.notes.C1, 'new');
});
test('17 duplicate bill copy cannot hide an extra payment; 18 same payment id per bill counts', () => {
  const dup = customerDeleteCleanCheck(
    { id: '1', bills: [{ id: 'b1', payments: [] }, { id: ' B1 ', payments: [{ id: 'p1' }] }] },
    { duesCents: 0, baqayaOutstandingCents: 0 });
  assert.equal(dup.paymentCount, 1);
  const two = customerDeleteCleanCheck(
    { id: '1', bills: [{ id: 'b1', payments: [{ id: 'p1' }] }, { id: 'b2', payments: [{ id: 'p1' }] }] },
    { duesCents: 0, baqayaOutstandingCents: 0 });
  assert.equal(two.paymentCount, 2);
});
test('19 negative zero and unsafe amounts never read as invented money', () => {
  assert.equal(formatCustomerDeleteAmount(-0), 'PKR 0');
  assert.equal(formatCustomerDeleteAmount(1e21), 'PKR —');
});
test('20 refusal counts group and fractional cents round to whole cents', () => {
  const text = customerDeleteRefusalText({
    reasons: ['has-dues'], billCount: 1234, paymentCount: 0,
    baqayaEntryCount: 0, duesCents: 150.5, baqayaOutstandingCents: 0,
  });
  assert.ok(text.includes('1,234 bills recorded'), text);
  assert.ok(text.includes('PKR 1.51 is still due'), text);
});
