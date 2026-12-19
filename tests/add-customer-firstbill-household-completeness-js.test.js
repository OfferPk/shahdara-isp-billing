// Add Customer first-bill/household/completeness re-audit batch:
// 20 counted fixes. Pattern-fake fixtures only.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildFirstBillPreview, firstBillPreviewSummaryText, firstBillPreviewHtml,
  findFirstBillPreviewShown, recordFirstBillPreviewShown,
} from '../first-bill-preview.js';
import {
  normalizeHouseholdLink, isStrictHouseholdLinkDate, householdLinkCandidates,
} from '../household-link.js';
import {
  customerCompletenessFieldPresent, scoreCustomerCompleteness,
  scoreCustomerCompletenessList,
} from '../customer-completeness.js';

test('F1 junk monthlyAmount does not block a valid monthlySellingAmount', () => {
  const p = buildFirstBillPreview({ monthlyAmount: 'junk', monthlySellingAmount: 2000, startDate: '2026-11-01' });
  assert.equal(p.status, 'ready');
  assert.equal(p.monthlyAmount, 2000);
});

test('F2 junk startDate does not block a valid connectionDate', () => {
  const p = buildFirstBillPreview({ monthlyAmount: 2000, startDate: 'junk', connectionDate: '2026-11-01' });
  assert.equal(p.status, 'ready');
  assert.equal(p.startDate, '2026-11-01');
});

test('F3 placeholder customerName falls back to a real name', () => {
  const p = buildFirstBillPreview({ customerName: 'TODO', name: 'Pattern Fake', monthlyAmount: 2000, startDate: '2026-11-01' });
  assert.equal(p.customerName, 'Pattern Fake');
});

test('F4 sub-paisa number money is refused, never rounded up', () => {
  const p = buildFirstBillPreview({ monthlyAmount: 100.999, startDate: '2026-11-01' });
  assert.equal(p.status, 'incomplete');
  assert.equal(p.monthlyAmount, null);
});

test('F5 forged ready summary with a mismatched total is not shown ready', () => {
  const text = firstBillPreviewSummaryText({
    status: 'ready', customerName: 'Pattern Fake', installationFee: -500,
    firstPeriodCharge: 2000, deposit: 0, totalDue: 99999, reasons: [],
  });
  assert.ok(!text.includes('99999'));
});

test('F6 a throwing formatAmount does not crash the preview html', () => {
  const html = firstBillPreviewHtml(
    buildFirstBillPreview({ monthlyAmount: 2000, startDate: '2026-11-01' }),
    () => { throw new Error('boom'); },
  );
  assert.ok(html.includes('PKR'));
});

test('F7 stale shown duplicate does not shadow the valid entry and record dedupes', () => {
  const list = [{ customerId: 'C1', shownAt: 'junk' }, { customerId: 'C1', shownAt: '2026-11-02' }];
  assert.equal(findFirstBillPreviewShown(list, 'C1').shownAt, '2026-11-02');
  const next = recordFirstBillPreviewShown(
    [{ customerId: 'C1', shownAt: '2026-11-01' }, { customerId: 'C1', shownAt: '2026-11-02' }],
    'C1', '2026-11-03',
  );
  assert.equal(next.length, 1);
  assert.equal(next[0].shownAt, '2026-11-03');
});

test('H1 placeholder link id or relationship is refused', () => {
  assert.equal(normalizeHouseholdLink({ id: 'TODO', customerA: 'C1', customerB: 'C2', relationship: 'father', dateNoted: '2026-11-01' }), null);
  assert.equal(normalizeHouseholdLink({ id: 'L1', customerA: 'C1', customerB: 'C2', relationship: 'N/A', dateNoted: '2026-11-01' }), null);
});

test('H2 bidi/newline relationship is cleaned and bidi-only is refused', () => {
  const link = normalizeHouseholdLink({ id: 'L1', customerA: 'C1', customerB: 'C2', relationship: 'father\u202E\nson', dateNoted: '2026-11-01' });
  assert.equal(link.relationship, 'father son');
  assert.equal(normalizeHouseholdLink({ id: 'L1', customerA: 'C1', customerB: 'C2', relationship: '\u200B\u202E', dateNoted: '2026-11-01' }), null);
});

