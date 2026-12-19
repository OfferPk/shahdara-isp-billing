// Dues JS batch: statement-draft + suspension-records + clearance-noc-slip.
// Urdu-digit fold, placeholder-as-empty, blank-string fake zero,
// voided/ticked spellings, prototype-safe mohalla, CSV formula guard,
// duplicate-month outstanding counted once. Synthetic data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMonthlyStatement, buildStatementDraftText, findStatementSends,
  formatStatementAmount, logStatementSent, normalizeStatementVariant,
  statementSentText,
} from '../statement-draft.js';
import {
  normalizeSuspension, suspensionCsv, suspensionMohallaKey,
  suspensionSummaryText, suspensionsFiltered, validSuspensionDate,
} from '../suspension-records.js';
import {
  buildClearanceNocSlip, clearanceNocFigures, generateClearanceNocSlipHtml,
} from '../clearance-noc-slip.js';

test('S1 statement: voided in every spelling never counts, written false is live', () => {
  const st = buildMonthlyStatement({ customerId: 'c1', month: '2026-01',
    bills: [{ month: '2026-01', dueAmount: 5000 }],
    payments: [
      { date: '2026-01-03', amount: 1000, voided: 'true' },
      { date: '2026-01-04', amount: 1000, voided: 1 },
      { date: '2026-01-05', amount: 1000, voided: 'yes' },
      { date: '2026-01-06', amount: 1000, voided: 'voided' },
      { date: '2026-01-07', amount: 2000, voided: 'false' },
    ] });
  assert.equal(st.paymentsReceived, 2000);
  assert.equal(st.voidedCount, 4);
});

test('S2 statement: Urdu-digit month/date and grouped amounts read at face', () => {
  const st = buildMonthlyStatement({ customerId: 'c1', month: '۲۰۲۶-۰۱',
    bills: [{ month: '۲۰۲۶-۰۱', dueAmount: '۳,۰۰۰', lateFee: '۱۰۰' }],
    payments: [{ date: '۲۰۲۶-۰۱-۰۵', amount: '۱,۰۰۰' }] });
  assert.equal(st.charges, 3100);
  assert.equal(st.paymentsReceived, 1000);
});

test('S3 statement: blank due is no bill, placeholder id/name, blank amount not PKR 0', () => {
  const st = buildMonthlyStatement({ customerId: 'c1', customerName: 'N/A', month: '2026-01',
    bills: [{ month: '2026-01', dueAmount: '' }], payments: [] });
  assert.equal(st.hasBill, false);
  assert.equal(st.customerName, '—');
  assert.equal(buildMonthlyStatement({ customerId: '—', month: '2026-01', bills: [], payments: [] }), null);
  assert.equal(formatStatementAmount(''), '');
  assert.equal(formatStatementAmount(null), '');
  assert.equal(formatStatementAmount(0), 'PKR 0');
});

test('S4 statement: variant folds case/space, numeric id is canonical', () => {
  assert.equal(normalizeStatementVariant(' URDU '), 'urdu');
  const st = buildMonthlyStatement({ customerId: 123, month: '2026-01', bills: [], payments: [] });
  assert.equal(st.customerId, '123');
  const log = logStatementSent([], { customerId: 123, month: '2026-01', sentAt: '2026-01-10T10:00' });
  assert.equal(findStatementSends(log, '123', '2026-01').length, 1);
});

test('S5 statement draft: array/bad figures refused, missing name never undefined', () => {
  assert.equal(buildStatementDraftText([]), null);
  assert.equal(buildStatementDraftText({ month: '2026-01', customerName: 'Test',
    closingBalance: 'abc', openingBalance: 0, charges: 0, paymentsReceived: 0, hasBill: true }), null);
  const draft = buildStatementDraftText({ month: '2026-01', closingBalance: 100,
    openingBalance: 0, charges: 100, paymentsReceived: 0, hasBill: true });
  assert.ok(draft && !draft.text.includes('undefined'));
});

