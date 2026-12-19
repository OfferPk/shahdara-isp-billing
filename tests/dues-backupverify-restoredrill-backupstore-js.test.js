// Dues List JS batch (next41): backup-verification + restore-drill +
// backup-store guards. Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeBackup, verifyBackup, describeRestoreChanges, destructiveActionContract } from '../backup-verification.js';
import { normalizeDate, normalizeDrill, normalizeDrillList, failedDrillsOpen, drillCsv, drillHtml } from '../restore-drill.js';
import { normalizeBackupFrequency, isAutomaticBackupDue, assessBackupStorage, formatBytes, calculateBackupAge, sanitizeKhataDoctorCache, isEncryptedBackupPayload } from '../backup-store.js';

const doc = (customers, extra = {}) => JSON.stringify({ format: 'shahdara-isp-billing-backup', formatVersion: 1, state: { customers }, ...extra });
const cust = (id, bills = []) => ({ id, customerNumber: 1, name: 'Pattern Fake', bills });
const bill = (month, payments = []) => ({ month, payments });

test('Urdu-digit newer format version and boolean version are refused, never read as v1', () => {
  assert.equal(summarizeBackup(doc([], { formatVersion: '۲' })).ok, false);
  assert.equal(summarizeBackup(doc([], { formatVersion: true })).ok, false);
  assert.equal(summarizeBackup(doc([], { formatVersion: '0x1' })).ok, false);
  assert.equal(summarizeBackup(doc([])).ok, true);
});

test('strict money: grouped and Urdu amounts count, boolean/hex/negative do not', () => {
  const summary = summarizeBackup(doc([cust('c1', [bill('2026-10', [
    { id: 'p1', amount: '1,500' }, { id: 'p2', amount: '۵۰۰' },
    { id: 'p3', amount: true }, { id: 'p4', amount: '0x10' }, { id: 'p5', amount: -700 },
  ])])]));
  assert.equal(summary.amount, 2000);
});

test('duplicate payment id counts once in the summary', () => {
  const summary = summarizeBackup(doc([cust('c1', [bill('2026-10', [
    { id: 'p1', amount: 1500 }, { id: 'p1', amount: 1500 },
  ])])]));
  assert.equal(summary.payments, 1);
  assert.equal(summary.amount, 1500);
});

test('impossible months are not listed and Urdu months fold', () => {
  const summary = summarizeBackup(doc([cust('c1', [bill('2026-13'), bill('garbage'), bill('۲۰۲۶-۱۰'), bill('0000-01')])]));
  assert.deepEqual(summary.months, ['2026-10']);
});

test('duplicate and junk customers count once', () => {
  const summary = summarizeBackup(doc([
    cust('c1', [bill('2026-10', [{ id: 'p1', amount: 100 }])]),
    cust('c1', [bill('2026-10', [{ id: 'p1', amount: 100 }])]),
    null, 'junk',
  ]));
  assert.equal(summary.customers, 1);
  assert.equal(summary.amount, 100);
});

test('wouldAdd dedupes duplicate backup customers and lists id-less customers', () => {
  const report = verifyBackup(doc([cust('c9'), cust('c9'), { name: 'No Id Fake', bills: [] }]),
    { customers: [{ name: 'Local No Id', bills: [] }] });
  assert.equal(report.wouldAdd.customers.filter(c => c.id === 'c9').length, 1);
  assert.ok(report.wouldAdd.customers.some(c => c.name === 'No Id Fake'));
});

test('numeric and string payment ids are one identity; placeholder id is unkeyed', () => {
  const report = verifyBackup(
    doc([cust('c1', [bill('2026-10', [{ id: 5, amount: 100 }, { id: 'N/A', amount: 50 }])])]),
    { customers: [cust('c1', [bill('2026-10', [{ id: '5', amount: 100 }, { id: 'N/A', amount: 999 }])])] });
  assert.deepEqual(report.wouldAdd.payments, { count: 1, amount: 50 });
});

test('restore diff does not double count a duplicated merged customer and counts unkeyed payments', () => {
  const current = { customers: [cust('c1', [bill('2026-10', [{ amount: 100 }])])] };
  const merged = { customers: [
    cust('c1', [bill('2026-10', [{ amount: 100 }, { amount: 200 }])]),
    cust('c1', [bill('2026-10', [{ amount: 100 }, { amount: 200 }])]),
  ] };
  const changes = describeRestoreChanges(current, merged);
  assert.equal(changes.addedPayments, 1);
  assert.equal(changes.addedPaymentsAmount, 200);
});

test('destructive contract lookup is prototype-safe and folds case/space', () => {
  assert.equal(destructiveActionContract('__proto__'), null);
  assert.equal(destructiveActionContract('constructor'), null);
  assert.equal(destructiveActionContract(' Customer-Delete ')?.action, 'customer-delete');
});

