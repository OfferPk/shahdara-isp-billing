/**
 * Backup Tier-1 slice 5: four more registers that used to live
 * only in localStorage now travel in the JSON backup — refund
 * records, arrears repayment plans, the callback queue and the
 * equipment recovery queue.
 *
 * Census/overlap verified before building: there is no cashback
 * register in the app (referral credits already travel), and the
 * dispatch queue is derived from tickets (which already travel)
 * plus note/order sidecars, so this slice takes the next money /
 * equipment registers with no backup section at all —
 * shahdara_refund_records_v1, shahdara_repayment_plans_v1,
 * shahdara_callback_queue_v1 and shahdara_recovery_queue_v1, each
 * sanitized by its own import-free normalizer. The refund and
 * repayment list normalizers keep duplicate ids, so core dedupes
 * by id (first copy wins; id-less plans are kept whole, their
 * upsert appends them) — a duplicated refund must never
 * double-count money handed back.
 *
 * Safe-merge contract (same as slices 1-4): adopt the backup's
 * records only when this device has none stored; identical sides
 * are silent; different real records on both sides keep the device
 * copy and raise a conflict; a backup that predates the sections
 * leaves the device records untouched. Delta-merge registration is
 * the named follow-up (family labels live in nav-language.js, the
 * content-words lane).
 * All data is synthetic.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createInitialState, createJsonBackup, previewJsonBackupMerge } from '../core.js';

const REF = new Date('2026-10-15T12:00:00+05:00');

const REGISTERS = {
  refundRecords: [{ id: 'RF-T5-1', customerId: 'cust-x', customerName: 'Tier5 Test', sourceKind: 'overpayment', sourceId: 'pay-t5-1', sourceAmountCents: 100000, amountCents: 40000, reason: 'Test refund', method: 'cash', approvalId: '', refundDate: '2026-10-09' }],
  repaymentPlans: [{ id: 'RP-T5-1', customerId: 'cust-x', arrearsBalance: 3000, agreedAt: '2026-10-05', instalments: [{ sequence: 1, dueDate: '2026-11-05', amount: 1500, paidAmount: 0 }, { sequence: 2, dueDate: '2026-12-05', amount: 1500, paidAmount: 0 }], status: 'open', closeReason: '' }],
  callbackQueue: [{ id: 'CB-T5-1', customer: 'Tier5 Test', requestedDate: '2026-10-16', requestedTime: '10:30', reason: 'Test callback', status: 'pending' }],
  recoveryQueue: [{ id: 'cust-x|ONU-T5-9', customerId: 'cust-x', customerName: 'Tier5 Test', mohalla: '', serial: 'ONU-T5-9', deviceType: 'onu', dateEnded: '2026-10-01', status: 'pending', collectedDate: null, collector: null, reason: null, visitId: null, exitReason: null }]
};
const KEYS = Object.keys(REGISTERS);
const cap = (key) => key[0].toUpperCase() + key.slice(1);

test('Tier-1 slice 5: export carries all four registers, sanitized and deduped', () => {
  const document = JSON.parse(createJsonBackup(createInitialState(), REF, REGISTERS));
  for (const key of KEYS) {
    assert.ok(document.settings[key], `${key} section emitted`);
    assert.equal(document.settings[key][0].id, REGISTERS[key][0].id);
  }

  // Duplicate ids never double-count: first copy wins for refunds
  // and plans; an id-less plan is a real record and stays.
  const dupes = JSON.parse(createJsonBackup(createInitialState(), REF, {
    refundRecords: [REGISTERS.refundRecords[0], { ...REGISTERS.refundRecords[0], amountCents: 90000 }],
    repaymentPlans: [REGISTERS.repaymentPlans[0], { ...REGISTERS.repaymentPlans[0], arrearsBalance: 9000 },
      { id: '', customerId: 'cust-y', arrearsBalance: 1000, agreedAt: null, instalments: [], status: 'open', closeReason: '' }]
  }));
  assert.equal(dupes.settings.refundRecords.length, 1, 'duplicate refund id dropped');
  assert.equal(dupes.settings.refundRecords[0].amountCents, 40000, 'first refund copy wins');
  assert.equal(dupes.settings.repaymentPlans.length, 2, 'duplicate plan id dropped, id-less plan kept');
  assert.equal(dupes.settings.repaymentPlans[0].arrearsBalance, 3000, 'first plan copy wins');

  // Half-formed records never travel.
  const dirty = JSON.parse(createJsonBackup(createInitialState(), REF, {
    refundRecords: [{ id: 'RF-bad', customerId: 'cust-x', sourceKind: 'overpayment', sourceId: 'pay-1', sourceAmountCents: 1000, amountCents: 2000, reason: 'Too much', method: 'cash', refundDate: '2026-10-09' }],
    repaymentPlans: [{ id: 'RP-bad', customerId: '', arrearsBalance: 3000 }],
    callbackQueue: [{ id: 'CB-bad', customer: 'Tier5 Test', requestedDate: '2026-10-16', requestedTime: '25:99', reason: 'Bad time' }],
    recoveryQueue: [{ customerId: 'cust-x', serial: '', deviceType: 'onu', status: 'pending' }]
  }));
  for (const key of KEYS) {
    assert.equal(dirty.settings?.[key], undefined, `half-formed ${key} emits no section`);
  }
});

test('Tier-1 slice 5: fresh device adopts all four registers', () => {
  const backupText = createJsonBackup(createInitialState(), REF, REGISTERS);
  const preview = previewJsonBackupMerge(createInitialState(), backupText, {});
  assert.deepEqual(preview.conflicts, []);
  for (const key of KEYS) {
    assert.ok(preview[key], `${key} adopted`);
    assert.equal(preview[key][0].id, REGISTERS[key][0].id);
    assert.equal(preview.counts[`${key}Restored`], 1, `${key} counted as restored`);
  }
});

test('Tier-1 slice 5: different records on both sides keep the device copy and conflict', () => {
  const backupText = createJsonBackup(createInitialState(), REF, REGISTERS);
  const emitted = JSON.parse(backupText).settings;
  const options = {};
  for (const key of KEYS) {
    options[`current${cap(key)}`] = [{ ...emitted[key][0], id: `${emitted[key][0].id}-LOCAL` }];
    options[`current${cap(key)}Stored`] = true;
  }
  const preview = previewJsonBackupMerge(createInitialState(), backupText, options);
  for (const key of KEYS) {
    assert.equal(preview[key], null, `${key} not overwritten`);
  }
  assert.equal(preview.conflicts.length, KEYS.length, 'one conflict per register');
});

test('Tier-1 slice 5: identical sides are silent; an old backup leaves device records untouched', () => {
  const backupText = createJsonBackup(createInitialState(), REF, REGISTERS);
  const emitted = JSON.parse(backupText).settings;
  const same = {};
  for (const key of KEYS) {
    same[`current${cap(key)}`] = emitted[key];
    same[`current${cap(key)}Stored`] = true;
  }
  const previewSame = previewJsonBackupMerge(createInitialState(), backupText, same);
  assert.deepEqual(previewSame.conflicts, [], 'identical registers raise no conflict');
  for (const key of KEYS) assert.equal(previewSame[key], null, `${key} needs no restore`);

  const oldBackup = createJsonBackup(createInitialState(), REF, {});
  const previewOld = previewJsonBackupMerge(createInitialState(), oldBackup, same);
  assert.deepEqual(previewOld.conflicts, [], 'pre-slice-5 backup raises no conflict');
  for (const key of KEYS) assert.equal(previewOld[key], null, `${key} untouched by old backup`);
});

test('Tier-1 slice 5 wiring: app.js exports, snapshots and saves every register', () => {
  const appSource = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  const wiring = {
    refundRecords: ['loadRefunds()', 'saveRefunds(pendingBackupPreview.refundRecords)', 'REFUND_KEY'],
    repaymentPlans: ['loadRepaymentPlans()', 'saveRepaymentPlans(pendingBackupPreview.repaymentPlans)', 'REPAYMENT_PLAN_KEY'],
    callbackQueue: ['loadCallbacks()', 'saveCallbacks(pendingBackupPreview.callbackQueue)', 'CALLBACK_QUEUE_KEY'],
    recoveryQueue: ['loadRecoveryQueue()', 'saveRecoveryQueue(pendingBackupPreview.recoveryQueue)', 'RECOVERY_QUEUE_KEY']
  };
  for (const [key, needles] of Object.entries(wiring)) {
    for (const needle of needles) {
      assert.ok(appSource.includes(needle), `${key} wiring present: ${needle}`);
    }
    assert.ok(appSource.includes(`current${cap(key)}Stored`), `${key} stored-flag snapshot present`);
  }
});
