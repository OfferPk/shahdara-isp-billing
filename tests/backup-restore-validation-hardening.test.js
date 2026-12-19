/**
 * Backup restore validation hardening (Slot6y, local-only slice after
 * the Tier-1 section slices 1-5): the sections a backup carries are
 * only as safe as the gate that lets a file back in. Probe-verified
 * gaps this fence pins shut, all with synthetic data:
 *
 * 1. A checksum field that is PRESENT but malformed ("", null, 0,
 *    false, {}, []) used to read as 'unverified' — the legacy verdict
 *    — so a tampered payment still previewed canApply true under an
 *    "older backup" warning. Legacy means the field is ABSENT; a
 *    malformed present field is corruption/tamper evidence and must
 *    read 'mismatch' (apply-blocked, delta-refused).
 * 2. A present-but-junk formatVersion (0, -5, "abc", null, true)
 *    silently coerced to version 1. The app only ever wrote 1 and a
 *    legacy backup simply lacks the field, so junk now throws a
 *    clear error in BOTH the standard preview and the delta gate,
 *    while missing/1/"1" keep importing and newer numbers keep the
 *    "newer than supported" error.
 * 3. A valid backup carrying one leading UTF-8 BOM (editor re-save,
 *    pasted sync code) threw "not valid JSON". The BOM is an
 *    encoding marker outside the checksummed document, so exactly
 *    one is stripped on every parse path.
 * 4. A last-export stamp far in the future read Backup Health as
 *    Safe forever (age clamped at zero), silencing the export
 *    reminder. Past a day of future skew it now reads Critical;
 *    small clock drift keeps the old clamped behaviour.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialState, addCustomer, saveBillMonth, addPayment,
  createJsonBackup, previewJsonBackupMerge
} from '../core.js';
import { verifyBackupChecksum, assessBackupHealth } from '../backup-health.js';
import { verifyDeltaMergeBackup } from '../delta-merge-sync.js';
import { inspectBackupFileHeader } from '../qa-backup-csv-import.js';
import { isEncryptedBackupPayload } from '../backup-store.js';
import { summarizeBackup, verifyBackup } from '../backup-verification.js';

const REF = new Date('2026-10-15T12:00:00+05:00');

function dummyBackupText() {
  let state = addCustomer(createInitialState(), 'Dummy Hardening Customer', REF);
  const customerId = state.customers[0].id;
  state = saveBillMonth(state, customerId, { month: '2026-10', dueAmount: 3000, status: 'pending' }, REF);
  state = addPayment(state, customerId, '2026-10', { date: '2026-10-10', amount: '1000', method: 'Cash' }, REF);
  return createJsonBackup(state, REF, {});
}

const mutated = (backupText, mutate) => {
  const document = JSON.parse(backupText);
  mutate(document);
  return JSON.stringify(document);
};
const tamperPayment = (document) => {
  document.state.customers[0].bills[0].payments[0].amount = 9000;
};

test('hardening: a present-but-malformed checksum is a mismatch and apply-blocks the tampered backup', () => {
  const backupText = dummyBackupText();
  for (const malformed of ['', null, 0, false, {}, [], 'crc32:XYZ', 'deadbeef']) {
    const text = mutated(backupText, (document) => {
      tamperPayment(document);
      document.checksum = malformed;
    });
    assert.equal(verifyBackupChecksum(text).status, 'mismatch',
      `checksum ${JSON.stringify(malformed)} reads mismatch, not legacy`);
    const preview = previewJsonBackupMerge(createInitialState(), text, {});
    assert.equal(preview.checksumStatus, 'mismatch');
    assert.equal(preview.canApply, false,
      `tampered backup with checksum ${JSON.stringify(malformed)} cannot apply`);
    assert.equal(verifyDeltaMergeBackup(text).status, 'mismatch',
      'delta gate refuses it as a mismatch too');
  }
});

test('hardening: legacy (absent checksum) and valid backups keep their exact verdicts', () => {
  const backupText = dummyBackupText();

  const valid = previewJsonBackupMerge(createInitialState(), backupText, {});
  assert.equal(valid.checksumStatus, 'verified');
  assert.equal(valid.canApply, true);
  assert.equal(verifyDeltaMergeBackup(backupText).ok, true);

  const legacyText = mutated(backupText, (document) => { delete document.checksum; });
  assert.equal(verifyBackupChecksum(legacyText).status, 'unverified');
  const legacy = previewJsonBackupMerge(createInitialState(), legacyText, {});
  assert.equal(legacy.checksumStatus, 'unverified');
  assert.equal(legacy.canApply, true, 'a true legacy backup still imports with its warning');
  assert.equal(verifyDeltaMergeBackup(legacyText).status, 'unverified',
    'delta still refuses legacy backups, unchanged');

  const tamperedText = mutated(backupText, tamperPayment);
  const tampered = previewJsonBackupMerge(createInitialState(), tamperedText, {});
  assert.equal(tampered.checksumStatus, 'mismatch');
  assert.equal(tampered.canApply, false, 'a wrong checksum value still apply-blocks');
});

test('hardening: junk formatVersion throws clearly on both restore paths; legacy and newer are unchanged', () => {
  const backupText = dummyBackupText();

  for (const junk of [0, -5, 'abc', null, true, [], {}]) {
    const text = mutated(backupText, (document) => {
      document.formatVersion = junk;
      delete document.checksum;
    });
    assert.throws(
      () => previewJsonBackupMerge(createInitialState(), text, {}),
      /Backup format version is invalid\. No local data has changed\./,
      `formatVersion ${JSON.stringify(junk)} is rejected, not coerced to 1`);
    const gate = verifyDeltaMergeBackup(text);
    assert.equal(gate.ok, false);
    assert.match(gate.error, /Backup format version is invalid\./);
  }

  // 1.5 is not a version any app wrote: the Dues transfer/backup batch
  // classifies non-integer versions as invalid (not newer), so it sits
  // with the junk values above in spirit; only whole newer versions
  // keep the newer verdict.
  for (const newer of [2, '2']) {
    const text = mutated(backupText, (document) => { document.formatVersion = newer; });
    assert.throws(
      () => previewJsonBackupMerge(createInitialState(), text, {}),
      /Backup format version is newer than supported by this app\./);
    assert.match(verifyDeltaMergeBackup(text).error, /newer than supported/);
  }

  const fractional = mutated(backupText, (document) => {
    document.formatVersion = 1.5; delete document.checksum;
  });
  assert.throws(
    () => previewJsonBackupMerge(createInitialState(), fractional, {}),
    /Backup format version is invalid\. No local data has changed\./);
  assert.match(verifyDeltaMergeBackup(fractional).error, /invalid/);

  // Missing (legacy), numeric 1 and string "1" all keep importing.
  // The checksum is dropped for the mutated copies so the version
  // verdict is what is being judged, exactly like a legacy file.
  for (const mutate of [
    (document) => { delete document.formatVersion; delete document.checksum; },
    (document) => { document.formatVersion = 1; delete document.checksum; },
    (document) => { document.formatVersion = '1'; delete document.checksum; }
  ]) {
    const preview = previewJsonBackupMerge(createInitialState(), mutated(backupText, mutate), {});
    assert.equal(preview.canApply, true);
    assert.equal(preview.checksumStatus, 'unverified');
  }
});

test('hardening: one leading UTF-8 BOM does not turn a valid backup into "not valid JSON"', () => {
  const backupText = dummyBackupText();
  const bomText = `\uFEFF${backupText}`;
  assert.equal(verifyBackupChecksum(bomText).status, 'verified',
    'the checksum covers the document, not the encoding marker');
  const preview = previewJsonBackupMerge(createInitialState(), bomText, {});
  assert.equal(preview.checksumStatus, 'verified');
  assert.equal(preview.canApply, true);
  assert.equal(verifyDeltaMergeBackup(bomText).ok, true);

  // Every other backup-text parse route judges the BOM the same way,
  // or the file-input pre-flight would reject what the preview accepts.
  const inspection = inspectBackupFileHeader(bomText);
  assert.equal(inspection.valid, true, 'file/sync-code pre-flight accepts the BOM backup');
  assert.equal(inspection.customerCount, 1);
  const summary = summarizeBackup(bomText);
  assert.equal(summary.ok, true);
  assert.equal(summary.checksumStatus, 'verified');
  assert.equal(verifyBackup(bomText, createInitialState()).verified, true);
  const encryptedText = JSON.stringify({
    format: 'shahdara-isp-billing-encrypted-backup',
    formatVersion: 1, ciphertext: 'dummy', salt: 'dummy', iv: 'dummy'
  });
  assert.equal(isEncryptedBackupPayload(`\uFEFF${encryptedText}`), true,
    'encrypted-envelope detection accepts the BOM envelope');
  assert.equal(inspectBackupFileHeader(`\uFEFF${encryptedText}`).encrypted, true);

  // Two BOMs: some editors/transfer tools stack encoding markers, so
  // the Dues transfer/backup batch strips every leading BOM in
  // stripBackupBom and the double-BOM backup imports like the single.
  const doubleBomPreview = previewJsonBackupMerge(
    createInitialState(), `\uFEFF${bomText}`, {});
  assert.equal(doubleBomPreview.checksumStatus, 'verified');
  assert.equal(doubleBomPreview.canApply, true);
});

test('hardening: partial and corrupt files keep their clear no-change errors', () => {
  const backupText = dummyBackupText();
  for (const corrupt of [
    backupText.slice(0, Math.floor(backupText.length / 2)),
    '',
    '  \n',
    '[]',
    'null',
    '"hi"',
    `${backupText} junk`
  ]) {
    assert.throws(
      () => previewJsonBackupMerge(createInitialState(), corrupt, {}),
      /No local data has changed\./,
      `corrupt input ${JSON.stringify(corrupt.slice(0, 24))} fails clearly`);
  }
});

test('hardening: a far-future last-export stamp cannot silence the backup reminder', () => {
  const hourMs = 60 * 60 * 1000;
  const at = (offsetMs) => new Date(REF.getTime() + offsetMs).toISOString();

  const farFuture = assessBackupHealth({ lastExportAt: at(25 * hourMs), paymentsSinceExport: 0, now: REF });
  assert.equal(farFuture.status, 'critical');
  assert.match(farFuture.title, /in the future/);
  assert.equal(farFuture.pulse, true);

  // Small clock drift keeps the clamped-age Safe reading.
  assert.equal(
    assessBackupHealth({ lastExportAt: at(1 * hourMs), paymentsSinceExport: 0, now: REF }).status,
    'safe');
  assert.equal(
    assessBackupHealth({ lastExportAt: at(-1 * hourMs), paymentsSinceExport: 0, now: REF }).status,
    'safe');

  // The standing thresholds are untouched.
  assert.equal(
    assessBackupHealth({ lastExportAt: null, paymentsSinceExport: 0, now: REF }).status,
    'critical', 'never exported stays critical');
  assert.equal(
    assessBackupHealth({ lastExportAt: 'junk', paymentsSinceExport: 0, now: REF }).status,
    'critical', 'an unreadable stamp stays critical');
  assert.equal(
    assessBackupHealth({ lastExportAt: at(-1 * hourMs), paymentsSinceExport: 10, now: REF }).status,
    'critical', '10 payments since export stays critical');
  assert.equal(
    assessBackupHealth({ lastExportAt: at(-2 * 24 * hourMs), paymentsSinceExport: 0, now: REF }).status,
    'due', 'a 2-day-old export stays due');
});
