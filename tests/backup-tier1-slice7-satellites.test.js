/**
 * Backup Tier-1 slice 7: the three satellite registers named as
 * the slice-6 follow-up now travel in the JSON backup — bank
 * deposit slips, security-deposit top-ups and service-promise
 * delivery checks.
 *
 * Census/overlap verified before building, by storage key:
 * cashReconciliations (slice 2) carries the month-end deposited
 * figure but no slip-level proof, and bankCredits (slice 1) is a
 * different register, so shahdara_deposit_slips_v1 had no backup
 * section at all. depositRegister (slice 6) holds the deposit
 * balance and depositNotes (slice 6) the signed adjustments, but
 * the top-up increase history (shahdara_deposit_topups_v1) did
 * not travel — its module header fences it from rewriting the
 * register itself. promiseTracker (slice 6) holds the commitment,
 * while the delivery verification
 * (shahdara_promise_delivery_checks_v1) stayed on the device.
 * All three modules are import-free, so core imports their real
 * normalizers directly — no mirror sanitizer needed. Duplicate
 * verdicts are each normalizer's own: slips and top-ups dedupe
 * by id first-copy; delivery checks dedupe by id and by promise
 * reference (case-insensitive) first-copy, so one promise can
 * never gain a second check through a restore.
 *
 * Safe-merge contract (same as slices 1-6): adopt the backup's
 * records only when this device has none stored; identical sides
 * are silent; different real records on both sides keep the
 * device copy and raise a conflict; a backup that predates the
 * sections (field absent — the legacy shape) leaves the device
 * records untouched, and so does a present-but-malformed
 * section: malformed is never adopted and never overwrites.
 * Delta-merge registration is the named follow-up (family labels
 * live in nav-language.js, the content-words lane).
 * All data is synthetic.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createInitialState, createJsonBackup, previewJsonBackupMerge } from '../core.js';
import { computeBackupChecksum } from '../backup-health.js';

const REF = new Date('2026-10-15T12:00:00+05:00');

const REGISTERS = {
  depositSlips: [{ id: 'DS-T7-1', date: '2026-10-11', month: '2026-10', amountCents: 150000, slipNumber: 'SLIP-T7-1', collector: 'Tier7 Collector', coveredDates: ['2026-10-09', '2026-10-10'], bank: 'Test Bank', reuseExplanation: '' }],
  depositTopUps: [{ id: 'TU-T7-1', depositRef: 'DEP-T7-1', customer: 'Tier7 Test', amountAddedCents: 100000, date: '2026-10-03', reason: 'Package change', source: 'cash' }],
  promiseDeliveryChecks: [{ id: 'PDC-T7-1', promiseRef: 'PT-T7-1', customer: 'Tier7 Test', promiseDate: '2026-10-17', promised: 'Visit on Friday', delivered: 'Visited on Friday', deliveredDate: '2026-10-17', outcome: 'met', note: 'Tier7 check', followups: [] }]
};
const KEYS = Object.keys(REGISTERS);
const cap = (key) => key[0].toUpperCase() + key.slice(1);

test('Tier-1 slice 7: export carries all three satellite registers, sanitized and deduped', () => {
  const document = JSON.parse(createJsonBackup(createInitialState(), REF, REGISTERS));
  for (const key of KEYS) {
    assert.ok(document.settings[key], `${key} section emitted`);
    assert.equal(document.settings[key][0].id, REGISTERS[key][0].id);
  }

  // Duplicate ids never double-count: first copy wins in all
  // three normalizers. A second delivery check for the same
  // promise reference (even differently cased, even under a new
  // id) is refused by the normalizer's own one-check fence.
  const dupes = JSON.parse(createJsonBackup(createInitialState(), REF, {
    depositSlips: [REGISTERS.depositSlips[0], { ...REGISTERS.depositSlips[0], amountCents: 900000 }],
    depositTopUps: [REGISTERS.depositTopUps[0], { ...REGISTERS.depositTopUps[0], amountAddedCents: 900000 }],
    promiseDeliveryChecks: [
      REGISTERS.promiseDeliveryChecks[0],
      { ...REGISTERS.promiseDeliveryChecks[0], outcome: 'missed' },
      { ...REGISTERS.promiseDeliveryChecks[0], id: 'PDC-T7-2', promiseRef: 'pt-t7-1', outcome: 'missed' }
    ]
  }));
  assert.equal(dupes.settings.depositSlips.length, 1, 'duplicate slip id dropped');
  assert.equal(dupes.settings.depositSlips[0].amountCents, 150000, 'first slip copy wins');
  assert.equal(dupes.settings.depositTopUps.length, 1, 'duplicate top-up id dropped');
  assert.equal(dupes.settings.depositTopUps[0].amountAddedCents, 100000, 'first top-up copy wins');
  assert.equal(dupes.settings.promiseDeliveryChecks.length, 1, 'duplicate check id and promise reference dropped');
  assert.equal(dupes.settings.promiseDeliveryChecks[0].outcome, 'met', 'first check copy wins');

  // Half-formed records never travel.
  const dirty = JSON.parse(createJsonBackup(createInitialState(), REF, {
    depositSlips: [{ id: 'DS-bad', date: '2026-10-11', slipNumber: 'SLIP-T7-2', collector: 'Tier7 Collector', amountCents: 150000, coveredDates: [] }],
    depositTopUps: [{ id: 'TU-bad', depositRef: 'DEP-T7-1', amountAddedCents: 0, date: '2026-10-03', reason: 'Package change', source: 'cash' }],
    promiseDeliveryChecks: [{ id: 'PDC-bad', promiseRef: 'PT-T7-2', customer: 'Tier7 Test', promiseDate: '2026-02-30', promised: 'Visit', delivered: 'Visited', deliveredDate: '2026-10-17', outcome: 'met', note: 'Tier7 check' }]
  }));
  for (const key of KEYS) {
    assert.equal(dirty.settings?.[key], undefined, `half-formed ${key} emits no section`);
  }
});

test('Tier-1 slice 7: fresh device adopts all three satellite registers', () => {
  const backupText = createJsonBackup(createInitialState(), REF, REGISTERS);
  const preview = previewJsonBackupMerge(createInitialState(), backupText, {});
  assert.deepEqual(preview.conflicts, []);
  for (const key of KEYS) {
    assert.ok(preview[key], `${key} adopted`);
    assert.equal(preview[key][0].id, REGISTERS[key][0].id);
    assert.equal(preview.counts[`${key}Restored`], 1, `${key} counted as restored`);
  }
});

test('Tier-1 slice 7: different records on both sides keep the device copy and conflict', () => {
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

test('Tier-1 slice 7: identical sides are silent; absent (legacy) and malformed sections leave device records untouched', () => {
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

  // Legacy: a backup from before slice 7 has no such fields at
  // all. Absent is not empty — the device records stay.
  const oldBackup = createJsonBackup(createInitialState(), REF, {});
  const previewOld = previewJsonBackupMerge(createInitialState(), oldBackup, same);
  assert.deepEqual(previewOld.conflicts, [], 'pre-slice-7 backup raises no conflict');
  for (const key of KEYS) assert.equal(previewOld[key], null, `${key} untouched by old backup`);

  // Present-but-malformed is a different verdict from absent,
  // but the same safe outcome: never adopted, never overwriting
  // the device copy, no conflict noise. Checksum is recomputed
  // so the file itself is a valid backup carrying junk sections.
  const malformed = JSON.parse(backupText);
  for (const key of KEYS) malformed.settings[key] = [{ junk: true }, 'nope', 42];
  malformed.checksum = computeBackupChecksum(malformed);
  const previewBad = previewJsonBackupMerge(createInitialState(), JSON.stringify(malformed), same);
  assert.equal(previewBad.checksumStatus, 'verified', 'malformed-section file is still a valid backup');
  assert.deepEqual(previewBad.conflicts, [], 'malformed sections raise no conflict');
  for (const key of KEYS) assert.equal(previewBad[key], null, `${key} untouched by malformed section`);

  // A section present but not an array at all is likewise inert.
  const wrongShape = JSON.parse(backupText);
  for (const key of KEYS) wrongShape.settings[key] = { id: 'not-a-list' };
  wrongShape.checksum = computeBackupChecksum(wrongShape);
  const previewShape = previewJsonBackupMerge(createInitialState(), JSON.stringify(wrongShape), same);
  assert.deepEqual(previewShape.conflicts, []);
  for (const key of KEYS) assert.equal(previewShape[key], null, `${key} untouched by wrong-shape section`);
});

test('Tier-1 slice 7 wiring: app.js exports, snapshots and saves every satellite register', () => {
  const appSource = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  const wiring = {
    depositSlips: ['depositSlips: loadDepositSlips()', 'saveDepositSlips(pendingBackupPreview.depositSlips)', 'DEPOSIT_SLIP_KEY'],
    depositTopUps: ['depositTopUps: loadDepositTopUps()', 'saveDepositTopUps(pendingBackupPreview.depositTopUps)', 'DEPOSIT_TOPUP_KEY'],
    promiseDeliveryChecks: ['promiseDeliveryChecks: loadPromiseDeliveryChecks()', 'savePromiseDeliveryChecks(pendingBackupPreview.promiseDeliveryChecks)', 'PROMISE_DELIVERY_CHECK_KEY']
  };
  for (const [key, needles] of Object.entries(wiring)) {
    for (const needle of needles) {
      assert.ok(appSource.includes(needle), `${key} wiring present: ${needle}`);
    }
    assert.ok(appSource.includes(`current${cap(key)}Stored`), `${key} stored-flag snapshot present`);
  }
});
