// Dues settlement-preview / late-fee-policy / waiver-reason re-audit
// pin test (20 fixes). Pattern-fake dummy data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  settlementPreview, settlementPreviewMonthLabel, settlementPreviewLineText,
  settlementPreviewMarkup,
} from '../partial-settlement-preview.js';
import {
  normalizeLateFeePolicy, normalizeLateFeeWaiver, validLateFeeDate,
  lateFeeForBill, removeLateFeeWaiver, waiversForCustomer,
} from '../late-fee-policy.js';
import {
  WAIVER_REASON_STARTERS, normalizeWaiverReason, waiverReasonsForCategory,
  waiverReasonCounts, waiverReasonUncataloguedCount, waiverReasonCsv,
} from '../waiver-reason.js';

const bills = [
  { month: '2026-10', balanceDueCents: 300000 },
  { month: '2026-11', balanceDueCents: 300000 },
];
const pol = {
  id: 'P-1', name: 'Standard', basis: 'Flat fee',
  effectiveDate: '2026-01-01', graceDays: 5, feeCents: 10000,
};
const waiver = {
  id: 'W-1', billId: 'B-1', customerId: 'CUST-1', approvalId: 'APPR-1',
  reason: 'Goodwill', date: '2026-10-20', feeCents: 10000,
};

test('1 settlement money: grouping/Arabic separators read, absurd refused', () => {
  assert.equal(settlementPreview({ bills, targetMonth: '2026-10', amountCents: '300,000' }).totalAppliedCents, 300000);
  assert.equal(settlementPreview({ bills, targetMonth: '2026-10', amountCents: '۳۰۰٬۰۰۰' }).totalAppliedCents, 300000);
  assert.deepEqual(
    settlementPreview({ bills, targetMonth: '2026-10', amountCents: 9007199254740991 }),
    { lines: [], leftoverCents: 0, totalAppliedCents: 0 },
  );
});

test('2 settlement month: fullwidth folds, year 0000 refused', () => {
  const preview = settlementPreview({
    bills: [{ month: '２０２６-１０', balanceDueCents: 300000 }],
    targetMonth: '２０２６-１０', amountCents: 1000,
  });
  assert.equal(preview.lines[0]?.month, '2026-10');
  assert.equal(settlementPreviewMonthLabel('0000-11'), '');
});

test('3 settlement charge label: placeholder refused, bidi stripped, formatter placeholder falls back', () => {
  assert.deepEqual(
    settlementPreview({ bills: [], targetMonth: '2026-10', amountCents: 50000, charges: [{ label: 'unknown', amountCents: 50000, balanceCents: 50000 }] }),
    { lines: [], leftoverCents: 0, totalAppliedCents: 0 },
  );
  const preview = settlementPreview({
    bills: [], targetMonth: '2026-10', amountCents: 50000,
    charges: [{ label: 'Ticket\u202eEVIL', amountCents: 50000, balanceCents: 50000 }],
  });
  assert.equal(preview.chargeLines[0].label, 'TicketEVIL');
  assert.equal(
    settlementPreviewLineText({ month: '2026-10', balanceDueCents: 300000, appliedCents: 300000 }, () => 'unknown\u202e'),
    'October 2026: PKR 3,000 settled in full',
  );
});

test('4 settlement duplicate charge: canonical label settles once', () => {
  const preview = settlementPreview({
    bills: [], targetMonth: '2026-10', amountCents: 100000,
    charges: [
      { label: 'Ticket charge', amountCents: 50000, balanceCents: 50000 },
      { label: 'ticket  charge', amountCents: 50000, balanceCents: 50000 },
    ],
  });
  assert.equal(preview.chargeLines.length, 1);
  assert.equal(preview.leftoverCents, 50000);
});

test('5 settlement getter safety: damaged record never crashes preview', () => {
  const preview = settlementPreview({
    bills: [{ get month() { throw new Error('boom'); } }, bills[0]],
    targetMonth: '2026-10', amountCents: 1000,
  });
  assert.equal(preview.lines[0]?.month, '2026-10');
  assert.deepEqual(
    settlementPreview({ get amountCents() { throw new Error('boom'); }, bills, targetMonth: '2026-10' }),
    { lines: [], leftoverCents: 0, totalAppliedCents: 0 },
  );
  assert.equal(settlementPreviewMarkup({ get lines() { throw new Error('boom'); } }), '');
});

test('6 late-fee money: grouping reads, absurd fee refused', () => {
  assert.equal(normalizeLateFeePolicy({ ...pol, feeCents: '10,000' }).feeCents, 10000);
  assert.equal(normalizeLateFeePolicy({ ...pol, feeCents: 9007199254740991 }), null);
});

test('7 late-fee date: Urdu digits fold, year 0000 refused', () => {
  assert.equal(normalizeLateFeePolicy({ ...pol, effectiveDate: '۲۰۲۶-۰۱-۰۱' }).effectiveDate, '2026-01-01');
  assert.equal(validLateFeeDate('0000-01-01'), false);
});

test('8 late-fee placeholder identity: policy and waiver placeholders refused', () => {
  assert.equal(normalizeLateFeePolicy({ id: 'unknown', name: 'N/A', basis: '-', effectiveDate: '2026-01-01', feeCents: 100 }), null);
  assert.equal(normalizeLateFeeWaiver({ ...waiver, approvalId: 'unknown' }), null);
  assert.equal(normalizeLateFeeWaiver({ ...waiver, billId: 'unknown', customerId: 'unknown', reason: 'unknown' }), null);
});

