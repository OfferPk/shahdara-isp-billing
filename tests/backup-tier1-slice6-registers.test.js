/**
 * Backup Tier-1 slice 6: six more registers that used to live
 * only in localStorage now travel in the JSON backup — the Waada
 * promise-to-pay history, collection promise-versus-actual
 * records, operator service-promise commitments, the per-device
 * equipment deposit register, security-deposit notes and the
 * physical receipt-book custody log.
 *
 * Census/overlap verified before building: the live Waada on the
 * customer record (promiseDate/promiseAmount/promiseNote), its
 * clearedWaada payment stamp and promiseLink already travel in
 * the ledger state, and the customer's securityDeposit,
 * depositSettlement and depositOffsets travel there too — none
 * of those is duplicated here. What had no backup section at
 * all: shahdara_collection_promises_v1 (Waada history, written
 * by reminder-queue.js and the nav writers with no shipped
 * normalizer), shahdara_collection_promises_v2 (its normalizer
 * module imports formatPKR from core.js, so core mirrors it —
 * pinned byte-equal below), shahdara_promise_tracker_v1,
 * shahdara_deposit_register_v1, shahdara_deposit_notes_v1 (its
 * normalizer keeps duplicate ids, so core dedupes first-copy —
 * a duplicated note must never double-count a deposit balance)
 * and shahdara_receipt_books_v1 (the receipt sequence counter
 * already travels; book custody did not). Satellite registers
 * depositSlips, depositTopUps and promiseDeliveryChecks are
 * the named slice-7 follow-up.
 *
 * Safe-merge contract (same as slices 1-5): adopt the backup's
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
import { normalizeCollectionPromiseList } from '../collection-promise.js';

const REF = new Date('2026-10-15T12:00:00+05:00');

const REGISTERS = {
  waadaPromises: [{ id: 'prom-t6-1', customerId: 'cust-x', customerNumber: 7, customerName: 'Tier6 Test', phone: '', area: '', promisedDate: '2026-10-20', promisedAmount: 3000, note: 'Test waada', status: 'pending', createdAt: '2026-10-15T09:00:00.000Z', updatedAt: '2026-10-15T09:00:00.000Z', fulfilledAt: null, fulfilledPaymentId: null }],
  collectionPromises: [{ id: 'CP-T6-1', customer: 'Tier6 Test', amountPromised: 3000, promisedDate: '2026-10-20', paidDate: '', amountPaid: null, collector: 'Test Collector' }],
  promiseTracker: [{ id: 'PT-T6-1', customerId: 'cust-x', promise: 'Visit on Friday', dueDate: '2026-10-17', status: 'open', completionDate: '' }],
  depositRegister: [{ id: 'DEP-T6-1', customerId: 'cust-x', customerName: 'Tier6 Test', connectionId: '', deviceType: 'onu', serial: 'ONU-T6-1', amountCents: 500000, dateTaken: '2026-10-01', status: 'held', linkedId: '', reason: '', mohalla: '', mohallaKey: null }],
  depositNotes: [{ id: 'DN-T6-1', depositId: 'DEP-T6-1', customerId: 'cust-x', customerName: 'Tier6 Test', kind: 'interest', period: '2026-10', basis: 'Test interest', amountCents: 5000, noteDate: '2026-10-10', supersededBy: '', supersededDate: '' }],
  receiptBooks: [{ id: 'RB-T6-1', bookId: 'BOOK-T6-1', issuedTo: 'Test Collector', dateIssued: '2026-10-02', dateReturned: '', conditionOnReturn: '' }]
};
const KEYS = Object.keys(REGISTERS);
const cap = (key) => key[0].toUpperCase() + key.slice(1);

test('Tier-1 slice 6: export carries all six registers, sanitized and deduped', () => {
  const document = JSON.parse(createJsonBackup(createInitialState(), REF, REGISTERS));
  for (const key of KEYS) {
    assert.ok(document.settings[key], `${key} section emitted`);
    assert.equal(document.settings[key][0].id, REGISTERS[key][0].id);
  }

  // Duplicate ids never double-count. Deposit notes keep the
  // first copy (core wrapper); the deposit register's own
  // normalizer is a Map upsert, so its last copy wins — the
  // same verdict the app load/save path gives a stored list.
  const dupes = JSON.parse(createJsonBackup(createInitialState(), REF, {
    depositNotes: [REGISTERS.depositNotes[0], { ...REGISTERS.depositNotes[0], amountCents: 90000 }],
    depositRegister: [REGISTERS.depositRegister[0], { ...REGISTERS.depositRegister[0], amountCents: 900000 }],
    waadaPromises: [REGISTERS.waadaPromises[0], { ...REGISTERS.waadaPromises[0], promisedAmount: 9000 }],
    receiptBooks: [REGISTERS.receiptBooks[0], { ...REGISTERS.receiptBooks[0], issuedTo: 'Other Holder' }]
  }));
  assert.equal(dupes.settings.depositNotes.length, 1, 'duplicate deposit-note id dropped');
  assert.equal(dupes.settings.depositNotes[0].amountCents, 5000, 'first deposit-note copy wins');
  assert.equal(dupes.settings.depositRegister.length, 1, 'duplicate deposit id dropped');
  assert.equal(dupes.settings.depositRegister[0].amountCents, 900000, 'deposit register upsert: last copy wins');
  assert.equal(dupes.settings.waadaPromises.length, 1, 'duplicate waada id dropped');
  assert.equal(dupes.settings.waadaPromises[0].promisedAmount, 3000, 'first waada copy wins');
  assert.equal(dupes.settings.receiptBooks.length, 1, 'duplicate receipt-book id dropped');
  assert.equal(dupes.settings.receiptBooks[0].issuedTo, 'Test Collector', 'first receipt-book copy wins');

  // Half-formed records never travel.
  const dirty = JSON.parse(createJsonBackup(createInitialState(), REF, {
    waadaPromises: [{ id: 'prom-bad', promisedDate: '2026-10-20' }],
    collectionPromises: [{ id: 'CP-bad', customer: 'Tier6 Test', amountPromised: 0, promisedDate: '2026-10-20' }],
    promiseTracker: [{ id: 'PT-bad', customerId: 'cust-x', promise: 'Visit', dueDate: '2026-02-30' }],
    depositRegister: [{ id: 'DEP-bad', customerId: 'cust-x', deviceType: 'onu', serial: '', amountCents: 500000, dateTaken: '2026-10-01', status: 'held' }],
    depositNotes: [{ id: 'DN-bad', depositId: 'DEP-T6-1', customerId: 'cust-x', kind: 'interest', basis: 'Test', amountCents: 0, noteDate: '2026-10-10' }],
    receiptBooks: [{ id: 'RB-bad', bookId: 'BOOK-T6-2', issuedTo: 'Test Collector', dateIssued: '2026-10-05', dateReturned: '2026-10-01' }]
  }));
  for (const key of KEYS) {
    assert.equal(dirty.settings?.[key], undefined, `half-formed ${key} emits no section`);
  }
});

test('Tier-1 slice 6: the collection-promise mirror matches the shipped normalizer byte for byte', () => {
  const rows = [
    { id: 'a', customer: ' X ', amountPromised: '3000', promisedDate: '2026-10-20', paidDate: '2026-10-21', amountPaid: 0, collector: ' C ', extra: 1 },
    { id: 'a', customer: 'Y', amountPromised: 9, promisedDate: '2026-10-20' },
    { id: 'b', customer: 'X', amountPromised: 0, promisedDate: '2026-10-20' },
    { id: 'c', customer: 'X', amountPromised: 100, promisedDate: '2026-02-30' },
    { id: 'd', customer: 'X', amountPromised: 100, promisedDate: '2024-02-29', paidDate: 'junk', amountPaid: 50 },
    { id: 123, customer: 456, amountPromised: 100, promisedDate: '2026-10-20' },
    null, 'junk', [],
    { id: 'e', customer: 'X', amountPromised: '', promisedDate: '2026-10-20' },
    { id: 'f', customer: 'X', amountPromised: 100, promisedDate: '2026-10-20', paidDate: '2026-10-19', amountPaid: -5 }
  ];
  const document = JSON.parse(createJsonBackup(createInitialState(), REF, { collectionPromises: rows }));
  assert.deepEqual(document.settings.collectionPromises, normalizeCollectionPromiseList(rows),
    'core mirror and collection-promise.js normalizer give the same verdict on every row');
});

test('Tier-1 slice 6: fresh device adopts all six registers', () => {
  const backupText = createJsonBackup(createInitialState(), REF, REGISTERS);
  const preview = previewJsonBackupMerge(createInitialState(), backupText, {});
  assert.deepEqual(preview.conflicts, []);
  for (const key of KEYS) {
    assert.ok(preview[key], `${key} adopted`);
    assert.equal(preview[key][0].id, REGISTERS[key][0].id);
    assert.equal(preview.counts[`${key}Restored`], 1, `${key} counted as restored`);
  }
});

test('Tier-1 slice 6: different records on both sides keep the device copy and conflict', () => {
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

test('Tier-1 slice 6: identical sides are silent; absent (legacy) and malformed sections leave device records untouched', () => {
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

  // Legacy: a backup from before slice 6 has no such fields at
  // all. Absent is not empty — the device records stay.
  const oldBackup = createJsonBackup(createInitialState(), REF, {});
  const previewOld = previewJsonBackupMerge(createInitialState(), oldBackup, same);
  assert.deepEqual(previewOld.conflicts, [], 'pre-slice-6 backup raises no conflict');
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

test('Tier-1 slice 6 wiring: app.js exports, snapshots and saves every register', () => {
  const appSource = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  const wiring = {
    waadaPromises: ['waadaPromises: getCollectionPromises()', "localStorage.setItem('shahdara_collection_promises_v1', JSON.stringify(pendingBackupPreview.waadaPromises))", "localStorage.getItem('shahdara_collection_promises_v1')"],
    collectionPromises: ['collectionPromises: loadCollectionPromises()', 'saveCollectionPromises(pendingBackupPreview.collectionPromises)', 'COLLECTION_PROMISE_KEY'],
    promiseTracker: ['promiseTracker: loadPromiseTracker()', 'savePromiseTracker(pendingBackupPreview.promiseTracker)', 'PROMISE_TRACKER_KEY'],
    depositRegister: ['depositRegister: loadDepositRegister()', 'saveDepositRegister(pendingBackupPreview.depositRegister)', 'DEPOSIT_REGISTER_KEY'],
    depositNotes: ['depositNotes: loadDepositNotes()', 'saveDepositNotes(pendingBackupPreview.depositNotes)', 'DEPOSIT_NOTE_KEY'],
    receiptBooks: ['receiptBooks: loadReceiptBooks()', 'saveReceiptBooks(pendingBackupPreview.receiptBooks)', 'RECEIPT_BOOK_KEY']
  };
  for (const [key, needles] of Object.entries(wiring)) {
    for (const needle of needles) {
      assert.ok(appSource.includes(needle), `${key} wiring present: ${needle}`);
    }
    assert.ok(appSource.includes(`current${cap(key)}Stored`), `${key} stored-flag snapshot present`);
  }
});
