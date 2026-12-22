/**
 * Phase 3 — off-device backup + dry-run restore preview.
 * Asserts from the prepared lists (support 5/6/8/12/13 + support-7
 * topics: shared busy lock, checksum-blocked share, snapshot gate).
 * Pattern-fake data only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  createInitialState, addCustomer, saveBillMonth, addPayment,
  createJsonBackup, previewJsonBackupMerge,
  exportedAtPktValue, backupFilenameFor, backupActualTotals, classifyBackupIntegrity
} from '../core.js';
import {
  assessBackupHealth, shareBackupOffDevice, weeklyBackupBannerState,
  verifyBackupChecksum, computeBackupChecksum, BACKUP_HEALTH_KEY
} from '../backup-health.js';
import { shareJsonBackupFile } from '../backup-store.js';
import { summarizeBackup } from '../backup-verification.js';
import { selectSafetySnapshotsToRotate } from '../storage-safety.js';

const REF = new Date('2026-12-22T09:01:37.000Z'); // 14:01:37 PKT
const appSrc = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const indexSrc = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const navSrc = readFileSync(new URL('../nav-language.js', import.meta.url), 'utf8');

function fakeState() {
  let state = createInitialState();
  state = addCustomer(state, 'Pattern Fake One', REF);
  const id = state.customers[0].id;
  state = saveBillMonth(state, id, { month: '2026-12', dueAmount: 1000, status: 'pending' }, REF);
  state = addPayment(state, id, '2026-12', { date: '2026-12-10', amount: '500', method: 'Cash' }, REF);
  return state;
}
const fakeStorage = () => {
  const map = new Map();
  return { getItem: k => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)), removeItem: k => map.delete(k), _map: map };
};

// --- filename / one instant (support 12) ---
test('filename, exportedAt, exportedAtPkt are one PKT instant with seconds', () => {
  assert.equal(backupFilenameFor(REF), 'shahdara-isp-billing-backup-2026-12-22T14-01-37-PKT.json');
  assert.equal(backupFilenameFor(REF, true), 'shahdara-isp-billing-encrypted-backup-2026-12-22T14-01-37-PKT.json');
  assert.equal(exportedAtPktValue(REF), '2026-12-22T14:01:37+05:00 (PKT)');
  const doc = JSON.parse(createJsonBackup(fakeState(), REF));
  assert.equal(doc.exportedAt, '2026-12-22T14:01'); // legacy shape untouched
  assert.equal(doc.exportedAt.slice(0, 16), doc.exportedAtPkt.slice(0, 16));
  assert.ok(!backupFilenameFor(REF).includes(':'));
});
test('midnight/year edges and invalid instant never produce NaN', () => {
  assert.match(backupFilenameFor(new Date('2026-12-22T19:00:05.000Z')), /2026-12-23T00-00-05-PKT/);
  assert.match(backupFilenameFor(new Date('2026-12-31T19:00:01.000Z')), /2027-01-01T00-00-01-PKT/);
  assert.ok(!backupFilenameFor(new Date('junk')).includes('NaN'));
  const names = [REF, new Date(REF.getTime() + 15000)].map(d => backupFilenameFor(d));
  assert.notEqual(names[0], names[1]);
  assert.deepEqual([...names].sort(), names); // lexical order = time order
});
test('fallback share filename is PKT seconds, never UTC date-only', async () => {
  const legacy = JSON.parse(createJsonBackup(fakeState(), REF));
  delete legacy.checksum;
  const result = await shareJsonBackupFile({ backupText: JSON.stringify(legacy), shareApi: null, canShareApi: null });
  assert.match(result.filename, /^shahdara-isp-billing-backup-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-PKT\.json$/);
});

// --- integrity summary (support 8) ---
test('integrity counts, actual sections, checksum covers the summary', () => {
  const text = createJsonBackup(fakeState(), REF, { installRequests: [{ id: 'inst-1', requesterName: 'Pattern Fake', requestDate: '2026-12-02', amountPaid: 0, payMethod: 'cash' }] });
  const doc = JSON.parse(text);
  assert.equal(doc.integrity.customersCount, 1);
  assert.equal(doc.integrity.paymentsCount, 1);
  assert.equal(doc.integrity.receiptsCount, doc.integrity.paymentsCount);
  assert.equal(doc.integrity.installationsCount, 1);
  assert.equal(doc.integrity.sectionsCount, Object.keys(doc.settings).length);
  assert.notEqual(doc.integrity.sectionsCount, 77);
  assert.equal(doc.integrity.exportedAtPkt, doc.exportedAtPkt);
  assert.equal(verifyBackupChecksum(text).status, 'verified');
  const tampered = JSON.parse(text); tampered.integrity.customersCount = 99;
  assert.equal(verifyBackupChecksum(JSON.stringify(tampered)).status, 'mismatch');
});
test('empty ledger integrity is all zero, no warning', () => {
  const doc = JSON.parse(createJsonBackup(createInitialState(), REF));
  assert.deepEqual(
    [doc.integrity.customersCount, doc.integrity.paymentsCount, doc.integrity.installationsCount, doc.integrity.sectionsCount],
    [0, 0, 0, 0]);
  const preview = previewJsonBackupMerge(createInitialState(), JSON.stringify(doc));
  assert.equal(preview.integrityStatus, 'matched');
});
test('one counting rule: duplicate customer/payment ids count once', () => {
  const totals = backupActualTotals({ customers: [
    { id: 'a', bills: [{ month: '2026-12', payments: [{ id: 'p1' }, { id: 'p1' }] }] },
    { id: 'a', bills: [{ month: '2026-12', payments: [{ id: 'p2' }] }] }
  ] }, {});
  assert.equal(totals.customersCount, 1);
  assert.equal(totals.paymentsCount, 1);
});
test('preview: matched summary, exact totals, formatVersion, dry-run fields', () => {
  const text = createJsonBackup(fakeState(), REF);
  const preview = previewJsonBackupMerge(createInitialState(), text);
  assert.equal(preview.integrityStatus, 'matched');
  assert.deepEqual(preview.integrityMismatches, []);
  assert.equal(preview.actualTotals.customersCount, 1);
  assert.equal(preview.actualTotals.receiptsCount, 1);
  assert.equal(preview.formatVersion, 1);
  assert.equal(preview.exportedAtPkt, '2026-12-22T14:01:37+05:00 (PKT)');
  assert.equal(preview.canApply, true);
  // Heading 3 recounted from merged state; auto-bill zero reported.
  assert.equal(preview.afterTotals.customersCount, 1);
  assert.equal(preview.afterTotals.paymentsCount, 1);
  assert.equal(preview.counts.identitySkippedCustomers, 0);
  assert.equal(typeof preview.autoBillPreview.count, 'number');
});
test('preview: one count mismatch warns with both numbers, apply not blocked', () => {
  const doc = JSON.parse(createJsonBackup(fakeState(), REF));
  doc.integrity.customersCount = 12;
  doc.checksum = computeBackupChecksum(doc); // honest file, wrong summary
  const preview = previewJsonBackupMerge(createInitialState(), JSON.stringify(doc));
  assert.equal(preview.integrityStatus, 'mismatch');
  assert.deepEqual(preview.integrityMismatches, [{ key: 'customersCount', summary: 12, actual: 1 }]);
  assert.equal(preview.actualTotals.customersCount, 1);
  assert.equal(preview.canApply, true);
});
test('preview: all counts mismatch keeps order; unreadable summary warns safely', () => {
  const actual = { customersCount: 1, paymentsCount: 1, receiptsCount: 1, installationsCount: 0, sectionsCount: 0 };
  const all = classifyBackupIntegrity({ customersCount: 9, paymentsCount: 9, receiptsCount: 9, installationsCount: 9, sectionsCount: 9 }, actual);
  assert.deepEqual(all.mismatches.map(m => m.key), Object.keys(actual));
  assert.equal(classifyBackupIntegrity({ customersCount: -5 }, actual).status, 'unreadable');
  assert.equal(classifyBackupIntegrity({ customersCount: 'ten' }, actual).status, 'unreadable');
  assert.equal(classifyBackupIntegrity(undefined, actual).status, 'missing');
});
test('preview: legacy file (no integrity, no checksum) restores, no count warning', () => {
  const doc = JSON.parse(createJsonBackup(fakeState(), REF));
  delete doc.integrity; delete doc.checksum; delete doc.exportedAtPkt;
  const preview = previewJsonBackupMerge(createInitialState(), JSON.stringify(doc));
  assert.equal(preview.integrityStatus, 'missing');
  assert.equal(preview.exportedAtPkt, null);
  assert.equal(preview.checksumStatus, 'unverified');
  assert.equal(preview.canApply, true);
});
test('preview: checksum mismatch blocks apply and suppresses count warning', () => {
  const doc = JSON.parse(createJsonBackup(fakeState(), REF));
  doc.integrity.customersCount = 12; // no re-stamp: checksum now wrong
  const preview = previewJsonBackupMerge(createInitialState(), JSON.stringify(doc));
  assert.equal(preview.checksumStatus, 'mismatch');
  assert.equal(preview.canApply, false);
  assert.equal(preview.integrityStatus, 'blocked-checksum');
  assert.deepEqual(preview.integrityMismatches, []);
});
test('summarizeBackup carries the same totals and verdict', () => {
  const summary = summarizeBackup(createJsonBackup(fakeState(), REF));
  assert.equal(summary.ok, true);
  assert.equal(summary.receipts, summary.payments);
  assert.equal(summary.installations, 0);
  assert.equal(summary.integrityStatus, 'matched');
  assert.equal(summary.exportedAtPkt, '2026-12-22T14:01:37+05:00 (PKT)');
});

// --- checksum-blocked share (support 7 topic) ---
test('share: checksum mismatch never shares and never marks health safe', async () => {
  const doc = JSON.parse(createJsonBackup(fakeState(), REF));
  doc.state.nextCustomerNumber = 999;
  const storage = fakeStorage();
  let shareCalled = false;
  const result = await shareBackupOffDevice({
    backupText: JSON.stringify(doc), filename: 'b.json', state: fakeState(), storage,
    shareFile: async () => { shareCalled = true; return { method: 'share' }; }
  });
  assert.equal(result.method, 'blocked-checksum');
  assert.equal(shareCalled, false);
  assert.equal(storage.getItem(BACKUP_HEALTH_KEY), null);
  const direct = await shareJsonBackupFile({ backupText: JSON.stringify(doc), filename: 'b.json', shareApi: null, canShareApi: null });
  assert.equal(direct.method, 'blocked-checksum');
});
test('share: legacy no-checksum file still shares and records health', async () => {
  const doc = JSON.parse(createJsonBackup(fakeState(), REF));
  delete doc.checksum;
  const storage = fakeStorage();
  const result = await shareBackupOffDevice({
    backupText: JSON.stringify(doc), filename: 'b.json', state: fakeState(), storage,
    shareFile: async () => ({ method: 'share' })
  });
  assert.equal(result.method, 'share');
  assert.ok(storage.getItem(BACKUP_HEALTH_KEY));
});

// --- weekly banner (support 6) ---
test('banner: exactly 8 complete days, not 7d23:59', () => {
  const now = new Date('2026-12-22T05:00:00.000Z');
  const at = ms => new Date(now.getTime() - ms).toISOString();
  const day = 24 * 3600 * 1000;
  assert.equal(weeklyBackupBannerState({ lastExportAt: at(7 * day), now, todayPkt: '2026-12-22' }).show, false);
  assert.equal(weeklyBackupBannerState({ lastExportAt: at(8 * day - 60000), now, todayPkt: '2026-12-22' }).show, false);
  const eight = weeklyBackupBannerState({ lastExportAt: at(8 * day), now, todayPkt: '2026-12-22' });
  assert.equal(eight.show, true); assert.equal(eight.days, 8);
  assert.equal(weeklyBackupBannerState({ lastExportAt: at(21 * day), now, todayPkt: '2026-12-22' }).days, 21);
});
test('banner: never/corrupt/future show; dismiss is one PKT day; fresh clears', () => {
  const now = new Date('2026-12-22T05:00:00.000Z');
  assert.equal(weeklyBackupBannerState({ lastExportAt: null, now, todayPkt: '2026-12-22' }).reason, 'never');
  assert.equal(weeklyBackupBannerState({ lastExportAt: 'not-a-date', now, todayPkt: '2026-12-22' }).reason, 'corrupt');
  assert.equal(weeklyBackupBannerState({ lastExportAt: '2026-12-23T05:00:00.000Z', now, todayPkt: '2026-12-22' }).reason, 'future');
  const stale = '2026-12-01T05:00:00.000Z';
  assert.equal(weeklyBackupBannerState({ lastExportAt: stale, now, dismissedOn: '2026-12-22', todayPkt: '2026-12-22' }).show, false);
  assert.equal(weeklyBackupBannerState({ lastExportAt: stale, now, dismissedOn: '2026-12-22', todayPkt: '2026-12-23' }).show, true);
  assert.equal(weeklyBackupBannerState({ lastExportAt: now.toISOString(), now, dismissedOn: '2026-12-22', todayPkt: '2026-12-22' }).reason, 'fresh');
});

// --- health badge (support 5) ---
test('health boundaries unchanged; future carries its own reason', () => {
  const now = new Date('2026-12-22T05:00:00.000Z');
  const at = h => new Date(now.getTime() - h * 3600 * 1000).toISOString();
  assert.equal(assessBackupHealth({ lastExportAt: at(23), paymentsSinceExport: 0, now }).status, 'safe');
  assert.equal(assessBackupHealth({ lastExportAt: at(24), paymentsSinceExport: 0, now }).status, 'due');
  assert.equal(assessBackupHealth({ lastExportAt: at(72), paymentsSinceExport: 0, now }).status, 'due');
  assert.equal(assessBackupHealth({ lastExportAt: at(73), paymentsSinceExport: 0, now }).status, 'critical');
  assert.equal(assessBackupHealth({ lastExportAt: at(2), paymentsSinceExport: 9, now }).status, 'safe');
  assert.equal(assessBackupHealth({ lastExportAt: at(2), paymentsSinceExport: 10, now }).status, 'critical');
  const future = assessBackupHealth({ lastExportAt: new Date(now.getTime() + 25 * 3600 * 1000).toISOString(), paymentsSinceExport: 0, now });
  assert.equal(future.status, 'critical'); assert.equal(future.reason, 'future');
  assert.ok(!JSON.stringify(future).includes('Attention'));
});

// --- pinned snapshot + wiring pins (support 7 topics, source level) ---
test('pinned pre-restore snapshot is never rotated away', () => {
  const backups = Array.from({ length: 8 }, (_, i) => ({ id: `s${i}`, kind: 'safety', createdAt: `2026-12-${String(10 + i)}T00:00:00.000Z`, ...(i === 0 ? { pinned: true } : {}) }));
  const rotate = selectSafetySnapshotsToRotate(backups, 5);
  assert.ok(!rotate.includes('s0'));
  assert.ok(rotate.length > 0);
});
test('app wiring: shared lock, banner, dry-run, snapshot gate, one instant', () => {
  for (const needle of [
    'withBackupExportLock', 'weeklyBackupBanner', 'BACKUP_BANNER_DISMISSED_KEY',
    'bkup_preview_dryrun', 'createSafetySnapshot({ pinned: true })',
    'bkup_snapshot_gate_stopped', 'bkup_preview_after_title', 'bkup_preview_autobill_zero', 'bkup_preview_identity_skipped', 'bkup_apply_after_note', 'uniqueBackupFilename(instant)',
    'uniqueBackupFilename(instant, true)', "result.method === 'blocked-checksum'"
  ]) assert.ok(appSrc.includes(needle), needle);
  for (const id of ['weeklyBackupBanner', 'weeklyBackupDownloadBtn', 'weeklyBackupShareBtn', 'weeklyBackupBannerDismiss', 'jsonBackupTotalsTitle', 'jsonBackupDryRunNote']) {
    assert.ok(indexSrc.includes(`id="${id}"`), id);
  }
  // five filename sites share the one-instant helper; no minute stamp left
  assert.ok(!appSrc.includes("localDateTime().replace(/[^0-9T]/g, '-')"));
  // Chief 1-2-1-1-1 Q1 hard stop: no apply-without-copy confirm path.
  assert.ok(!appSrc.includes('bkup_snapshot_gate_confirm'));
  assert.ok(appSrc.includes("if (!preRestoreSnapshot) { toast(t('bkup_snapshot_gate_stopped')); return; }"));
  for (const id of ['jsonBackupAfterTitle', 'jsonBackupAfterCounts', 'jsonBackupAutoBillNote', 'jsonBackupIdentitySkipped']) {
    assert.ok(indexSrc.includes(`id="${id}"`), id);
  }
});
test('i18n parity for every Phase 3 key; Due has one Urdu name', () => {
  const keys = [...navSrc.matchAll(/^\s+(bkup_(?:banner|preview|health_title_future|share_blocked|snapshot_gate|apply_snapshot)[a-z_]*):/gm)].map(m => m[1]);
  const counts = {};
  for (const key of keys) counts[key] = (counts[key] ?? 0) + 1;
  for (const [key, count] of Object.entries(counts)) assert.equal(count, 2, key);
  assert.ok(Object.keys(counts).length >= 30);
  assert.ok(navSrc.includes("brief_backup_due: 'واجب'"));
  assert.ok(!navSrc.includes('Attention'));
});