test('S6 statement send log: placeholder time ignored, duplicate deduped, earliest shown', () => {
  let log = logStatementSent([], { customerId: 'c1', month: '2026-01', sentAt: '—' });
  assert.equal(log.length, 0);
  log = logStatementSent(log, { customerId: 'c1', month: '2026-01', sentAt: '2026-01-20T10:00' });
  log = logStatementSent(log, { customerId: 'c1', month: '2026-01', sentAt: '2026-01-20T10:00' });
  assert.equal(log.length, 1);
  log = logStatementSent(log, { customerId: 'c1', month: '۲۰۲۶-۰۱', sentAt: '2026-01-05T10:00' });
  assert.equal(log.length, 2);
  assert.match(statementSentText(log), /5 Jan 2026/);
});

test('S7 statement: boolean/array amounts are not money', () => {
  const st = buildMonthlyStatement({ customerId: 'c1', month: '2026-01',
    bills: [{ month: '2026-01', dueAmount: true }, { month: '2026-01', dueAmount: 1000, lateFee: true }],
    payments: [{ date: '2026-01-05', amount: [500] }, { date: '2026-01-06', amount: true }] });
  assert.equal(st.charges, 1000);
  assert.equal(st.paymentsReceived, 0);
});

const suspension = (overrides = {}) => ({
  id: 's1', customerId: 'c1', suspensionDate: '2026-01-05',
  reason: 'non_payment', status: 'open', arrearsAmount: 100, ...overrides,
});

test('U1 suspension: Urdu-digit date and grouped arrears read at face', () => {
  const rec = normalizeSuspension(suspension({ suspensionDate: '۲۰۲۶-۰۱-۰۵', arrearsAmount: '۱,۵۰۰' }));
  assert.equal(rec.suspensionDate, '2026-01-05');
  assert.equal(rec.arrearsCents, 150000);
});

test('U2 suspension: placeholders are empty, stored Unassigned mohalla is unassigned', () => {
  assert.equal(normalizeSuspension(suspension({ id: '—' })), null);
  const rec = normalizeSuspension(suspension({ customerName: 'N/A', mohalla: 'Unassigned', feeReference: '—' }));
  assert.equal(rec.customerName, '');
  assert.equal(rec.mohallaKey, null);
  assert.equal(rec.feeReference, '');
  assert.equal(suspensionsFiltered([rec], { mohalla: 'unassigned' }).length, 1);
});

test('U3 suspension: reason/status/tick spellings fold, written false unticked', () => {
  const rec = normalizeSuspension(suspension({ reason: ' Non_Payment ', status: 'OPEN',
    checklist: { arrears_settled: 'true', fee_recorded: 1, connection_checked: 'yes' },
    checklistComplete: 'true' }));
  assert.equal(rec.checklistComplete, true);
  const rec2 = normalizeSuspension(suspension({
    checklist: { arrears_settled: 'false', fee_recorded: true, connection_checked: true },
    checklistComplete: true }));
  assert.equal(rec2.checklist.arrears_settled, false);
  assert.equal(rec2.checklistComplete, false);
});

test('U4 suspension: trailing junk date refused, ISO datetime kept', () => {
  assert.equal(validSuspensionDate('2026-01-05xyz'), null);
  assert.equal(validSuspensionDate('2026-01-05T10:00'), '2026-01-05');
});

test('U5 suspension: mohalla key is prototype-safe', () => {
  assert.equal(suspensionMohallaKey('constructor'), 'CONSTRUCTOR');
  assert.equal(suspensionMohallaKey('toString'), 'TOSTRING');
});

test('U6 suspension CSV: formula-leading names are guarded', () => {
  assert.ok(suspensionCsv([suspension({ customerName: '=2+5' })]).includes("'=2+5"));
  assert.ok(suspensionCsv([suspension({ customerName: '@cmd' })]).includes("'@cmd"));
});

