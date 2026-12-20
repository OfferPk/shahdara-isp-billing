// Installation gate/pending/dark-fiber JS re-audit batch — 20 counted
// fixes. Pattern-fake data only; no real customer data.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildInstallationGate, buildGateReviewRecord, renderInstallGateRows,
} from '../installation-completion-gate.js';
import {
  validPendingDate, isActivationCompleted, enquiryStepDate,
  buildPendingInstallationRow, pendingInstallationSummaryText,
  pendingInstallationHtml, pendingInstallationCsv,
} from '../pending-installations.js';
import {
  formatHistoryWhen, buildCableCoreView, renderCoreCell,
  renderCableCard, spareCoresOf, nextFeederCableId, assignBoxToCore,
} from '../dark-fiber-finder.js';

const feeStatus = (cust, src = {}) =>
  buildInstallationGate(cust, src).checks.find((c) => c.key === 'feeKist').status;
const dropStatus = (cust, src = {}) =>
  buildInstallationGate(cust, src).checks.find((c) => c.key === 'dropCable').status;

test('gate: Urdu/fullwidth digit fee is a recorded fee', () => {
  assert.equal(feeStatus({ connectionFee: '۸۰۰۰' }), 'pass');
  assert.equal(feeStatus({ connectionFee: '８０００' }), 'pass');
});

test('gate: grouped and Arabic-separator fee is one amount', () => {
  assert.equal(feeStatus({ connectionFee: '8,000' }), 'pass');
  assert.equal(feeStatus({ connectionFee: '٨٬٠٠٠٫٥٠' }), 'pass');
  assert.equal(feeStatus({ connectionFee: '8,00,0' }), 'fail');
});

test('gate: movement note with fullwidth request id still matches', () => {
  assert.equal(dropStatus({ name: 'Fake Alpha' }, {
    installRequest: { id: 'IR-10' },
    movements: [{ itemId: 'fiber-2core', kind: 'out', qty: 50, note: 'Installation ＩＲ-１０ — cable' }],
  }), 'pass');
});

test('gate: movement customer name matches across space/case', () => {
  assert.equal(dropStatus({ name: 'Fake Alpha' }, {
    movements: [{ itemId: 'fiber-2core', kind: 'out', qty: 50, note: 'Installation drop', customerName: '  fake   ALPHA ' }],
  }), 'pass');
});

test('gate: review record drops forged check keys', () => {
  assert.deepEqual(buildGateReviewRecord({ checks: [
    { key: 'signal', status: 'fail' },
    { key: 'evil', status: 'fail' },
    { key: '__proto__', status: 'warn' },
  ] }, '2026-12-20T00:00:00Z'),
  { at: '2026-12-20T00:00:00Z', failedChecks: ['signal'], warnedChecks: [] });
});

test('gate: review record rejects an impossible calendar day', () => {
  const rec = buildGateReviewRecord(
    { checks: [{ key: 'signal', status: 'fail' }] }, '2026-02-31T00:00:00Z');
  assert.notEqual(rec.at, '2026-02-31T00:00:00Z');
});

test('gate: rendered rows drop duplicate and unknown keys', () => {
  const html = renderInstallGateRows({ checks: [
    { key: 'signal', status: 'fail', label: 'S1', detail: 'd' },
    { key: 'signal', status: 'pass', label: 'S2', detail: 'd' },
    { key: 'evil', status: 'fail', label: 'EVIL', detail: 'd' },
  ] });
  assert.ok(html.includes('S1') && !html.includes('S2') && !html.includes('EVIL'));
});

test('pending: Urdu/fullwidth digit dates fold to the same day', () => {
  assert.equal(validPendingDate('۲۰۲۶-۱۲-۲۰'), '2026-12-20');
  assert.equal(validPendingDate('２０２６-１２-２０'), '2026-12-20');
});

test('pending: CSV guards fullwidth formula starts', () => {
  const csv = pendingInstallationCsv([{ customerId: 'C1', customerName: '＝2+2' }]);
  assert.ok(csv.includes("'＝2+2") || csv.includes("'=2+2"));
});

