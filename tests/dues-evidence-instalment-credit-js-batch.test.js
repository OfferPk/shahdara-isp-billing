import test from 'node:test';
import assert from 'node:assert/strict';

import {
  validEvidenceDate,
  normalizeDisputeEvidence,
  normalizeDisputeEvidenceList,
  recordDisputeEvidence,
  findDisputeEvidence,
  evidenceForCase,
  evidenceForType,
  evidenceForCases,
  buildDisputeEvidenceSummary,
  disputeEvidenceNoteText,
  disputeEvidenceCsv,
} from '../dispute-evidence.js';
import {
  normalizeInstalmentDefault,
  normalizeInstalmentDefaultList,
  findInstalmentDefault,
  markInstalmentPaidLate,
  instalmentDefaultsForSchedule,
  instalmentDefaultText,
  instalmentDefaultHtml,
  instalmentDefaultCsv,
} from '../instalment-default.js';
import {
  calculateCreditBalances,
  creditBalancesCountText,
  renderDashboardCreditBalances,
} from '../dashboard-credit-balances.js';

const de = { id: 'DE-1', caseRef: 'CASE-7', evidenceType: 'receipt', reference: 'R-101', dateChecked: '2026-11-03', finding: 'Receipt matches.' };
const idn = { id: 'ID-1', scheduleRef: 'SCH-1', customer: 'Ahmed', dueDate: '2026-10-05', amountMissed: 1500, dateNoted: '2026-10-06', nextStep: 'Visit.' };
const entry = (cid, amt = 500) => [{ id: 'cr-1', customerId: cid, source: 'overpayment', sourcePaymentId: 'pay-1', amount: amt, date: '2026-11-02' }];

test('evidence: Urdu-digit date honoured, year 0000 refused', () => {
  assert.equal(normalizeDisputeEvidence({ ...de, dateChecked: '۲۰۲۶-۱۱-۰۳' })?.dateChecked, '2026-11-03');
  assert.equal(validEvidenceDate('0000-01-01'), false);
});

test('evidence: type variants read as the one type', () => {
  assert.equal(normalizeDisputeEvidence({ ...de, evidenceType: 'Receipt' })?.evidenceType, 'receipt');
  assert.equal(normalizeDisputeEvidence({ ...de, evidenceType: 'LEDGER ENTRY' })?.evidenceType, 'ledger_entry');
  assert.equal(evidenceForType([de], 'RECEIPT').length, 1);
});

test('evidence: numeric id, case reference, and reference from an import are the same note', () => {
  const note = normalizeDisputeEvidence({ ...de, id: 7, caseRef: 70, reference: 101 });
  assert.equal(note?.id, '7');
  assert.equal(note?.caseRef, '70');
  assert.equal(note?.reference, '101');
  assert.equal(findDisputeEvidence([note], 7)?.id, '7');
});

test('evidence: placeholder id, case, or reference is refused; placeholder finding reads as none', () => {
  assert.equal(normalizeDisputeEvidence({ ...de, id: '-' }), null);
  assert.equal(normalizeDisputeEvidence({ ...de, caseRef: '—' }), null);
  assert.equal(normalizeDisputeEvidence({ ...de, reference: 'n/a' }), null);
  assert.ok(disputeEvidenceNoteText({ ...de, finding: '-' }).endsWith('No finding noted.'));
});

test('evidence: duplicate id variants never double-count', () => {
  assert.equal(normalizeDisputeEvidenceList([de, { ...de, id: 'de-1' }, { ...de, id: 'DE-۱' }]).length, 1);
  assert.equal(recordDisputeEvidence([de], { ...de, id: 'DE-1\u200B' }), null);
});

test('evidence: case-reference variants are one case, and a repeated reference is one group', () => {
  assert.equal(evidenceForCase([de], 'case-7').length, 1);
  assert.equal(buildDisputeEvidenceSummary([de, { ...de, id: 'DE-2', caseRef: 'case-۷' }]).cases, 1);
  assert.equal(evidenceForCases([de], ['CASE-7', 'case-7']).length, 1);
});

test('evidence: CSV formula and carriage-return forge are neutralised, note text stays one line', () => {
  const csv = disputeEvidenceCsv([{ ...de, finding: '=2+2', reference: 'R\rFORGED' }]);
  assert.ok(csv.includes("'=2+2"));
  assert.equal(csv.includes('\rFORGED'), false);
  const txt = disputeEvidenceNoteText({ ...de, finding: 'ok\nCase CASE-9 — fake\u202E' });
  assert.equal(txt.includes('\n'), false);
  assert.equal(txt.includes('\u202E'), false);
});

test('instalment default: amount is plain money only — Urdu/grouped in, bool/hex/array/sub-paisa out', () => {
  assert.equal(normalizeInstalmentDefault({ ...idn, amountMissed: '۱۵۰۰' })?.amountMissed, 1500);
  assert.equal(normalizeInstalmentDefault({ ...idn, amountMissed: '1,500.50' })?.amountMissed, 1500.5);
  assert.equal(normalizeInstalmentDefault({ ...idn, amountMissed: true }), null);
  assert.equal(normalizeInstalmentDefault({ ...idn, amountMissed: '0x10' }), null);
  assert.equal(normalizeInstalmentDefault({ ...idn, amountMissed: [500] }), null);
  assert.equal(normalizeInstalmentDefault({ ...idn, amountMissed: 0.001 }), null);
  assert.equal(normalizeInstalmentDefault({ ...idn, amountMissed: '1e3' }), null);
});