test('H3 year 0000 and pre-2000 household dates are refused', () => {
  assert.equal(isStrictHouseholdLinkDate('0000-02-29'), false);
  assert.equal(isStrictHouseholdLinkDate('1999-01-01'), false);
});

test('H4 fullwidth-digit household date is folded', () => {
  assert.equal(isStrictHouseholdLinkDate('２０２６-１１-０１'), true);
});

test('H5 archived/deleted spelling variants are not link candidates', () => {
  const candidates = householdLinkCandidates([
    { id: 'C1', name: 'Self Fake' },
    { id: 'C2', name: 'Arch Fake', archived: 'yes' },
    { id: 'C3', name: 'Del Fake', deleted: 'true' },
    { id: 'C4', name: 'Stat Fake', status: 'archived' },
    { id: 'C5', name: 'Live Fake' },
  ], 'C1');
  assert.deepEqual(candidates.map((c) => c.id), ['C5']);
});

test('H6 numeric customer id is kept as a link candidate', () => {
  const candidates = householdLinkCandidates(
    [{ id: 1, name: 'Self Fake' }, { id: 2, name: 'Other Fake' }], 1,
  );
  assert.deepEqual(candidates.map((c) => c.id), ['2']);
});

test('H7 placeholder name/mohalla fall back to real aliases in candidates', () => {
  const [candidate] = householdLinkCandidates([
    { id: 'C1', name: 'Self Fake' },
    { id: 'C2', name: 'TODO', customerName: 'Real Fake', mohalla: 'unknown', area: 'Pattern Mohalla' },
  ], 'C1');
  assert.equal(candidate.name, 'Real Fake');
  assert.equal(candidate.mohalla, 'Pattern Mohalla');
});

test('C1 tbd/todo/urdu-unknown placeholders are not a present field', () => {
  assert.equal(customerCompletenessFieldPresent('TBD'), false);
  assert.equal(customerCompletenessFieldPresent('todo'), false);
  assert.equal(customerCompletenessFieldPresent('نامعلوم'), false);
});

test('C2 a numeric name does not count as a present name', () => {
  const scored = scoreCustomerCompleteness({
    id: 'C1', name: 123, phone: '03000000000', mohalla: 'Pattern', address: 'Pattern', package: 'Pattern',
  });
  assert.ok(scored.missingFields.includes('name'));
});

test('C3 placeholder, zero or negative id is not scored', () => {
  assert.equal(scoreCustomerCompleteness({ id: 'TODO', name: 'Pattern Fake' }), null);
  assert.equal(scoreCustomerCompleteness({ id: 0, name: 'Pattern Fake' }), null);
  assert.equal(scoreCustomerCompleteness({ id: -2, name: 'Pattern Fake' }), null);
});

test('C4 archived/deleted string spelling is excluded from the scored list', () => {
  const scored = scoreCustomerCompletenessList([
    { id: 'C1', name: 'A Fake', archived: 'true' },
    { id: 'C2', name: 'B Fake', deleted: 'yes' },
    { id: 'C3', name: 'C Fake', status: 'removed' },
    { id: 'C4', name: 'D Fake' },
  ]);
  assert.deepEqual(scored.map((s) => s.id), ['C4']);
});

test('C5 customerName/packageName aliases count as recorded fields', () => {
  const scored = scoreCustomerCompleteness({
    id: 'C1', customerName: 'Pattern Fake', phone: '03000000000',
    mohalla: 'Pattern', address: 'Pattern', packageName: 'Pattern 10',
  });
  assert.equal(scored.complete, true);
  assert.equal(scored.name, 'Pattern Fake');
});

test('C6 a getter-throw record does not crash the scored list', () => {
  const bad = { id: 'C9' };
  Object.defineProperty(bad, 'name', { get() { throw new Error('boom'); } });
  const scored = scoreCustomerCompletenessList([bad, { id: 'C4', name: 'D Fake' }]);
  assert.ok(Array.isArray(scored));
  assert.ok(scored.some((s) => s.id === 'C4'));
});
