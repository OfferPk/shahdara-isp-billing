// Dues kam-adaigi JS batch: underpayment warning, settlement preview
// and late-fee waiver guards. Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { underpaymentRemainingCents, underpaymentWarning, underpaymentWarningLineText } from '../underpayment-warning.js';
import { settlementPreview, settlementPreviewMonthLabel, settlementPreviewLineText, settlementPreviewMarkup } from '../partial-settlement-preview.js';
import { lateFeeWaiverOf, sanitizeWaivedLateFeeStamp, planLateFeeWaiver, restoreWaivedLateFee } from '../late-fee-waiver.js';

test('1 strict cents: hex/array refused, Urdu digits read', () => {
  assert.equal(underpaymentWarning('0x10', 5), null);
  assert.equal(underpaymentWarning([900000], 150000), null);
  assert.equal(underpaymentRemainingCents('۹۰۰۰۰۰', '۱۵۰۰۰۰'), 750000);
});
test('2 labels cleaned, blank label falls back', () => {
  assert.equal(
    underpaymentWarningLineText({ amountCents: 150000, duesCents: 300000 }, { paid: '  Paid\nnow  ', of: '   ' }),
    'Paid now PKR 1,500 of PKR 3,000 dues — PKR 1,500 still due');
});
test('3 throwing formatter falls back to default figure', () => {
  const line = underpaymentWarningLineText({ amountCents: 150000, duesCents: 300000 }, {}, () => { throw new Error('x'); });
  assert.ok(line.includes('PKR 1,500'));
});
test('4 array warning record refused', () => {
  const arr = []; arr.amountCents = 150000; arr.duesCents = 300000;
  assert.equal(underpaymentWarningLineText(arr), '');
});
test('5 preview strict cents: boolean refused, Urdu digits read', () => {
  assert.equal(settlementPreview({ bills: [{ month: '2026-10', balanceDueCents: 300000 }], targetMonth: '2026-10', amountCents: true }).lines.length, 0);
  const p = settlementPreview({ bills: [{ month: '2026-10', balanceDueCents: '۳۰۰۰۰۰' }], targetMonth: '2026-10', amountCents: '۱۵۰۰۰۰' });
  assert.equal(p.lines[0].remainingCents, 150000);
});
test('6 charge balance below amount clamps, never negative remains', () => {
  const p = settlementPreview({ bills: [], targetMonth: '2026-10', amountCents: 50000, charges: [{ label: 'Ticket charge', amountCents: 50000, balanceCents: 30000 }] });
  assert.equal(p.chargeLines[0].remainingCents, 0);
  assert.equal(p.chargeLines[0].status, 'settled');
});
test('7 exact duplicate planned charge settles once', () => {
  const charge = { label: 'Ticket charge', amountCents: 50000, balanceCents: 50000 };
  const p = settlementPreview({ bills: [], targetMonth: '2026-10', amountCents: 100000, charges: [charge, { ...charge }] });
  assert.equal(p.chargeLines.length, 1);
  assert.equal(p.leftoverCents, 50000);
});
test('8 charge label cleaned, blank label skipped', () => {
  const p = settlementPreview({ bills: [], targetMonth: '2026-10', amountCents: 100000, charges: [
    { label: '   ', amountCents: 10000, balanceCents: 10000 },
    { label: ' Manual\nbaqaya ', amountCents: 20000, balanceCents: 20000 }] });
  assert.equal(p.chargeLines.length, 1);
  assert.equal(p.chargeLines[0].label, 'Manual baqaya');
});
test('9 line text recomputes status and remaining, spoof refused', () => {
  assert.equal(
    settlementPreviewLineText({ month: '2026-10', appliedCents: 150000, balanceDueCents: 300000, remainingCents: 1, status: 'settled' }),
    'October 2026: PKR 1,500 of PKR 3,000 — PKR 1,500 remains');
});
test('10 markup drops empty lines and recomputes charge status', () => {
  assert.equal(
    settlementPreviewMarkup({ lines: [null, { month: 'bad' }], chargeLines: [{ label: 'Ticket charge', appliedCents: 10000, balanceCents: 50000, remainingCents: 1, status: 'settled' }], leftoverCents: 0 }),
    '<ul class="psp-lines"><li>Ticket charge: PKR 100 of PKR 500 — PKR 400 remains</li></ul>');
});
test('11 advance month before target is ordinary, arrears reached', () => {
  const p = settlementPreview({ bills: [
    { month: '2026-09', balanceDueCents: 100000 },
    { month: '2026-10', balanceDueCents: 100000 },
    { month: '2026-11', balanceDueCents: 100000 }],
    targetMonth: '2026-10', amountCents: 200000, advanceTargetMonth: '2026-09' });
  assert.deepEqual(p.lines.map((l) => l.month), ['2026-10', '2026-09']);
});
test('12 Urdu-digit month read as strict month', () => {
  assert.equal(settlementPreviewMonthLabel('۲۰۲۶-۱۰'), 'October 2026');
  const p = settlementPreview({ bills: [{ month: '۲۰۲۶-۱۰', balanceDueCents: 100000 }], targetMonth: '۲۰۲۶-۱۰', amountCents: 50000 });
  assert.equal(p.lines[0].month, '2026-10');
});
test('13 unsafe huge cents preview nothing', () => {
  assert.equal(settlementPreview({ bills: [{ month: '2026-10', balanceDueCents: 1e20 }], targetMonth: '2026-10', amountCents: 1e20 }).lines.length, 0);
});
test('14 waiver strict money: boolean refused, Urdu digits read', () => {
  assert.equal(lateFeeWaiverOf({ lateFeeWaived: true, waivedAmount: true, waivedLateFee: { month: '2026-10', lateFee: 1 } }), null);
  assert.equal(lateFeeWaiverOf({ lateFeeWaived: true, waivedAmount: '۱۵۰', waivedLateFee: { month: '2026-10', lateFee: '۱۵۰' } }).waivedAmount, 150);
});
test('15 waived amount must match stamp fee', () => {
  assert.equal(lateFeeWaiverOf({ lateFeeWaived: true, waivedAmount: 999, waivedLateFee: { month: '2026-10', lateFee: 150 } }), null);
});
test('16 stamp applied-at must be a real local minute', () => {
  assert.equal(sanitizeWaivedLateFeeStamp({ month: '2026-10', lateFee: 150, lateFeeAppliedAt: 'garbage' }), null);
  assert.equal(sanitizeWaivedLateFeeStamp({ month: '2026-10', lateFee: 150, lateFeeAppliedAt: '2026-02-30T09:30' }), null);
  assert.ok(sanitizeWaivedLateFeeStamp({ month: '2026-10', lateFee: 150, lateFeeAppliedAt: '2026-10-06T09:30' }));
  assert.ok(sanitizeWaivedLateFeeStamp({ month: '2026-10', lateFee: 150, lateFeeAppliedAt: '2026-10-01T00:00:00.000Z' }));
});
test('17 plan refuses array bill and bill fee mismatch', () => {
  assert.equal(planLateFeeWaiver({ bill: [], balanceDueCents: 315000, lateFeeCents: 15000, paymentAmountCents: 300000 }).reason, 'no-bill');
  assert.equal(planLateFeeWaiver({ bill: { month: '2026-10', lateFee: 999 }, balanceDueCents: 315000, lateFeeCents: 15000, paymentAmountCents: 300000 }).eligible, false);
});
test('18 zero payment never waives, even when principal is settled', () => {
  assert.equal(planLateFeeWaiver({ bill: { month: '2026-10', lateFee: 150 }, balanceDueCents: 15000, lateFeeCents: 15000, paymentAmountCents: 0 }).eligible, false);
});
const PAY = { lateFeeWaived: true, waivedAmount: 150, waivedLateFee: { month: '2026-10', lateFee: 150, lateFeeAppliedAt: '2026-10-06T09:30', lateFeeReason: 'Late' } };
test('19 restore touches first matching bill only, history guarded', () => {
  const state = { customers: [{ id: 'C-1', bills: [
    { month: '2026-10', lateFee: 0, amountHistory: 'abc' },
    { month: '2026-10', lateFee: 0, amountHistory: [] }] }] };
  const r = restoreWaivedLateFee(state, 'C-1', PAY, { changedAt: '2026-10-20T10:00' });
  assert.equal(r.restored, true);
  assert.equal(r.state.customers[0].bills[0].lateFee, 150);
  assert.equal(r.state.customers[0].bills[1].lateFee, 0);
  assert.equal(r.state.customers[0].bills[0].amountHistory.length, 1);
});
test('20 restore changed-at validated and note cleaned', () => {
  const state = { customers: [{ id: 'C-1', bills: [{ month: '2026-10', lateFee: 0, amountHistory: [] }] }] };
  const r = restoreWaivedLateFee(state, 'C-1', PAY, { changedAt: 'garbage', note: '  Restored\nnow  ' });
  const h = r.state.customers[0].bills[0].amountHistory[0];
  assert.match(h.changedAt, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
  assert.equal(h.note, 'Restored now');
});