test('instalment default: Urdu-digit dates honoured, year 0000 refused', () => {
  assert.equal(normalizeInstalmentDefault({ ...idn, dueDate: '۲۰۲۶-۱۰-۰۵' })?.dueDate, '2026-10-05');
  assert.equal(normalizeInstalmentDefault({ ...idn, dueDate: '0000-10-05' }), null);
  assert.equal(markInstalmentPaidLate([idn], 'ID-1', '۲۰۲۶-۱۰-۲۰')[0].status, 'paid late');
});

test('instalment default: numeric identity reads, placeholder identity refused, placeholder customer cleaned', () => {
  assert.equal(normalizeInstalmentDefault({ ...idn, id: 9, scheduleRef: 3 })?.id, '9');
  assert.equal(normalizeInstalmentDefault({ ...idn, scheduleRef: '-' }), null);
  assert.equal(normalizeInstalmentDefault({ ...idn, nextStep: '—' }), null);
  assert.equal(normalizeInstalmentDefault({ ...idn, customer: 'n/a' })?.customer, '');
});

test('instalment default: duplicate and schedule variants are the same note', () => {
  assert.equal(normalizeInstalmentDefaultList([idn, { ...idn, id: 'id-۱' }]).length, 1);
  assert.equal(instalmentDefaultsForSchedule([idn], 'sch-۱').length, 1);
  assert.equal(findInstalmentDefault([idn], 'id-1')?.id, 'ID-1');
});

test('instalment default: a paid date before the due date never closes the default', () => {
  assert.equal(markInstalmentPaidLate([idn], 'ID-1', '2026-10-01')[0].status, 'open');
  assert.equal(normalizeInstalmentDefault({ ...idn, paidDate: '2026-10-01' })?.status, 'open');
});

test('instalment default: junk note text and HTML never print undefined', () => {
  assert.equal(instalmentDefaultText({ scheduleRef: {}, amountMissed: 'x' }), 'No instalment default note.');
  assert.equal(instalmentDefaultText(idn).includes('undefined'), false);
  assert.equal(instalmentDefaultHtml(null), '<p>No instalment default note.</p>');
  assert.equal(instalmentDefaultHtml({}).includes('undefined'), false);
});

test('instalment default: CSV formula and carriage-return forge are neutralised, text stays one line', () => {
  const csv = instalmentDefaultCsv([{ ...idn, nextStep: '=2+2', customer: 'A\rFORGED' }]);
  assert.ok(csv.includes("'=2+2"));
  assert.equal(csv.includes('\rFORGED'), false);
  const txt = instalmentDefaultText({ ...idn, nextStep: 'ok\nFake line‮' });
  assert.equal(txt.includes('\n'), false);
  assert.equal(txt.includes('\u202E'), false);
});

test('credit balances: numeric and Urdu-digit customer ids still match their credit', () => {
  assert.equal(calculateCreditBalances({ customers: [{ id: 7 }] }, entry('7'), []).amountCents, 50000);
  assert.equal(calculateCreditBalances({ customers: [{ id: 'CUST-۷' }] }, entry('CUST-7'), []).count, 1);
});

test('credit balances: archived variants exclude, the word false does not, deleted excludes', () => {
  assert.equal(calculateCreditBalances({ customers: [{ id: 'c1', archived: 'false' }] }, entry('c1'), []).count, 1);
  assert.equal(calculateCreditBalances({ customers: [{ id: 'c1', archived: 'yes' }] }, entry('c1'), []).count, 0);
  assert.equal(calculateCreditBalances({ customers: [{ id: 'c1', deleted: true }] }, entry('c1'), []).count, 0);
});

test('credit balances: junk state reads as zero, never a crash', () => {
  assert.equal(calculateCreditBalances({ customers: {} }, entry('c1'), []).count, 0);
  assert.equal(calculateCreditBalances(null, null, null).amountCents, 0);
  assert.equal(calculateCreditBalances({ customers: 'abc' }, entry('c1'), []).count, 0);
});

test('credit balances: an archived duplicate row wins over an active duplicate', () => {
  assert.equal(
    calculateCreditBalances({ customers: [{ id: 'c1' }, { id: 'c1', archived: true }] }, entry('c1'), []).count,
    0,
  );
});

test('credit balances: count line cleans junk counts', () => {
  assert.ok(creditBalancesCountText({ count: '۲' }).includes('2'));
  assert.equal(creditBalancesCountText({ count: NaN }).includes('NaN'), false);
  assert.equal(creditBalancesCountText({ count: 2.5 }).includes('2.5'), false);
  assert.equal(creditBalancesCountText({ count: -3 }).includes('-3'), false);
});

test('credit balances: render cleans a junk summary to PKR 0 with the empty state showing', () => {
  const els = {};
  const doc = { getElementById: (i) => (els[i] ??= { textContent: '', hidden: false, closest: () => null }) };
  renderDashboardCreditBalances(doc, { amountCents: NaN, count: 'x' });
  assert.equal(els.crbCreditTotal.textContent, 'PKR 0');
  assert.equal(els.crbCreditEmpty.hidden, false);
  renderDashboardCreditBalances(doc, { amountCents: -50000, count: -1 });
  assert.equal(els.crbCreditTotal.textContent, 'PKR 0');
  assert.equal(els.crbCreditEmpty.hidden, false);
});