test('9 late-fee bidi/control stripped from name and basis', () => {
  const p = normalizeLateFeePolicy({ ...pol, name: 'Std\u202eEVIL', basis: 'Flat\u0007 fee' });
  assert.equal(p.name, 'StdEVIL');
  assert.equal(p.basis, 'Flat fee');
});

test('10 late-fee grace: fullwidth folds, absurd refused', () => {
  assert.equal(normalizeLateFeePolicy({ ...pol, graceDays: '５' }).graceDays, 5);
  assert.equal(normalizeLateFeePolicy({ ...pol, graceDays: 999999 }), null);
});

test('11 late-fee packages: placeholder/numeric dropped, canonical spaces match', () => {
  const p = normalizeLateFeePolicy({ ...pol, appliesToPackages: ['unknown', 123, 'Home  20', 'home 20'] });
  assert.deepEqual(p.appliesToPackages, ['Home 20']);
  const result = lateFeeForBill({
    policies: [{ ...pol, appliesToPackages: ['Home 20'] }],
    bill: { dueDate: '2026-10-01', package: 'Home  20' },
    asOfDate: '2026-11-01',
  });
  assert.equal(result.applies, true);
});

test('12 late-fee canonical ids: waiver remove/customer and extension match, placeholder extension never matches', () => {
  assert.deepEqual(removeLateFeeWaiver([waiver], 'w-1'), []);
  assert.equal(waiversForCustomer([waiver], 'cust-1').length, 1);
  const bill = { dueDate: '2026-10-01', billId: 'B-1', customerId: 'CUST-1' };
  assert.equal(lateFeeForBill({
    policies: [pol], bill,
    extensions: [{ billId: 'b-1', extendedDueDate: '2026-12-01' }],
    asOfDate: '2026-11-01',
  }).reason, 'Bill inside a recorded extension.');
  assert.equal(lateFeeForBill({
    policies: [pol], bill: { ...bill, billId: 'unknown' },
    extensions: [{ billId: 'unknown', extendedDueDate: '2026-12-01' }],
    asOfDate: '2026-11-01',
  }).applies, true);
});

test('13 late-fee paid marks: 1/settled/clear/bidi-paid never charged', () => {
  for (const paid of ['1', 'settled', 'clear', 'paid\u202e']) {
    assert.equal(lateFeeForBill({
      policies: [pol], bill: { dueDate: '2026-10-01', paid }, asOfDate: '2026-11-01',
    }).reason, 'Bill already paid.', String(paid));
  }
});

test('14 late-fee getter safety: damaged policy/bill never crashes', () => {
  assert.equal(normalizeLateFeePolicy({ get id() { throw new Error('boom'); } }), null);
  const result = lateFeeForBill({
    policies: [pol],
    bill: { dueDate: '2026-10-01', get paid() { throw new Error('boom'); } },
    asOfDate: '2026-11-01',
  });
  assert.equal(result.applies, true);
});

test('15 waiver-reason fullwidth: code and category query fold', () => {
  assert.deepEqual(
    normalizeWaiverReason({ code: 'ＨＡＲＤＳＨＩＰ', meaning: 'Hard times', category: 'hardship' }),
    { code: 'HARDSHIP', meaning: 'Hard times', category: 'hardship' },
  );
  assert.equal(waiverReasonsForCategory(WAIVER_REASON_STARTERS, 'ｈａｒｄｓｈｉｐ').length, 1);
});

test('16 waiver-reason placeholder catalogue entry refused', () => {
  assert.equal(normalizeWaiverReason({ code: 'UNKNOWN', meaning: 'unknown', category: 'N/A' }), null);
  assert.equal(normalizeWaiverReason({ code: 'X1', meaning: '-', category: 'goodwill' }), null);
});

test('17 waiver-reason truncation never splits a surrogate pair', () => {
  const entry = normalizeWaiverReason({ code: 'X1', meaning: `${'x'.repeat(159)}😀tail`, category: 'goodwill' });
  assert.equal(entry.meaning.length, 159);
});

test('18 waiver-reason counting: same waiver id counted once', () => {
  const counts = waiverReasonCounts(WAIVER_REASON_STARTERS, [
    { id: 'W-1', reasonCode: 'HARDSHIP' },
    { id: 'w-1', reasonCode: 'hardship' },
  ]);
  assert.equal(counts.find((row) => row.code === 'HARDSHIP').count, 1);
});

test('19 waiver-reason getter safety: damaged waiver counted uncatalogued, never crashes', () => {
  const damaged = { get reasonCode() { throw new Error('boom'); } };
  assert.equal(waiverReasonUncataloguedCount(WAIVER_REASON_STARTERS, [damaged]), 1);
  assert.equal(
    waiverReasonCounts(WAIVER_REASON_STARTERS, [damaged]).reduce((sum, row) => sum + row.count, 0),
    0,
  );
});

test('20 waiver-reason CSV: fullwidth formula guard', () => {
  const csv = waiverReasonCsv([{ code: 'X1', meaning: '＝2+2', category: 'goodwill' }]);
  assert.ok(csv.includes("'=2+2") || csv.includes("'＝2+2"), csv);
  assert.ok(!csv.includes('\nX1,＝'), csv);
});