test('pending: counts are strict (blank/hex unknown, fullwidth folds)', () => {
  const row = buildPendingInstallationRow(
    { customerId: 'C1', checklist: { total: '0x10', done: ' ', progressPercent: '５０' } },
    '2026-12-20');
  assert.equal(row.stepsTotal, null);
  assert.equal(row.stepsDone, null);
  assert.equal(row.progressPercent, 50);
});

test('pending: duplicated activation step counts when any copy is ticked', () => {
  assert.equal(isActivationCompleted({ checklist: { steps: [
    { stepId: 'activation', completed: false },
    { stepId: 'activation', completed: true },
  ] } }), true);
});

test('pending: duplicated enquiry steps use the earliest real date', () => {
  assert.equal(enquiryStepDate({ checklist: { steps: [
    { stepId: 'enquiry', date: 'bad' },
    { stepId: 'enquiry', date: '2026-12-02' },
    { stepId: 'enquiry', date: '2026-12-01' },
  ] } }), '2026-12-01');
});

test('pending: forged queue fields never reach summary/HTML', () => {
  const queue = [{ customerId: 'C1', customerName: 'Fake', promisedOverdue: 'false', daysWaiting: '9', stepsDone: 'x', stepsTotal: {} }];
  assert.ok(!pendingInstallationSummaryText(queue).includes('passed'));
  assert.ok(!pendingInstallationHtml(queue).includes('x of'));
});

test('pending: blank-id row has no Mark button; bidi stripped from name', () => {
  assert.ok(!pendingInstallationHtml([{ customerId: '', customerName: 'unknown' }]).includes('Mark activated'));
  const row = buildPendingInstallationRow(
    { customerId: 'C9', customerName: 'Fake\u202EAlpha', checklist: {} }, '2026-12-20');
  assert.ok(!row.customerName.includes('\u202E'));
});

test('dark-fiber: history time never renders the epoch for non-strings', () => {
  assert.equal(formatHistoryWhen(null), '');
  assert.equal(formatHistoryWhen(0), '');
  assert.equal(formatHistoryWhen(true), '');
});

test('dark-fiber: view drops duplicate and out-of-range cores', () => {
  const view = buildCableCoreView({ cableId: 'FC-101', coreCount: 6, cores: [
    { n: 1, status: 'spare' }, { n: 1, status: 'lit', boxId: 'B1' },
    { n: 99, status: 'spare' }, { n: 0, status: 'damaged' }, { n: 2, status: 'spare' },
  ] }, []);
  assert.equal(view.cores.length, 2);
  assert.equal(view.spareCount, 2);
  assert.ok(!view.spares.includes(''));
});

test('dark-fiber: core cell renders a forged core without crashing', () => {
  const html = renderCoreCell(null, { n: 1, status: 'lit', boxId: 'B1' });
  assert.ok(html.includes('B1'));
});

test('dark-fiber: cable card recomputes forged counts, tolerates no cores', () => {
  const html = renderCableCard({
    cableId: 'FC-101', coreCount: -5, litCount: -1, damagedCount: 'x',
    spareCount: 999, cores: null, history: null,
  });
  assert.ok(!html.includes('🔴 -1') && !html.includes('999'));
});

test('dark-fiber: spare cores are deduped, in range, and copies', () => {
  const cable = { cores: [
    { n: 2, status: 'spare' }, { n: 2, status: 'spare' },
    { n: 99, status: 'spare' }, { n: 1, status: 'spare' },
  ] };
  const spares = spareCoresOf(cable);
  assert.deepEqual(spares.map((c) => c.n), [1, 2]);
  spares[0].status = 'lit';
  assert.equal(cable.cores[3].status, 'spare');
});

test('dark-fiber: id exhaustion and overlong box id are refused', () => {
  assert.equal(nextFeederCableId([{ cableId: 'FC-999999999' }]), '');
  assert.equal(assignBoxToCore(
    [{ cableId: 'FC-101', coreCount: 6, cores: [], history: [] }],
    'FC-101', 1, 'B'.repeat(65)).ok, false);
});
