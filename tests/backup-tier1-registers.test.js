/**
 * Backup Tier-1 slice 1: five money registers that used to live only
 * in localStorage now travel in the JSON backup — advance
 * allocations, part-payment allocations, split receipts, bank
 * credits and collector settlements.
 *
 * Safe-merge contract (same as suspense payments / upstream
 * providers): adopt the backup's records only when this device has
 * none stored; identical sides are silent; different real records
 * on both sides keep the device copy and raise a conflict; a backup
 * that predates the sections leaves the device records untouched.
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
  advanceAllocations: [{ id: 'ADV-T1-1', customer: 'cust-x', customerName: 'Tier1 Test', date: '2026-10-05', amountCents: 600000, monthsCovered: ['2026-11', '2026-12'] }],
  partPaymentAllocations: [{ id: 'PP-T1-1', customer: 'cust-x', customerName: 'Tier1 Test', date: '2026-10-06', amountCents: 100000, order: [], orderReason: '', lines: [{ targetId: 'bill-2026-10', kind: 'bill', month: '2026-10', dueDate: null, amountCents: 300000, allocatedCents: 100000, remainingCents: 200000 }] }],
  splitReceipts: [{ id: 'SP-T1-1', receiptNumber: 'RCP-T1-900', customer: 'cust-x', customerName: 'Tier1 Test', date: '2026-10-07', parts: [{ method: 'Cash', amountCents: 60000 }, { method: 'Easypaisa', amountCents: 40000 }], note: '' }],
  bankCredits: [{ id: 'BC-T1-1', date: '2026-10-08', amountCents: 250000, reference: 'TEST-REF-1', candidates: [], status: 'unmatched' }],
  collectorSettlements: [{ id: 'CS-T1-1', collector: 'collector-x', collectorName: 'Test Collector', period: '2026-09', statementDate: '2026-10-01', collectedCents: 500000, handedOverCents: 480000, pendingCents: 20000, cashInHandCents: 20000, preparedBy: 'Test Owner', signedBy: '', signedDate: '', note: '' }]
};
const KEYS = Object.keys(REGISTERS);
const cap = (key) => key[0].toUpperCase() + key.slice(1);

test('Tier-1: export carries all five registers, sanitized by their own normalizers', () => {
  const document = JSON.parse(createJsonBackup(createInitialState(), REF, REGISTERS));
  for (const key of KEYS) {
    assert.ok(Array.isArray(document.settings[key]), `${key} section emitted`);
    assert.equal(document.settings[key].length, 1, `${key} carries its record`);
    assert.equal(document.settings[key][0].id, REGISTERS[key][0].id, `${key} record id survives`);
  }
  // Half-formed records never travel.
  const dirty = JSON.parse(createJsonBackup(createInitialState(), REF, {
    bankCredits: [{ id: '', date: 'not-a-date', amountCents: -5 }]
  }));
  assert.equal(dirty.settings?.bankCredits, undefined, 'a half-formed bank credit emits no section');
});

test('Tier-1: fresh device adopts all five registers', () => {
  const backupText = createJsonBackup(createInitialState(), REF, REGISTERS);
  const preview = previewJsonBackupMerge(createInitialState(), backupText, {});
  assert.deepEqual(preview.conflicts, []);
  for (const key of KEYS) {
    assert.equal(preview[key][0].id, REGISTERS[key][0].id, `${key} adopted`);
    assert.equal(preview.counts[`${key}Restored`], 1, `${key} counted as restored`);
  }
});

test('Tier-1: different records on both sides keep the device copy and conflict', () => {
  const backupText = createJsonBackup(createInitialState(), REF, REGISTERS);
  const options = {};
  for (const key of KEYS) {
    options[`current${cap(key)}`] = [{ ...REGISTERS[key][0], id: `${REGISTERS[key][0].id}-LOCAL` }];
    options[`current${cap(key)}Stored`] = true;
  }
  const preview = previewJsonBackupMerge(createInitialState(), backupText, options);
  for (const key of KEYS) {
    assert.equal(preview[key], null, `${key} not overwritten`);
  }
  assert.equal(preview.conflicts.length, KEYS.length, 'one conflict per register');
});

test('Tier-1: identical sides are silent; an old backup leaves device records untouched', () => {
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
  assert.deepEqual(previewOld.conflicts, [], 'pre-Tier-1 backup raises no conflict');
  for (const key of KEYS) assert.equal(previewOld[key], null, `${key} untouched by old backup`);
});

test('Tier-1 wiring: app.js exports, snapshots and saves every register', () => {
  const appSource = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  const wiring = {
    advanceAllocations: ['loadAdvanceAllocations()', 'saveAdvanceAllocations(pendingBackupPreview.advanceAllocations)', 'ADVANCE_ALLOCATIONS_KEY'],
    partPaymentAllocations: ['loadPartPaymentAllocations()', 'savePartPaymentAllocations(pendingBackupPreview.partPaymentAllocations)', 'PART_PAYMENT_ALLOCATIONS_KEY'],
    splitReceipts: ['loadSplitReceipts()', 'saveSplitReceipts(pendingBackupPreview.splitReceipts)', 'SPLIT_RECEIPT_KEY'],
    bankCredits: ['loadBankCredits()', 'saveBankCredits(pendingBackupPreview.bankCredits)', 'BANK_CREDIT_KEY'],
    collectorSettlements: ['loadCollectorSettlements()', 'saveCollectorSettlements(pendingBackupPreview.collectorSettlements)', 'COLLECTOR_SETTLEMENT_KEY']
  };
  for (const [key, needles] of Object.entries(wiring)) {
    for (const needle of needles) {
      assert.ok(appSource.includes(needle), `${key} wiring present: ${needle}`);
    }
    assert.ok(appSource.includes(`current${cap(key)}Stored`), `${key} stored-flag snapshot present`);
  }
});
