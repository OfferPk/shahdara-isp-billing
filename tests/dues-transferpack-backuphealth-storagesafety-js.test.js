// Dues JS next40 — transfer-pack + backup-health + storage-safety guards.
// Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../transfer-pack.js';
import * as B from '../backup-health.js';
import * as S from '../storage-safety.js';

const cust = (id, amt = 1500, month = '2026-01') => ({
  id, name: 'Pattern ' + id,
  bills: [{ month, payments: [{ amount: amt, date: '2026-01-05' }] }],
});
const packText = (mut) => {
  const p = T.buildTransferPack([cust('c1'), cust('c2', 500, '2026-02')], { exportedAt: '2026-11-04T02:30' });
  if (mut) mut(p);
  p.checksum = B.computeBackupChecksum(p);
  return T.transferPackText(p);
};

test('1 format tag and transfer kind fold case/space, wrong kind refused', () => {
  assert.equal(T.verifyTransferPack(packText((p) => { p.format = ' Shahdara-ISP-Billing-Backup '; })).ok, true);
  assert.equal(T.verifyTransferPack(packText((p) => { p.transfer.kind = ' Device-Transfer '; })).ok, true);
  assert.equal(T.verifyTransferPack(packText((p) => { p.transfer.kind = 'loan'; })).ok, false);
  assert.equal(T.verifyTransferPack(packText((p) => { delete p.transfer.kind; })).ok, false);
});
test('2 format version Urdu digits fold, placeholder/zero/fraction refused', () => {
  assert.equal(T.verifyTransferPack(packText((p) => { p.formatVersion = '۱'; })).ok, true);
  assert.equal(T.verifyTransferPack(packText((p) => { p.formatVersion = '۲'; })).ok, false);
  for (const v of ['version', 0, 1.5, 'false']) {
    assert.equal(T.verifyTransferPack(packText((p) => { p.formatVersion = v; })).ok, false, String(v));
  }
});
test('3 stated counts and months fold Urdu/comma/unsorted/duplicate', () => {
  assert.equal(T.verifyTransferPack(packText((p) => {
    p.transfer.counts = { customers: '۲', bills: '2', payments: '2', amount: '2,000', months: [' 2026-02 ', '2026-01', '2026-01'] };
  })).ok, true);
  assert.equal(T.verifyTransferPack(packText((p) => { p.transfer.counts.customers = '99999999999999999999'; })).ok, false);
});
test('4 duplicate customer id in a pack is refused', () => {
  const text = T.transferPackText(T.buildTransferPack([cust('c1'), cust(' c1 ')], {}));
  assert.equal(T.verifyTransferPack(text).ok, false);
});
test('5 payment amount and bill month fold Urdu/comma, invalid month excluded', () => {
  assert.equal(T.countTransferLedger([cust('c1', '۱,۵۰۰')]).amount, 1500);
  assert.deepEqual(
    T.countTransferLedger([cust('c1', 1, ' ۲۰۲۶-۰۱ '), cust('c2', 1, '2026-13'), cust('c3', 1, '0000-01')]).months,
    ['2026-01']);
});
test('6 exportedAt and deviceLabel placeholders become null', () => {
  assert.equal(T.buildTransferPack([cust('c1')], { exportedAt: 'date' }).exportedAt, null);
  assert.equal(T.buildTransferPack([cust('c1')], { exportedAt: '0000-01-01' }).exportedAt, null);
  assert.equal(T.buildTransferPack([cust('c1')], { deviceLabel: 'device' }).transfer.deviceLabel, null);
});
test('7 filename folds Urdu digits, year 0000 undated; spot-check id equivalence', () => {
  assert.match(T.transferPackFilename('۲۰۲۶-۱۱-۰۴T۰۲:۳۰'), /2026-11-04/);
  assert.match(T.transferPackFilename('0000-01-01'), /undated/);
  assert.equal(T.spotCheckTransfer([cust(' 7 ')], [cust(7)]).match, true);
});
test('8 checksum case/space canonical and repeated BOM stripped', () => {
  const p = JSON.parse(packText());
  p.checksum = ' ' + p.checksum.toUpperCase() + ' ';
  assert.equal(B.verifyBackupChecksum(JSON.stringify(p)).status, 'verified');
  assert.equal(B.verifyBackupChecksum('\ufeff\ufeff' + packText()).status, 'verified');
});
test('9 classify format version folds Urdu/space/leading zero', () => {
  assert.equal(B.classifyBackupFormatVersion({ formatVersion: ' ۱ ' }), 'supported');
  assert.equal(B.classifyBackupFormatVersion({ formatVersion: '01' }), 'supported');
  assert.equal(B.classifyBackupFormatVersion({ formatVersion: '۲' }), 'newer');
  assert.equal(B.classifyBackupFormatVersion({ formatVersion: 'version' }), 'invalid');
});
test('10 countAllPayments guards non-array bills/payments', () => {
  assert.equal(B.countAllPayments({ customers: [
    { bills: { payments: [1] } }, { bills: [{ payments: 'abc' }] }, { bills: [{ payments: [{}, {}] }] },
  ] }), 2);
});
test('11 countPaymentsAfterDate validates dates and folds Urdu digits', () => {
  const state = { customers: [{ bills: [{ payments: [{ date: '2026-99-99' }, { date: '۲۰۲۶-۱۰-۲۷' }, { date: '2026-10-27' }] }] }] };
  assert.equal(B.countPaymentsAfterDate(state, '2026-10-26'), 2);
  assert.equal(B.countPaymentsAfterDate(state, '0000-01-01'), 0);
});
test('12 assess folds payments count and last-export Urdu digits, false stays safe', () => {
  const now = new Date().toISOString();
  assert.equal(B.assessBackupHealth({ lastExportAt: now, paymentsSinceExport: '۱۰' }).status, 'critical');
  assert.equal(B.assessBackupHealth({ lastExportAt: now, paymentsSinceExport: 'false' }).status, 'safe');
  const urdu = now.replace(/[0-9]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]);
  assert.equal(B.assessBackupHealth({ lastExportAt: urdu, paymentsSinceExport: 0 }).status, 'safe');
});
test('13 invalid export time records nothing and never throws', () => {
  assert.equal(B.recordBackupHealthExport({ setItem() {} }, { customers: [] }, 'junk'), null);
  assert.equal(B.createBackupHealthRecord({ customers: [] }, 'junk'), null);
});
test('14 share method folds case/space before recording health', async () => {
  let sets = 0;
  const r = await B.shareBackupOffDevice({
    backupText: packText(), filename: 'x.json', state: { customers: [] },
    storage: { setItem() { sets++; } }, shareFile: async () => ({ method: ' Share ' }),
  });
  assert.equal(sets, 1);
  assert.ok(r.healthRecord);
});
test('15 checksum of circular/BigInt document is null, never throws', () => {
  const o = { a: 1n }; o.self = o;
  assert.equal(B.computeBackupChecksum(o), null);
});
test('16 assessSaveSize folds Urdu/comma bytes and estimate strings', () => {
  assert.equal(S.assessSaveSize('۴,۰۰۰,۰۰۰').warn, true);
  assert.equal(S.assessSaveSize('۱,۰۰۰,۰۰۰', { quota: '۱۰,۰۰۰,۰۰۰', usage: '۹,۵۰۰,۰۰۰' }).warn, true);
  assert.equal(S.assessSaveSize('99999999999999999999').reason, 'unknown');
});
test('17 quota error name/code variants recognised', () => {
  assert.equal(S.isQuotaError({ name: 'quotaexceedederror' }), true);
  assert.equal(S.isQuotaError({ code: '22' }), true);
  assert.equal(S.isQuotaError({ name: 'NS_ERROR_DOM_QUOTA_REACHED' }), true);
  assert.equal(S.isQuotaError(new Error('boom')), false);
});
test('18 snapshot rotation keep guard, kind fold, duplicate/placeholder id dropped', () => {
  const b = [
    { id: 'a', kind: 'Safety', createdAt: '2026-01-03' },
    { id: 'b', kind: 'safety', createdAt: '2026-01-02' },
    { id: 'b', kind: 'safety', createdAt: '2026-01-01' },
    { id: 'id', kind: 'safety', createdAt: '2025-12-31' },
  ];
  assert.deepEqual(S.selectSafetySnapshotsToRotate(b, NaN), []);
  assert.deepEqual(S.selectSafetySnapshotsToRotate(b, -1), []);
  assert.deepEqual(S.selectSafetySnapshotsToRotate(b, '۱'), ['b']);
});
test('19 ledger count guards and live-ledger BOM/version/placeholder/blank', () => {
  assert.equal(S.countLedgerRecords({ customers: [
    { bills: { payments: [1] } }, { bills: [{ payments: 'abc' }] }, { bills: [{ payments: [{}] }] },
  ] }).paymentCount, 1);
  assert.equal(S.verifyLiveLedger('\ufeff' + JSON.stringify({ version: '۱', customers: [{ name: 'Pattern' }] })).status, 'healthy');
  assert.equal(S.verifyLiveLedger(JSON.stringify({ version: 1, customers: [{ name: 'name' }] })).status, 'corrupt');
  assert.equal(S.verifyLiveLedger('   ').status, 'empty');
});
test('20 recovery candidates dedupe duplicate id, keep newest', () => {
  const t = packText();
  const r = S.rankRecoveryCandidates([
    { id: 'x1', createdAt: '2026-01-02', backupText: t },
    { id: 'x1', createdAt: '2026-01-01', backupText: t },
  ]);
  assert.equal(r.length, 1);
  assert.equal(r[0].id, 'x1');
});