test('drill date folds Urdu digits and refuses year 0000', () => {
  assert.equal(normalizeDate('۲۰۲۶-۱۰-۰۵'), '2026-10-05');
  assert.equal(normalizeDate('0000-01-01'), null);
});

test('placeholder and invisible drill fields are refused', () => {
  assert.equal(normalizeDrill({ id: 'N/A', drillDate: '2026-10-05', backupRef: 'b.json', practisedBy: 'Saad' }), null);
  assert.equal(normalizeDrill({ id: 'RD-1', drillDate: '2026-10-05', backupRef: '-', practisedBy: 'unknown' }), null);
  assert.equal(normalizeDrill({ id: 'RD-1', drillDate: '2026-10-05', backupRef: 'b.json', practisedBy: '​‮' }), null);
});

test('a placeholder follow-up does not close a failed drill', () => {
  const list = [{ id: 'RD-1', drillDate: '2026-10-05', backupRef: 'b.json', practisedBy: 'Saad', outcome: 'failed', followUpNote: 'N/A' }];
  assert.equal(failedDrillsOpen(list).length, 1);
});

test('drill CSV guards formulas and strips carriage returns', () => {
  const csv = drillCsv([{ id: '=cmd', drillDate: '2026-10-05', backupRef: 'b.json', practisedBy: 'Saad', outcome: 'failed', issuesFound: 'x\ry' }]);
  assert.ok(csv.includes("'=cmd"));
  assert.ok(!csv.includes('\r'));
});

test('drill HTML escapes single quotes', () => {
  const html = drillHtml({ id: 'RD-1', drillDate: '2026-10-05', backupRef: "a'b.json", practisedBy: 'Saad', outcome: 'success' });
  assert.ok(html.includes('&#39;'));
});

test('duplicate drill id case/space variant is deduped', () => {
  const list = normalizeDrillList([
    { id: 'RD-1', drillDate: '2026-10-05', backupRef: 'b.json', practisedBy: 'Saad' },
    { id: ' rd-1 ', drillDate: '2026-10-06', backupRef: 'c.json', practisedBy: 'Other' },
  ]);
  assert.equal(list.length, 1);
});

test('backup frequency folds case and surrounding space', () => {
  assert.equal(normalizeBackupFrequency(' Daily '), 'daily');
  assert.equal(normalizeBackupFrequency('WEEKLY'), 'weekly');
  assert.equal(normalizeBackupFrequency('never'), 'weekly');
});

test('a future-dated last backup is due and its age is danger, never healthy', () => {
  const now = new Date('2026-10-18T14:00:00.000Z');
  assert.equal(isAutomaticBackupDue('2027-01-01T00:00:00.000Z', 'daily', now), true);
  assert.equal(calculateBackupAge('2027-01-01T00:00:00.000Z', now).level, 'danger');
});

test('storage assessment and formatBytes refuse boolean/array/hex numbers', () => {
  assert.throws(() => assessBackupStorage(true, { usage: 0, quota: 1000 }), /invalid/);
  assert.equal(assessBackupStorage(1000, { usage: 0, quota: '0x100000' }).checked, false);
  assert.equal(formatBytes(true), '0 B');
  assert.equal(formatBytes([512]), '0 B');
  assert.equal(formatBytes('1536'), '1.5 KB');
  assert.equal(formatBytes(512.6), '513 B');
});

test('khata doctor cache refuses prototype ids and non-strict cents', () => {
  const cache = sanitizeKhataDoctorCache({ balances: JSON.parse('{"__proto__":{"balanceCents":100},"c1":{"balanceCents":true},"c2":{"balanceCents":"0x10"},"c3":{"balanceCents":500}}') });
  assert.equal(Object.hasOwn(cache.balances, '__proto__'), false);
  assert.equal(cache.balances.c1, undefined);
  assert.equal(cache.balances.c2, undefined);
  assert.equal(cache.balances.c3.balanceCents, 500);
  assert.equal({}.balanceCents, undefined);
});

test('encrypted payload refuses empty key material and a newer version', () => {
  const enc = { format: 'shahdara-isp-billing-encrypted-backup', formatVersion: 1, ciphertext: 'abc', salt: 's', iv: 'i' };
  assert.equal(isEncryptedBackupPayload(enc), true);
  assert.equal(isEncryptedBackupPayload({ ...enc, ciphertext: '  ' }), false);
  assert.equal(isEncryptedBackupPayload({ ...enc, salt: '' }), false);
  assert.equal(isEncryptedBackupPayload({ ...enc, formatVersion: 99 }), false);
});
