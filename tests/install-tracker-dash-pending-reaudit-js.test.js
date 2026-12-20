// Installation tracker/dashboard/pending-works re-audit batch (20 fixes).
// Pattern-fake data only; no real customer data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../install-tracker.js';
import * as D from '../installation-dashboard.js';
import * as P from '../pending-works.js';

const req = (o = {}) => ({ id: 'IR-1', requesterName: 'Fake One', requestDate: '2026-12-01', amountPaid: 8000, payMethod: 'cash', ...o });

test('T1 fullwidth date/amount/number', () => {
  const r = T.sanitizeInstallRequests([req({ requestDate: '２０２６-１２-０１', amountPaid: '８０００', customerNumber: '４２' })]);
  assert.equal(r.length, 1); assert.equal(r[0].requestDate, '2026-12-01');
  assert.equal(r[0].amountPaid, 8000); assert.equal(r[0].customerNumber, 42);
});
test('T2 arabic separators + grouped space amount', () => {
  assert.equal(T.sanitizeInstallRequests([req({ amountPaid: '٨٬٠٠٠٫٥٠' })])[0].amountPaid, 8000.5);
  assert.equal(T.sanitizeInstallRequests([req({ amountPaid: '8 000' })])[0].amountPaid, 8000);
});
test('T3 placeholder punctuation + whitespace collapse', () => {
  assert.equal(T.sanitizeInstallRequests([req({ requesterName: 'N/A.' })]).length, 0);
  assert.equal(T.delayReasonLabel({ delayReason: 'none.' }), T.REASON_NOT_RECORDED);
  assert.equal(T.sanitizeInstallRequests([req({ requesterName: 'Fake   One\nTwo' })])[0].requesterName, 'Fake One Two');
});
test('T4 getter-throw entry does not crash sanitize', () => {
  const evil = req({ id: 'IR-9' });
  Object.defineProperty(evil, 'amountPaid', { get() { throw new Error('x'); } });
  const r = T.sanitizeInstallRequests([evil, req()]);
  assert.equal(r.length, 1); assert.equal(r[0].id, 'IR-1');
});
test('T5 gone variants excluded', () => {
  assert.equal(T.sanitizeInstallRequests([
    req({ archived: 'archived.' }), req({ id: 'IR-2', deleted: 'yes.' }),
    req({ id: 'IR-3', status: 'voided!' }), req({ id: 'IR-4' })
  ]).length, 1);
});
test('T6 canonical id dedupe/update/next', () => {
  const r = T.sanitizeInstallRequests([req({ amountPaid: 1000 }), req({ id: 'ＩＲ-１', amountPaid: 2000 })]);
  assert.equal(r.length, 1); assert.equal(r[0].amountPaid, 2000);
  const u = T.updateInstallRequest([req()], 'ir-1', { requesterName: 'Fake One', requestDate: '2026-12-01', amountPaid: 9000, payMethod: 'cash' });
  assert.equal(u[0].amountPaid, 9000);
  const added = T.addInstallRequest([req({ id: 'ir-2' }), req({ id: 'IR-1' })],
    { requesterName: 'Fake Two', requestDate: '2026-12-02', amountPaid: 1, payMethod: 'cash' });
  assert.equal(added[added.length - 1].id, 'IR-3');
});
test('T7 pay method punctuation + delay reason preset/placeholder', () => {
  assert.equal(T.sanitizeInstallRequests([req({ payMethod: 'EasyPaisa.' })])[0].payMethod, 'easypaisa');
  assert.equal(T.resolveDelayReason('other', ''), '');
  assert.equal(T.resolveDelayReason('', 'N/A.'), '');
});
test('D1 fullwidth fee', () => {
  assert.equal(D.normalizeInstallationFeeList([{ id: 'C1', name: 'Fake One', connectionFee: '８０００' }])[0].fee, 8000);
});
test('D2 arabic separators + grouped space fee', () => {
  assert.equal(D.normalizeInstallationFeeList([{ id: 'C1', name: 'Fake One', connectionFee: '٨٬٠٠٠٫٥٠' }])[0].fee, 8000.5);
  assert.equal(D.normalizeInstallationFeeList([{ id: 'C1', name: 'Fake One', connectionFee: '8 000' }])[0].fee, 8000);
});
test('D3 placeholder punctuation + whitespace name', () => {
  assert.equal(D.normalizeInstallationFeeList([{ id: 'C1', name: 'N/A.', connectionFee: 8000 }]).length, 0);
  assert.equal(D.normalizeInstallationFeeList([{ id: 'C1', name: 'Fake   One', connectionFee: 1 }])[0].name, 'Fake One');
});
test('D4 getter-throw customer/row does not crash', () => {
  const evil = { id: 'E1', name: 'Fake Evil' };
  Object.defineProperty(evil, 'connectionFee', { get() { throw new Error('x'); } });
  const evil2 = { id: 'E2', name: 'Fake Evil' };
  Object.defineProperty(evil2, 'fee', { get() { throw new Error('x'); } });
  const r = D.installationFeeTotals([{ id: 'C1', name: 'Fake One', fee: 8000 }, evil2]);
  assert.equal(r.totalCustomers, 1); assert.equal(r.totalFees, 8000);
  assert.equal(D.normalizeInstallationFeeList([evil, { id: 'C1', name: 'Fake One', connectionFee: 8000 }]).length, 1);
});
test('D5 archived variants excluded', () => {
  assert.equal(D.normalizeInstallationFeeList([
    { id: 'C1', name: 'Fake One', connectionFee: 8000, archived: '1' },
    { id: 'C2', name: 'Fake Two', connectionFee: 8000, archived: 1 },
    { id: 'C3', name: 'Fake Three', connectionFee: 8000, status: 'archived.' },
    { id: 'C4', name: 'Fake Four', connectionFee: 8000 }
  ]).length, 1);
});
test('D6 canonical dedupe + pie gate from rows not forged totals', () => {
  const r = D.normalizeInstallationFeeList([
    { id: 'C1', name: 'Fake One', connectionFee: 1000 },
    { id: 'Ｃ１', name: 'Fake One', connectionFee: 2000 }
  ]);
  assert.equal(r.length, 1); assert.equal(r[0].fee, 2000);
  const html = D.installationFeeHtml(
    { totalCustomers: 1, withFee: 0, withoutFee: 1, totalFees: 0 },
    [{ id: 'C1', name: 'Fake One', fee: 8000 }]);
  assert.ok(html.includes('conic-gradient'));
});
test('P1 done status variants', () => {
  assert.equal(P.sanitizePendingWorks([{ id: 'PW-1', note: 'Fake note', status: 'completed', threshold: 100 }])[0].status, 'done');
  assert.equal(P.sanitizePendingWorks([{ id: 'PW-1', note: 'Fake note', status: 'Done.' }])[0].status, 'done');
  assert.equal(P.isDue({ status: 'Done', threshold: 100 }, 100), false);
});
test('P2 count status-gone + placeholder ids never dedupe', () => {
  assert.equal(P.countActiveCustomers([
    { id: 'unknown' }, { id: 'unknown' },
    { id: 'C1', status: 'archived.' }, { id: 'C2', status: 'deleted!' }
  ]), 2);
});
test('P3 getter-throw entry/customer does not crash', () => {
  const evil = { id: 'PW-9' };
  Object.defineProperty(evil, 'note', { get() { throw new Error('x'); } });
  const evilC = { id: 'E1' };
  Object.defineProperty(evilC, 'archived', { get() { throw new Error('x'); } });
  assert.equal(P.sanitizePendingWorks([evil, { id: 'PW-1', note: 'Fake note' }]).length, 1);
  assert.equal(P.countActiveCustomers([evilC, { id: 'C1' }]), 1);
});
test('P4 duplicate id last wins', () => {
  const r = P.sanitizePendingWorks([
    { id: 'PW-1', note: 'Old fake note', status: 'pending' },
    { id: 'pw-1', note: 'New fake note', status: 'done' }
  ]);
  assert.equal(r.length, 1); assert.equal(r[0].note, 'New fake note'); assert.equal(r[0].status, 'done');
});
test('P5 threshold grouped/arabic + grouped count', () => {
  assert.equal(P.parseThreshold('1٬000'), 1000);
  assert.equal(P.parseThreshold('1 000'), 1000);
  assert.equal(P.progressFor({ threshold: 1000 }, '1,000').due, true);
});
test('P6 placeholder punctuation note/source', () => {
  assert.equal(P.sanitizePendingWorks([{ id: 'PW-1', note: 'N/A.' }]).length, 0);
  assert.equal(P.sanitizePendingWorks([{ id: 'PW-1', note: 'Fake note', source: 'unknown.' }])[0].source, '');
});
test('P7 filter punctuation variants', () => {
  const items = [
    { id: 'PW-1', note: 'Fake due', threshold: 100 },
    { id: 'PW-2', note: 'Fake done', status: 'done' }
  ];
  assert.equal(P.filterPendingWorks(items, 100, 'Due.').length, 1);
  assert.equal(P.filterPendingWorks(items, 100, 'DONE!').length, 1);
});
