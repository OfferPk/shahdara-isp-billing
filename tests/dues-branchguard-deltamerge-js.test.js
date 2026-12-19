// Dues List JS next43: branch-guard + delta-merge-sync hardening pins.
// Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeBranchGuard, sanitizeBranchGuardStamp, classifyBranchGuardRestore,
  recordBranchGuardExport, createBranchGuardStamp, fingerprintState,
  computeReceiptDelta, loadBranchGuard
} from '../branch-guard.js';
import { applyDeltaMergeSections, findIncomingVoidNotices } from '../delta-merge-sync.js';

const guard = {
  version: 1, branchId: 'B1', instanceId: 'I1', lineageId: 'L1',
  createdAt: '2026-01-01T00:00:00.000Z', headSeq: 2, headStampId: '2:I1',
  headInstanceId: 'I1', headFingerprint: 'abcd1234', events: []
};
const plan = (added, conflicts = []) => ({
  ok: true,
  families: { complaints: { added, conflicts, unchanged: 0, skippedUnkeyed: 0, skippedDuplicates: 0 } }
});

test('1 stamp seq refuses boolean/hex/array and folds Urdu digits', () => {
  assert.equal(sanitizeBranchGuardStamp({ lineageId: 'L1', instanceId: 'I2', seq: true }), null);
  assert.equal(sanitizeBranchGuardStamp({ lineageId: 'L1', instanceId: 'I2', seq: '0x3' }), null);
  assert.equal(sanitizeBranchGuardStamp({ lineageId: 'L1', instanceId: 'I2', seq: [3] }), null);
  assert.equal(sanitizeBranchGuardStamp({ lineageId: 'L1', instanceId: 'I2', seq: '۳' }).seq, 3);
});

test('2 placeholder lineage or instance id is refused', () => {
  assert.equal(sanitizeBranchGuardStamp({ lineageId: 'N/A', instanceId: 'I2', seq: 3 }), null);
  assert.equal(sanitizeBranchGuardStamp({ lineageId: 'L1', instanceId: 'unknown', seq: 3 }), null);
});

test('3 ids fold trim and bidi controls', () => {
  const stamp = sanitizeBranchGuardStamp({ lineageId: ' L1\u202e ', instanceId: ' I2 ', seq: 3 });
  assert.equal(stamp.lineageId, 'L1');
  assert.equal(stamp.instanceId, 'I2');
});

test('4 uppercase fingerprint folds to lowercase', () => {
  assert.equal(
    sanitizeBranchGuardStamp({ lineageId: 'L1', instanceId: 'I2', seq: 3, fingerprint: 'ABCD1234' }).fingerprint,
    'abcd1234'
  );
});

test('5 unreadable customer count never silently adopts a foreign lineage', () => {
  for (const localCustomerCount of ['5', '۵', 'many', true, 2.5]) {
    const verdict = classifyBranchGuardRestore({
      guard, stamp: { lineageId: 'L2', instanceId: 'I9', seq: 1 }, localCustomerCount
    });
    assert.equal(verdict.blocked, true, String(localCustomerCount));
  }
  assert.equal(classifyBranchGuardRestore({
    guard, stamp: { lineageId: 'L2', instanceId: 'I9', seq: 1 }, localCustomerCount: 0
  }).status, 'adopt');
});

test('6 foreign or replayed export stamp never moves the head', () => {
  assert.equal(recordBranchGuardExport(guard, { lineageId: 'L2', instanceId: 'I9', seq: 9 }).headSeq, 2);
  assert.equal(recordBranchGuardExport(guard, { lineageId: 'L1', instanceId: 'I1', seq: 1 }).headSeq, 2);
  assert.equal(recordBranchGuardExport(guard, { lineageId: 'L1', instanceId: 'I1', seq: 3 }).headSeq, 3);
});

test('7 fingerprint survives circular state and separates NaN from null', () => {
  const circular = { a: 1 };
  circular.self = circular;
  assert.match(fingerprintState(circular), /^[0-9a-f]{8}$/);
  assert.notEqual(fingerprintState({ a: NaN }), fingerprintState({ a: null }));
  assert.notEqual(fingerprintState({ a: Infinity }), fingerprintState({ a: null }));
});

test('8 receipt amount boolean/hex is not money, Urdu digit string is', () => {
  const delta = computeReceiptDelta({ customers: [] }, {
    customers: [{
      id: 'C1',
      bills: [{ month: '2026-01', payments: [
        { id: 'P1', amount: true }, { id: 'P2', amount: '0x10' }, { id: 'P3', amount: '۵۰۰' }
      ] }]
    }]
  });
  assert.equal(delta.onlyInBackup.amount, 500);
});