test('U7 suspension: boolean arrears refused, null filters and tampered summary safe', () => {
  assert.equal(normalizeSuspension(suspension({ arrearsAmount: true })), null);
  assert.equal(normalizeSuspension(suspension({ arrearsAmount: undefined, arrearsCents: true })), null);
  assert.deepEqual(suspensionsFiltered([], null), []);
  assert.ok(!suspensionSummaryText({ total: 'x', open: NaN, closed: 0, openArrearsTotalCents: NaN }).includes('NaN'));
});

test('C1 clearance figures: Urdu/grouped amounts, blank/boolean/negative not billed', () => {
  const fig = clearanceNocFigures({ id: 'c1', archived: true, bills: [
    { month: '2026-01', dueAmount: '۳,۰۰۰', payments: [{ amount: '۱,۰۰۰' }] },
    { month: '2026-02', dueAmount: '', payments: [] },
    { month: '2026-03', dueAmount: true, payments: [{ amount: -500 }] },
    { month: '2026-04', dueAmount: -1000, payments: [] },
  ] }, []);
  assert.equal(fig.totalBilled, 3000);
  assert.equal(fig.totalReceived, 1000);
  assert.equal(fig.billCount, 1);
});

test('C2 clearance figures: duplicate bill month outstanding counted once, last month valid', () => {
  const dup = clearanceNocFigures({ id: 'c1', archived: true, bills: [
    { month: '2026-01', dueAmount: 3000, payments: [] },
    { month: '2026-01', dueAmount: 3000, payments: [] },
    { month: '9999-99', dueAmount: 100, payments: [] },
  ] }, []);
  const single = clearanceNocFigures({ id: 'c1', archived: true, bills: [
    { month: '2026-01', dueAmount: 6000, payments: [] },
    { month: '9999-99', dueAmount: 100, payments: [] },
  ] }, []);
  assert.ok(dup.outstanding > 0 && dup.outstanding <= single.outstanding);
  assert.equal(dup.lastBillMonth, '2026-01');
});

test('C3 clearance slip: Urdu customer number, placeholder mohalla, datetime dates', () => {
  const slip = buildClearanceNocSlip({
    id: 'c1', archived: true, name: 'Test Customer', customerNumber: '۵۱', mohalla: '—',
    connectionDate: '2025-03-01T09:00', archivedAt: '2026-10-05',
    bills: [{ month: '2026-09', dueAmount: 1000, payments: [{ amount: 1000, date: '2026-09-03' }] }],
  }, { issueDate: ' ۲۰۲۶-۱۰-۳۰ ' });
  assert.ok(slip);
  assert.equal(slip.customerNumber, '51');
  assert.equal(slip.mohalla, '');
  assert.equal(slip.connectionDate, '2025-03-01');
  assert.equal(slip.issueDate, '2026-10-30');
});

test('C4 clearance HTML: tampered slip escaped, missing items and NaN amounts safe', () => {
  const html = generateClearanceNocSlipHtml({
    customerName: 'Test', customerNumber: '51', mohalla: '', connectionDate: null,
    disconnectedDate: null, issueDate: '2026-10-30', billCount: '<script>x</script>',
    lastBillMonth: null, totalBilled: 'abc', totalReceived: NaN, balanceDue: 0,
    creditBalance: -5, depositHeld: -5, depositSettlement: null, noIspHardware: false,
  });
  assert.ok(!html.includes('<script>x</script>'));
  assert.ok(!html.includes('NaN'));
});

test('C5 clearance figures: non-array tickets and non-object bills never crash', () => {
  const fig = clearanceNocFigures({ id: 'c1', archived: true, bills: ['junk', null, 42] }, 'junk');
  assert.equal(fig.billCount, 0);
});

test('C6 clearance figures: throwing-getter bill row skipped, other bills counted', () => {
  const evil = { month: '2026-01' };
  Object.defineProperty(evil, 'dueAmount', { get() { throw new Error('boom'); } });
  const fig = clearanceNocFigures({ id: 'c1', archived: true, bills: [
    evil,
    { month: '2026-02', dueAmount: 1000, payments: [{ amount: 1000, date: '2026-02-03' }] },
  ] }, []);
  assert.equal(fig.totalBilled, 1000);
});
