// Dues settlement-preview / late-fee-policy / waiver-reason re-audit 2
// pin test (20 fixes). Pattern-fake dummy data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  settlementPreview, settlementPreviewMonthLabel, settlementPreviewLeftoverText,
} from '../partial-settlement-preview.js';
import {
  normalizeLateFeePolicy, normalizeLateFeePolicyList, normalizeLateFeeWaiver,
  validLateFeeDate, lateFeeForBill, removeLateFeeWaiver, waiversForCustomer,
} from '../late-fee-policy.js';
import {
  WAIVER_REASON_STARTERS, normalizeWaiverReason, findWaiverReason,
  waiverReasonsForCategory, waiverReasonCounts, waiverReasonCsv,
} from '../waiver-reason.js';

const pol = {
  id: 'P-1', name: 'Standard', basis: 'Flat fee',
  effectiveDate: '2026-01-01', graceDays: 5, feeCents: 10000,
};
const waiver = {
  id: 'W-1', billId: 'B-1', customerId: 'CUST-1', approvalId: 'APPR-1',
  reason: 'Goodwill', date: '2026-10-20', feeCents: 10000,
};

test('1 settlement slash/dot/single-digit month canonical', () => {
  const preview = settlementPreview({
    bills: [{ month: '2026/10', balanceDueCents: 300000 }],
    targetMonth: '2026.10', amountCents: 1000,
  });
  assert.equal(preview.lines[0]?.month, '2026-10');
  assert.equal(settlementPreviewMonthLabel('2026-1'), 'January 2026');
});

test('2 settlement tatweel/bracket month and charge label dedupe', () => {
  const preview = settlementPreview({
    bills: [{ month: '[2026ـ-10].', balanceDueCents: 300000 }],
    targetMonth: '2026-10', amountCents: 1000,
  });
  assert.equal(preview.lines[0]?.month, '2026-10');
  const charges = settlementPreview({
    bills: [], targetMonth: '2026-10', amountCents: 100000,
    charges: [
      { label: 'Ticket charge', amountCents: 50000, balanceCents: 50000 },
      { label: '[Ticketـ charge].', amountCents: 50000, balanceCents: 50000 },
    ],
  });
  assert.equal(charges.chargeLines.length, 1);
});

test('3 settlement Rs/PKR amounts read', () => {
  const preview = settlementPreview({
    bills: [{ month: '2026-10', balanceDueCents: 'Rs 300,000' }],
    targetMonth: '2026-10', amountCents: 'PKR 1,000',
  });
  assert.equal(preview.totalAppliedCents, 1000);
});

test('4 settlement compound placeholder label refused, pure Urdu kept', () => {
  assert.equal(settlementPreview({
    bills: [], targetMonth: '2026-10', amountCents: 50000,
    charges: [{ label: 'undefined / null', amountCents: 50000, balanceCents: 50000 }],
  }).totalAppliedCents, 0);
  const urdu = settlementPreview({
    bills: [], targetMonth: '2026-10', amountCents: 50000,
    charges: [{ label: 'ٹکٹ چارج', amountCents: 50000, balanceCents: 50000 }],
  });
  assert.equal(urdu.chargeLines[0].label, 'ٹکٹ چارج');
});

test('5 settlement absurd year 9999 refused, 2100 kept', () => {
  assert.equal(settlementPreviewMonthLabel('9999-11'), '');
  assert.equal(settlementPreviewMonthLabel('2100-11'), 'November 2100');
});

test('6 settlement fallback bill fields rescue', () => {
  const preview = settlementPreview({
    bills: [{ billMonth: '2026-10', balanceCents: 300000 }],
    targetMonth: '2026-10', amountCents: 1000,
  });
  assert.equal(preview.lines[0]?.month, '2026-10');
});

test('7 settlement charges-settled flag spellings and slash advance month', () => {
  assert.ok(settlementPreviewLeftoverText(50000, '', undefined, 'yes').includes('bills and charges'));
  assert.ok(settlementPreviewLeftoverText(50000, '2026/12').includes('December 2026'));
});

test('8 late-fee slash/dot/single-digit dates canonical', () => {
  assert.equal(normalizeLateFeePolicy({ ...pol, effectiveDate: '2026/1/1' }).effectiveDate, '2026-01-01');
  assert.equal(validLateFeeDate('2026.10.5'), true);
});

