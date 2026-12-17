/**
 * Backup Tier-1 slice 4: four more registers that used to live
 * only in localStorage now travel in the JSON backup — the loan
 * equipment tracker, connection credit transfers, the generic
 * offline sync queue and the Easypaisa inbox settings.
 *
 * Overlap verified before building: the money loan ledger
 * (`settings.loans`) and the cross-customer credit transfers
 * (`settings.creditTransfers`) already travel and delta-merge, so
 * this slice adds only their distinct neighbours — loan equipment
 * units out with customers (shahdara_loan_tracker_v1) and credit
 * moved between two connections of the SAME customer
 * (shahdara_connection_credit_transfers_v1), each sanitized by its
 * own import-free normalizer.
 *
 * Safe-merge contract (same as slices 1-3): adopt the backup's
 * records only when this device has none stored; identical sides
 * are silent; different real records on both sides keep the device
 * copy and raise a conflict; a backup that predates the sections
 * leaves the device records untouched. The sync queue has no
 * shipped normalizer (nav.js is the app shell), so core mirrors
 * its stored shape — a usable id is the only hard requirement and
 * the payload travels whole. Inbox settings are one small object
 * (payments-inbox.js imports core.js, so core mirrors its reader);
 * factory defaults emit no section. Delta-merge registration is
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
  loanTracker: [{ id: 'LOAN-T4-1', customerId: 'cust-x', customerName: 'Tier4 Test', ticketId: '', connectionId: '', deviceType: 'onu', loanSerial: 'ONU-T4-1', originalSerial: '', dateIssued: '2026-10-05', expectedReturnDate: '2026-10-20', returnDate: '', status: 'out', note: '', mohalla: '' }],
  connectionCreditTransfers: [{ id: 'CCT-T4-1', customer: 'cust-x', fromConnection: 'conn-a', toConnection: 'conn-b', amountCents: 50000, date: '2026-10-06', operator: 'Test Owner', note: '' }],
  offlineSyncQueue: [{ id: 'sync_t4_1', type: 'record_payment', action: 'record_payment', summary: 'Queued test payment', timestamp: '2026-10-08T09:00:00.000Z', payload: { amount: 1500 }, status: 'pending', retryCount: 1, nextRetryAt: null, lastError: null, retryHistory: [] }],
  easypaisaInboxSettings: { sheetUrl: 'https://example.invalid/sheet', ownerNumber: '03000000001', autoMatchPhone: false }
};
const KEYS = Object.keys(REGISTERS);
const LIST_KEYS = KEYS.filter((key) => Array.isArray(REGISTERS[key]));
const cap = (key) => key[0].toUpperCase() + key.slice(1);

test('Tier-1 slice 4: export carries all four registers, sanitized', () => {
  const document = JSON.parse(createJsonBackup(createInitialState(), REF, REGISTERS));
  for (const key of KEYS) {
    assert.ok(document.settings[key], `${key} section emitted`);
  }
  assert.equal(document.settings.loanTracker[0].id, 'LOAN-T4-1');
  assert.equal(document.settings.connectionCreditTransfers[0].id, 'CCT-T4-1');
  assert.equal(document.settings.offlineSyncQueue[0].id, 'sync_t4_1');
  assert.deepEqual(document.settings.offlineSyncQueue[0].payload, { amount: 1500 });
  assert.equal(document.settings.easypaisaInboxSettings.autoMatchPhone, false);

  // Factory-default inbox settings emit no section, and a queued
  // action with only an id + payload still travels whole.
  const shaped = JSON.parse(createJsonBackup(createInitialState(), REF, {
    easypaisaInboxSettings: { sheetUrl: '', ownerNumber: '', autoMatchPhone: true },
    offlineSyncQueue: [{ id: 'sync_t4_2', payload: { phone: '03000000002' } }]
  }));
  assert.equal(shaped.settings?.easypaisaInboxSettings, undefined, 'default inbox settings emit no section');
  assert.equal(shaped.settings.offlineSyncQueue[0].action, 'generic');
  assert.deepEqual(shaped.settings.offlineSyncQueue[0].payload, { phone: '03000000002' });

  // Half-formed records never travel.
  const dirty = JSON.parse(createJsonBackup(createInitialState(), REF, {
    loanTracker: [{ id: 'LOAN-bad', customerId: 'cust-x', deviceType: 'onu', dateIssued: '2026-10-05', expectedReturnDate: '2026-10-20', status: 'out' }],
    connectionCreditTransfers: [{ id: 'CCT-bad', customer: 'cust-x', fromConnection: 'conn-a', toConnection: 'conn-a', amountCents: 100, date: '2026-10-06', operator: 'Test Owner' }],
    offlineSyncQueue: [{ action: 'record_payment', payload: { amount: 100 } }],
    easypaisaInboxSettings: { sheetUrl: '', ownerNumber: 'not-a-number', autoMatchPhone: true }
  }));
  for (const key of KEYS) {
    assert.equal(dirty.settings?.[key], undefined, `half-formed ${key} emits no section`);
  }
});

test('Tier-1 slice 4: fresh device adopts all four registers', () => {
  const backupText = createJsonBackup(createInitialState(), REF, REGISTERS);
  const preview = previewJsonBackupMerge(createInitialState(), backupText, {});
  assert.deepEqual(preview.conflicts, []);
  for (const key of KEYS) {
    assert.ok(preview[key], `${key} adopted`);
    assert.equal(preview.counts[`${key}Restored`], 1, `${key} counted as restored`);
  }
  for (const key of LIST_KEYS) {
    assert.equal(preview[key][0].id, REGISTERS[key][0].id);
  }
  assert.equal(preview.easypaisaInboxSettings.sheetUrl, 'https://example.invalid/sheet');
});

test('Tier-1 slice 4: different records on both sides keep the device copy and conflict', () => {
  const backupText = createJsonBackup(createInitialState(), REF, REGISTERS);
  const emitted = JSON.parse(backupText).settings;
  const options = {};
  for (const key of LIST_KEYS) {
    options[`current${cap(key)}`] = [{ ...emitted[key][0], id: `${emitted[key][0].id}-LOCAL` }];
    options[`current${cap(key)}Stored`] = true;
  }
  options.currentEasypaisaInboxSettings = { sheetUrl: 'https://example.invalid/other', ownerNumber: '03000000009', autoMatchPhone: true };
  options.currentEasypaisaInboxSettingsStored = true;
  const preview = previewJsonBackupMerge(createInitialState(), backupText, options);
  for (const key of KEYS) {
    assert.equal(preview[key], null, `${key} not overwritten`);
  }
  assert.equal(preview.conflicts.length, KEYS.length, 'one conflict per register');
});

test('Tier-1 slice 4: identical sides are silent; an old backup leaves device records untouched', () => {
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
  assert.deepEqual(previewOld.conflicts, [], 'pre-slice-4 backup raises no conflict');
  for (const key of KEYS) assert.equal(previewOld[key], null, `${key} untouched by old backup`);
});

test('Tier-1 slice 4 wiring: app.js exports, snapshots and saves every register', () => {
  const appSource = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  const wiring = {
    loanTracker: ['loadLoanTracker()', 'saveLoanTracker(pendingBackupPreview.loanTracker)', 'LOAN_TRACKER_KEY'],
    connectionCreditTransfers: ['loadConnectionCreditTransfers()', 'saveConnectionCreditTransfers(pendingBackupPreview.connectionCreditTransfers)', 'CONNECTION_CREDIT_TRANSFER_KEY'],
    offlineSyncQueue: ['loadOfflineSyncQueue()', 'saveOfflineSyncQueue(pendingBackupPreview.offlineSyncQueue)', 'OFFLINE_SYNC_QUEUE_KEY'],
    easypaisaInboxSettings: ['loadEasypaisaInboxSettings()', 'saveEasypaisaInboxSettings(pendingBackupPreview.easypaisaInboxSettings)', 'EASYPAISA_INBOX_SETTINGS_KEY']
  };
  for (const [key, needles] of Object.entries(wiring)) {
    for (const needle of needles) {
      assert.ok(appSource.includes(needle), `${key} wiring present: ${needle}`);
    }
    assert.ok(appSource.includes(`current${cap(key)}Stored`), `${key} stored-flag snapshot present`);
  }
});
