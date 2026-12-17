/**
 * Backup Tier-1 slice 3: five more money registers that used to
 * live only in localStorage now travel in the JSON backup — the
 * Easypaisa inbox, the offline payment queue, payment claims,
 * credit entries and their companion credit applications (entries
 * without applications would restore an overstated credit
 * balance, so the pair travels together).
 *
 * Safe-merge contract (same as slices 1-2): adopt the backup's
 * records only when this device has none stored; identical sides
 * are silent; different real records on both sides keep the device
 * copy and raise a conflict; a backup that predates the sections
 * leaves the device records untouched. The inbox and the queue
 * have no shipped list normalizer (payments-inbox.js imports
 * core.js, so core cannot import it back), so core sanitizes them
 * mirroring their stored shapes: a TID-less inbox row keeps its
 * content-derived mergeKey and stays 'Needs review', and a queued
 * profile update with no amount still travels. Delta-merge
 * registration is the named follow-up (family labels live in
 * nav-language.js, the content-words lane).
 * All data is synthetic.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createInitialState, createJsonBackup, previewJsonBackupMerge } from '../core.js';
import { inboxContentKey } from '../payments-inbox.js';

const REF = new Date('2026-10-15T12:00:00+05:00');

const REGISTERS = {
  easypaisaInbox: [{ status: 'Parsed', parsed: true, template: 'easypaisa_sms', type: 'Received Money from Easypaisa', txnId: 'TXN-T3-1', mergeKey: '', datetime: '2026-10-08T10:00:00+05:00', datetimeIso: '2026-10-08T10:00:00+05:00', date: '2026-10-08', senderName: 'Test Sender', senderNumber: '03000000000', receiverName: 'Test Owner', receiverNumber: '03000000001', amount: 2000, fee: 0, total: 2000, totalMismatch: false, senderAccountMasked: '', direction: 'Received', rawText: 'Test inbox row', reason: '', recorded: false, recordedPaymentId: null, recordedMonth: null, recordedCustomerId: null, importConflict: null }],
  offlinePaymentQueue: [{ id: 'OPQ-T3-1', receiptId: 'RCP-T3-901', action: 'record_payment', type: 'record_payment', summary: 'Offline test payment', customerId: 'cust-x', customerName: 'Tier3 Test', customerNumber: '', phone: '', mohalla: '', area: '', billMonth: '2026-10', month: '2026-10', amount: 1500, collectedAmount: 1500, method: 'Cash', collectorName: 'Test Collector', status: 'pending', createdAt: '2026-10-08T09:00:00.000Z', timestamp: '2026-10-08T09:00:00.000Z', date: '2026-10-08', transactionId: '', tid: '', note: '', payload: null }],
  paymentClaims: [{ id: 'CLM-T3-1', customerId: 'cust-x', customerName: 'Tier3 Test', dateClaimed: '2026-10-08', amount: 1500, amountCents: 150000, channel: 'easypaisa', reference: 'TID-TEST-9', outcome: 'pending', linkedId: '', followUpNote: '', closed: false, closeReason: '', mohalla: '' }],
  creditEntries: [{ id: 'CE-T3-1', customerId: 'cust-x', customerName: 'Tier3 Test', source: 'overpayment', sourcePaymentId: 'pay-t3-1', amountCents: 50000, date: '2026-10-08', note: '' }],
  creditApplications: [{ id: 'CA-T3-1', creditEntryId: 'CE-T3-1', customerId: 'cust-x', billId: 'bill-2026-10', billLabel: '2026-10', amountCents: 20000, date: '2026-10-09', note: '' }]
};
const KEYS = Object.keys(REGISTERS);
const cap = (key) => key[0].toUpperCase() + key.slice(1);
const marker = (key, row) => (key === 'easypaisaInbox' ? row.txnId : row.id);

test('Tier-1 slice 3: export carries all five registers, sanitized', () => {
  const document = JSON.parse(createJsonBackup(createInitialState(), REF, REGISTERS));
  for (const key of KEYS) {
    assert.ok(document.settings[key], `${key} section emitted`);
  }
  assert.equal(document.settings.easypaisaInbox[0].txnId, 'TXN-T3-1');
  assert.equal(document.settings.offlinePaymentQueue[0].id, 'OPQ-T3-1');
  assert.equal(document.settings.paymentClaims[0].id, 'CLM-T3-1');
  assert.equal(document.settings.creditEntries[0].id, 'CE-T3-1');
  assert.equal(document.settings.creditApplications[0].id, 'CA-T3-1');

  // A TID-less inbox row is money evidence: it travels under the
  // same content-derived mergeKey the inbox merge would mint, and
  // stays 'Needs review'. A queued profile update (no amount)
  // travels too, payload whole.
  const reviewRow = { status: 'Parsed', parsed: false, txnId: '', date: '2026-10-09', amount: null, senderName: 'Test Sender', senderNumber: '03000000000', rawText: 'Unparsed test transfer text', direction: 'Unknown' };
  const shaped = JSON.parse(createJsonBackup(createInitialState(), REF, {
    easypaisaInbox: [reviewRow],
    offlinePaymentQueue: [{ id: 'OPQ-T3-2', action: 'update_customer', customerId: 'cust-x', phone: '03000000002', mohalla: 'Test Mohalla', timestamp: '2026-10-09T08:00:00.000Z', payload: { phone: '03000000002' } }]
  }));
  assert.equal(shaped.settings.easypaisaInbox.length, 1, 'TID-less inbox row travels');
  assert.equal(shaped.settings.easypaisaInbox[0].mergeKey, inboxContentKey(reviewRow),
    'mergeKey is the inbox merge content key');
  assert.equal(shaped.settings.easypaisaInbox[0].status, 'Needs review');
  assert.equal(shaped.settings.offlinePaymentQueue[0].amount, null);
  assert.equal(shaped.settings.offlinePaymentQueue[0].phone, '03000000002');
  assert.deepEqual(shaped.settings.offlinePaymentQueue[0].payload, { phone: '03000000002' });
  assert.equal(shaped.settings.offlinePaymentQueue[0].createdAt, '2026-10-09T08:00:00.000Z');

  // Half-formed records never travel.
  const dirty = JSON.parse(createJsonBackup(createInitialState(), REF, {
    easypaisaInbox: [{ txnId: '', rawText: '' }],
    offlinePaymentQueue: [{ action: 'record_payment', amount: 100 }],
    paymentClaims: [{ id: 'CLM-bad', customerId: 'cust-x', amount: 100, channel: 'easypaisa', reference: '' }],
    creditEntries: [{ id: 'CE-bad', customerId: 'cust-x', source: 'overpayment', amountCents: 1000, date: '2026-10-08' }],
    creditApplications: [{ id: 'CA-bad', creditEntryId: 'CE-T3-1', customerId: 'cust-x', amountCents: 1000, date: '2026-10-09' }]
  }));
  for (const key of KEYS) {
    assert.equal(dirty.settings?.[key], undefined, `half-formed ${key} emits no section`);
  }
});

test('Tier-1 slice 3: fresh device adopts all five registers', () => {
  const backupText = createJsonBackup(createInitialState(), REF, REGISTERS);
  const preview = previewJsonBackupMerge(createInitialState(), backupText, {});
  assert.deepEqual(preview.conflicts, []);
  for (const key of KEYS) {
    assert.ok(preview[key], `${key} adopted`);
    assert.equal(preview.counts[`${key}Restored`], 1, `${key} counted as restored`);
    assert.equal(marker(key, preview[key][0]), marker(key, REGISTERS[key][0]));
  }
});

test('Tier-1 slice 3: different records on both sides keep the device copy and conflict', () => {
  const backupText = createJsonBackup(createInitialState(), REF, REGISTERS);
  const emitted = JSON.parse(backupText).settings;
  const options = {};
  for (const key of KEYS) {
    const local = key === 'easypaisaInbox'
      ? [{ ...emitted[key][0], txnId: 'TXN-LOCAL-1' }]
      : [{ ...emitted[key][0], id: `${emitted[key][0].id}-LOCAL` }];
    options[`current${cap(key)}`] = local;
    options[`current${cap(key)}Stored`] = true;
  }
  const preview = previewJsonBackupMerge(createInitialState(), backupText, options);
  for (const key of KEYS) {
    assert.equal(preview[key], null, `${key} not overwritten`);
  }
  assert.equal(preview.conflicts.length, KEYS.length, 'one conflict per register');
});

test('Tier-1 slice 3: identical sides are silent; an old backup leaves device records untouched', () => {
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
  assert.deepEqual(previewOld.conflicts, [], 'pre-slice-3 backup raises no conflict');
  for (const key of KEYS) assert.equal(previewOld[key], null, `${key} untouched by old backup`);
});

test('Tier-1 slice 3 wiring: app.js exports, snapshots and saves every register', () => {
  const appSource = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  const wiring = {
    easypaisaInbox: ['loadEasypaisaInboxItems()', 'saveEasypaisaInboxItems(pendingBackupPreview.easypaisaInbox)', 'EASYPAISA_INBOX_KEY'],
    offlinePaymentQueue: ['loadOfflinePaymentQueue()', 'saveOfflinePaymentQueue(pendingBackupPreview.offlinePaymentQueue)', 'OFFLINE_PAYMENT_QUEUE_KEY'],
    paymentClaims: ['loadPaymentClaims()', 'savePaymentClaims(pendingBackupPreview.paymentClaims)', 'PAYMENT_CLAIMS_KEY'],
    creditEntries: ['loadCreditEntries()', 'saveCreditEntries(pendingBackupPreview.creditEntries)', 'CREDIT_ENTRIES_KEY'],
    creditApplications: ['loadCreditApplications()', 'saveCreditApplications(pendingBackupPreview.creditApplications)', 'CREDIT_APPLICATIONS_KEY']
  };
  for (const [key, needles] of Object.entries(wiring)) {
    for (const needle of needles) {
      assert.ok(appSource.includes(needle), `${key} wiring present: ${needle}`);
    }
    assert.ok(appSource.includes(`current${cap(key)}Stored`), `${key} stored-flag snapshot present`);
  }
});