test('9 late-fee tatweel/bracket ids match and dedupe', () => {
  assert.deepEqual(removeLateFeeWaiver([waiver], '[wـ-1].'), []);
  assert.equal(waiversForCustomer([waiver], '[cust-1].').length, 1);
  assert.equal(normalizeLateFeePolicyList([pol, { ...pol, id: '[p-1].' }]).length, 1);
});

test('10 late-fee Rs/PKR fee amounts read', () => {
  assert.equal(normalizeLateFeePolicy({ ...pol, feeCents: 'Rs 10,000' }).feeCents, 10000);
  assert.equal(normalizeLateFeeWaiver({ ...waiver, feeCents: 'PKR 10,000' }).feeCents, 10000);
});

test('11 late-fee compound placeholder refused, pure Urdu kept', () => {
  assert.equal(normalizeLateFeePolicy({ ...pol, name: 'undefined / null' }), null);
  assert.notEqual(normalizeLateFeePolicy({ ...pol, name: 'معیاری فیس' }), null);
});

test('12 late-fee fallback package field rescue', () => {
  const result = lateFeeForBill({
    policies: [{ ...pol, appliesToPackages: ['Home 20'] }],
    bill: { dueDate: '2026-10-01', packageName: 'Home 20' },
    asOfDate: '2026-11-01',
  });
  assert.equal(result.applies, true);
});

test('13 late-fee paid spellings never charged, unpaid still charged', () => {
  for (const paid of ['[paid].', 'paـid', 'ادا شدہ']) {
    assert.equal(lateFeeForBill({
      policies: [pol], bill: { dueDate: '2026-10-01', paid }, asOfDate: '2026-11-01',
    }).reason, 'Bill already paid.', paid);
  }
  assert.equal(lateFeeForBill({
    policies: [pol], bill: { dueDate: '2026-10-01', paid: 'unpaid' }, asOfDate: '2026-11-01',
  }).applies, true);
});

test('14 late-fee absurd year date refused, 2100 kept', () => {
  assert.equal(validLateFeeDate('9999-01-01'), false);
  assert.equal(validLateFeeDate('2100-01-01'), true);
});

test('15 waiver-reason bracket/tatweel code canonical', () => {
  assert.equal(
    normalizeWaiverReason({ code: '[hardـship].', meaning: 'Hard times', category: 'hardship' }).code,
    'HARDSHIP',
  );
  assert.equal(findWaiverReason(WAIVER_REASON_STARTERS, '[hardship].').code, 'HARDSHIP');
});

test('16 waiver-reason compound placeholder refused, pure Urdu kept', () => {
  assert.equal(normalizeWaiverReason({ code: 'X1', meaning: 'undefined / null', category: 'goodwill' }), null);
  assert.notEqual(normalizeWaiverReason({ code: 'X1', meaning: 'مشکل وقت', category: 'goodwill' }), null);
});

test('17 waiver-reason fallback fields rescue', () => {
  assert.equal(normalizeWaiverReason({ code: 'X1', description: 'Hard times', group: 'hardship' }).meaning, 'Hard times');
  const counts = waiverReasonCounts(WAIVER_REASON_STARTERS, [{ id: 'W-9', reason: 'HARDSHIP' }]);
  assert.equal(counts.find((row) => row.code === 'HARDSHIP').count, 1);
});

test('18 waiver-reason category query bracket/tatweel, single letter refused', () => {
  assert.equal(waiverReasonsForCategory(WAIVER_REASON_STARTERS, '[hardـship].').length, 1);
  assert.equal(waiverReasonsForCategory(WAIVER_REASON_STARTERS, 'a').length, 0);
});

test('19 waiver-reason bracket id and code counted once', () => {
  const counts = waiverReasonCounts(WAIVER_REASON_STARTERS, [
    { id: 'W-1', reasonCode: '[HARDSHIP].' },
    { id: '[wـ-1].', reasonCode: '[hardship].' },
  ]);
  assert.equal(counts.find((row) => row.code === 'HARDSHIP').count, 1);
});

test('20 waiver-reason CSV tatweel formula guard', () => {
  const csv = waiverReasonCsv([{ code: 'X1', meaning: 'ـ=2+2', category: 'goodwill' }]);
  assert.ok(csv.includes("'"), csv);
  assert.ok(!csv.includes('\nX1,ـ='), csv);
});
