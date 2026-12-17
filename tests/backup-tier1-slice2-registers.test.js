/**
 * Backup Tier-1 slice 2: five more money registers that used to
 * live only in localStorage now travel in the JSON backup — cash
 * reconciliations, daily cash handovers, petty cash (one
 * {advances, spends} object), field expenses and arrears
 * write-offs.
 *
 * Safe-merge contract (same as slice 1): adopt the backup's
 * records only when this device has none stored; identical sides
 * are silent; different real records on both sides keep the device
 * copy and raise a conflict; a backup that predates the sections
 * leaves the device records untouched. Daily handovers have no
 * shipped list normalizer, so core sanitizes them mirroring
 * recordCashHandover's shape and always recomputes variance/status.
 * Delta-merge registration is the named follow-up (family labels
 * live in nav-language.js, the content-words lane).
 * All data is synthetic.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createInitialState, createJsonBackup, previewJsonBackupMerge } from '../core.js';

const REF = new Date('2026-10-15T12:00:00+05:00');

const REGISTERS = {
  cashReconciliations: [{ id: 'CR-T2-1', month: '2026-09', ledgerCashCents: 500000, countedCents: 200000, depositedCents: 250000, inHandCents: 50000, explanation: '', operator: 'Test Owner', date: '2026-10-01', closeRef: '', snapshotRef: '', status: 'open', lockedDate: null }],
  dailyCashHandovers: [{ id: 'handover-2026-10-05-test', date: '2026-10-05', collectorName: 'Test Collector', expectedCash: 5000, countedCash: 4900, variance: 999, status: 'balanced', handedOverTo: 'Test Owner', notes: '', supervisorSignature: '', handedOverAt: '2026-10-05T18:00:00.000Z', corrections: [] }],
  pettyCash: { advances: [{ id: 'PC-T2-1', holder: 'Test Holder', amountGiven: 2000, dateGiven: '2026-10-03', note: null, status: 'open', returnedAmount: null, closeReason: null, closedDate: null }], spends: [{ id: 'PCS-T2-1', advanceId: 'PC-T2-1', date: '2026-10-04', purpose: 'Test cable', mohalla: null, amount: 500 }] },
  fieldExpenses: [{ id: 'FE-T2-1', visitRef: 'VISIT-T2-1', expense: 'Test fare', amount: 300, date: '2026-10-04', paidBy: 'Test Holder', followups: [] }],
  arrearsWriteoffs: [{ id: 'WO-T2-1', customerId: 'cust-x', customerName: 'Tier2 Test', bills: [{ billId: 'bill-2026-08', amountCents: 150000 }], amountCents: 150000, reason: 'Test write-off', approver: 'Test Owner', approvalId: 'APR-T2-1', writeOffDate: '2026-10-02' }]
};
const KEYS = Object.keys(REGISTERS);
const cap = (key) => key[0].toUpperCase() + key.slice(1);

test('Tier-1 slice 2: export carries all five registers, sanitized', () => {
  const document = JSON.parse(createJsonBackup(createInitialState(), REF, REGISTERS));
  for (const key of KEYS) {
    assert.ok(document.settings[key], `${key} section emitted`);
  }
  assert.equal(document.settings.cashReconciliations[0].id, 'CR-T2-1');
  assert.equal(document.settings.dailyCashHandovers[0].id, 'handover-2026-10-05-test');
  // Stored variance/status are never trusted: 4900 counted vs 5000
  // expected is a shortage of 100, whatever the record claimed.
  assert.equal(document.settings.dailyCashHandovers[0].variance, -100);
  assert.equal(document.settings.dailyCashHandovers[0].status, 'shortage');
  assert.equal(document.settings.pettyCash.advances[0].id, 'PC-T2-1');
  assert.equal(document.settings.pettyCash.spends[0].id, 'PCS-T2-1');
  assert.equal(document.settings.fieldExpenses[0].id, 'FE-T2-1');
  assert.equal(document.settings.arrearsWriteoffs[0].id, 'WO-T2-1');
  // Half-formed records never travel; empty petty cash emits nothing.
  const dirty = JSON.parse(createJsonBackup(createInitialState(), REF, {
    cashReconciliations: [{ id: '', month: 'nope' }],
    dailyCashHandovers: [{ id: 'x', date: '2026-02-30', expectedCash: 1, countedCash: 1 }],
    pettyCash: { advances: [], spends: [] },
    fieldExpenses: [{ id: 'FE-bad', visitRef: '', expense: '', amount: -1, date: 'nope', paidBy: '' }],
    arrearsWriteoffs: [{ id: 'WO-bad' }]
  }));
  for (const key of KEYS) {
    assert.equal(dirty.settings?.[key], undefined, `half-formed ${key} emits no section`);
  }
});

test('Tier-1 slice 2: fresh device adopts all five registers', () => {
  const backupText = createJsonBackup(createInitialState(), REF, REGISTERS);
  const preview = previewJsonBackupMerge(createInitialState(), backupText, {});
  assert.deepEqual(preview.conflicts, []);
  for (const key of KEYS) {
    assert.ok(preview[key], `${key} adopted`);
    assert.equal(preview.counts[`${key}Restored`], 1, `${key} counted as restored`);
  }
  assert.equal(preview.pettyCash.advances[0].id, 'PC-T2-1');
});

test('Tier-1 slice 2: different records on both sides keep the device copy and conflict', () => {
  const backupText = createJsonBackup(createInitialState(), REF, REGISTERS);
  const emitted = JSON.parse(backupText).settings;
  const options = {};
  for (const key of KEYS) {
    if (key === 'pettyCash') {
      options.currentPettyCash = {
        advances: [{ ...emitted.pettyCash.advances[0], id: 'PC-LOCAL' }],
        spends: []
      };
    } else {
      options[`current${cap(key)}`] = [{ ...emitted[key][0], id: `${emitted[key][0].id}-LOCAL` }];
    }
    options[`current${cap(key)}Stored`] = true;
  }
  const preview = previewJsonBackupMerge(createInitialState(), backupText, options);
  for (const key of KEYS) {
    assert.equal(preview[key], null, `${key} not overwritten`);
  }
  assert.equal(preview.conflicts.length, KEYS.length, 'one conflict per register');
});

test('Tier-1 slice 2: identical sides are silent; an old backup leaves device records untouched', () => {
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
  assert.deepEqual(previewOld.conflicts, [], 'pre-slice-2 backup raises no conflict');
  for (const key of KEYS) assert.equal(previewOld[key], null, `${key} untouched by old backup`);
});

test('Tier-1 slice 2 wiring: app.js exports, snapshots and saves every register', () => {
  const appSource = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  const wiring = {
    cashReconciliations: ['loadCashRecons()', 'saveCashRecons(pendingBackupPreview.cashReconciliations)', 'CASH_RECON_KEY'],
    dailyCashHandovers: ['getDailyCashHandovers(', 'saveDailyCashHandovers(pendingBackupPreview.dailyCashHandovers)', 'DAILY_CASH_HANDOVERS_KEY'],
    pettyCash: ['loadPettyCash()', 'savePettyCash(pendingBackupPreview.pettyCash)', 'PETTY_CASH_KEY'],
    fieldExpenses: ['loadFieldExpenses()', 'saveFieldExpenses(pendingBackupPreview.fieldExpenses)', 'FIELD_EXPENSE_KEY'],
    arrearsWriteoffs: ['loadWriteOffs()', 'saveWriteOffs(pendingBackupPreview.arrearsWriteoffs)', 'WRITE_OFF_KEY']
  };
  for (const [key, needles] of Object.entries(wiring)) {
    for (const needle of needles) {
      assert.ok(appSource.includes(needle), `${key} wiring present: ${needle}`);
    }
    assert.ok(appSource.includes(`current${cap(key)}Stored`), `${key} stored-flag snapshot present`);
  }
});