test('9 string voided flag is never counted as live money', () => {
  const delta = computeReceiptDelta({ customers: [] }, {
    customers: [{ id: 'C1', bills: [{ month: '2026-01', payments: [{ id: 'P1', amount: 500, voided: 'true' }] }] }]
  });
  assert.equal(delta.onlyInBackup.amount, 0);
  assert.equal(delta.onlyInBackup.voidedCount, 1);
});

test('10 Urdu-digit bill month shares the receipt key', () => {
  const delta = computeReceiptDelta(
    { customers: [{ id: 'C1', bills: [{ month: '2026-01', payments: [{ id: 'P1', amount: 500 }] }] }] },
    { customers: [{ id: 'C1', bills: [{ month: '۲۰۲۶-۰۱', payments: [{ id: 'P1', amount: 500 }] }] }] }
  );
  assert.equal(delta.sharedDeduplicated.count, 1);
  assert.equal(delta.onlyInBackup.count, 0);
});

test('11 future guard version is refused, never downgraded', () => {
  assert.equal(sanitizeBranchGuard({ ...guard, version: 99 }), null);
  assert.equal(sanitizeBranchGuard({ ...guard, version: '1' }).lineageId, 'L1');
});

test('12 BOM-prefixed stored guard still loads', () => {
  const loaded = loadBranchGuard({ getItem: () => '\ufeff' + JSON.stringify(guard) });
  assert.equal(loaded.lineageId, 'L1');
});

test('13 invalid export date never throws', () => {
  const stamp = createBranchGuardStamp(guard, {}, 'not-a-date');
  assert.equal(stamp.seq, 3);
  assert.ok(Number.isFinite(Date.parse(stamp.exportedAt)));
});

test('14 headSeq folds Urdu digits and refuses boolean', () => {
  assert.equal(sanitizeBranchGuard({ ...guard, headSeq: '۲' }).headSeq, 2);
  assert.equal(sanitizeBranchGuard({ ...guard, headSeq: true }).headSeq, 0);
});

test('15 conflict whose incoming id differs is never applied', () => {
  const result = applyDeltaMergeSections({
    currentSections: { complaints: [{ id: 'CMP-1', note: 'local' }] },
    plan: plan([], [{
      key: 'complaints:CMP-1', family: 'complaints', id: 'CMP-1',
      local: { id: 'CMP-1' }, incoming: { id: 'CMP-2', note: 'other' }
    }]),
    resolutions: { 'complaints:CMP-1': 'incoming' }
  });
  assert.equal(result.sections.complaints[0].id, 'CMP-1');
  assert.equal(result.applied.resolvedIncoming, 0);
  assert.equal(result.applied.keptLocal, 1);
});

test('16 duplicate void entries produce one notice', () => {
  const notices = findIncomingVoidNotices(
    { voidPayments: [{ paymentId: 'P1' }, { paymentId: ' P1 ' }] },
    { customers: [{ id: 'C1', bills: [{ month: '2026-01', payments: [{ id: 'P1', amount: 500 }] }] }] }
  );
  assert.equal(notices.length, 1);
});

test('17 garbage bills/payments shapes never throw in void notices', () => {
  const notices = findIncomingVoidNotices(
    { voidPayments: [{ paymentId: 'P1' }] },
    { customers: [{ id: 'C1', bills: { x: 1 } }, { id: 'C2', bills: [{ month: '2026-01', payments: { y: 2 } }] }] }
  );
  assert.deepEqual(notices, []);
});

test('18 void notice amount boolean is not money', () => {
  const notices = findIncomingVoidNotices(
    { voidPayments: [{ paymentId: 'P1' }] },
    { customers: [{ id: 'C1', bills: [{ month: '2026-01', payments: [{ id: 'P1', amount: true }] }] }] }
  );
  assert.equal(notices[0].amount, 0);
});

test('19 apply skips placeholder-id additions', () => {
  const result = applyDeltaMergeSections({
    currentSections: { complaints: [] },
    plan: plan([{ id: 'N/A', note: 'x' }, { id: 'CMP-9', note: 'y' }])
  });
  assert.equal(result.applied.added, 1);
  assert.equal(result.sections.complaints[0].id, 'CMP-9');
});

test('20 apply folds whitespace-id additions against local records', () => {
  const result = applyDeltaMergeSections({
    currentSections: { complaints: [{ id: 'CMP-1', note: 'local' }] },
    plan: plan([{ id: ' CMP-1 ', note: 'duplicate' }])
  });
  assert.equal(result.applied.added, 0);
  assert.equal(result.sections.complaints.length, 1);
});
