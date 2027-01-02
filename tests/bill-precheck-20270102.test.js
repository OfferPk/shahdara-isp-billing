// Chief Gemini HAAN No.9: bill generation pre-check gate.
// Pattern-fake sirf, asal customer data nahi.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  buildBillPrecheck, billPrecheckBoardHtml, billPrecheckGateHtml,
  normalizeBillPrecheckLog, confirmBillPrecheck, loadBillPrecheckLog,
  billPrecheckConfirmedFor, billPrecheckCsv,
} from '../bill-precheck.js';
import { createJsonBackup, previewJsonBackupMerge } from '../core.js';
import { buildExportPack, exportPackCsv } from '../export-pack.js';
import { TRANSLATIONS, t } from '../nav-language.js';

const cust = (over) => ({
  id: 'fake-x', customerNumber: 1, name: 'Fake One', mohalla: 'Fake Mohalla',
  packageSpeed: '20 Mbps', monthlySellingAmount: 3000, monthlyPriceSchedule: [],
  packageHistory: [], archived: false, serviceStatus: 'active', bills: [], ...over,
});
const alloc = (rows) => ({ byPaymentId: new Map(rows.map((r, i) => [`p${i}`, r])) });

test('teen qism pakri jati hain, saaf customer gate se bahar', () => {
  const state = { customers: [
    cust({ id: 'a', monthlyPriceSchedule: [
      { amount: 2500, effectiveMonth: '2026-12' }, { amount: 3000, effectiveMonth: '2027-01' }] }),
    cust({ id: 'b', customerNumber: 2, name: 'Fake Two', archived: true, archivedAt: '2026-12-20' }),
    cust({ id: 'c', customerNumber: 3, name: 'Fake Three' }),
    cust({ id: 'd', customerNumber: 4, name: 'Fake Four' }),
    cust({ id: 'd', customerNumber: 4, name: 'Fake Four duplicate' }),
  ] };
  const board = buildBillPrecheck(state, '2027-01', alloc([
    { customerId: 'c', unappliedCreditCents: 300000, targetMonth: '2027-01' },
    { customerId: 'd', unappliedCreditCents: 100000, targetMonth: '2027-02' },
  ]));
  assert.equal(board.total, 4);
  assert.equal(board.packageChange, 1); assert.equal(board.packageUp, 1);
  assert.equal(board.disconnect, 1); assert.equal(board.disconnectBy.archived, 1);
  // Aane walay mahine ka advance is mahine gate mein nahi.
  assert.equal(board.advance, 1); assert.equal(board.advanceFull, 1);
  assert.equal(board.flagged, 3); assert.equal(board.clean, 1);
  assert.equal(board.advanceCents, 300000);
});

test('package history, paused/offline/free, juzvi advance, pehle bill', () => {
  const state = { customers: [
    cust({ id: 'a', packageHistory: [{ date: '2026-12-28', oldPackage: '20 Mbps', newPackage: '10 Mbps', oldMonthlyRate: 3000, newMonthlyRate: 2000 }] }),
    cust({ id: 'b', paused: true, pauseStartDate: '2027-01-01', pauseSkippedMonths: [] }),
    cust({ id: 'c', serviceStatus: 'offline', bills: [{ month: '2027-01', dueAmount: 3000, payments: [] }] }),
    cust({ id: 'e', isFreeConnection: true }),
    cust({ id: 'f', monthlySellingAmount: null }),
  ] };
  const board = buildBillPrecheck(state, '2027-01', alloc([
    { customerId: 'f', unappliedCreditCents: 50000, targetMonth: null },
  ]));
  assert.equal(board.packageDown, 1);
  assert.equal(board.disconnectBy.paused, 1);
  assert.equal(board.disconnectBy.offline, 1);
  assert.equal(board.disconnectBy.free, 1);
  assert.equal(board.advancePartial, 1);
  assert.equal(board.unknownPrice, 1);
  assert.equal(board.alreadyBilled, 1);
  // Purana package change (2 mahine pehle) gate mein nahi.
  const old = buildBillPrecheck({ customers: [cust({
    packageHistory: [{ date: '2026-10-01', oldPackage: '10 Mbps', newPackage: '20 Mbps', oldMonthlyRate: 2000, newMonthlyRate: 3000 }],
  })] }, '2027-01', alloc([]));
  assert.equal(old.flagged, 0);
});

test('board aggregate zaati data nahi, gate fehrist billing satah par', () => {
  const board = buildBillPrecheck({ customers: [cust({ id: 'a', archived: true })] }, '2027-01', alloc([]));
  const boardHtml = billPrecheckBoardHtml(board, {});
  assert.ok(!boardHtml.includes('Fake One') && !boardHtml.includes('Fake Mohalla'));
  const gateHtml = billPrecheckGateHtml(board, {});
  assert.ok(gateHtml.includes('Fake One') && gateHtml.includes('data-precheck-row="0"'));
  assert.ok(!gateHtml.includes('03')); // phone kabhi nahi
});

test('tasdeeq log sirf ginti, backup/export safe-merge', () => {
  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  confirmBillPrecheck({ month: '2027-01', flagged: 3, packageChange: 1, disconnect: 1, advance: 1, name: 'Fake One' }, storage);
  const log = loadBillPrecheckLog(storage);
  assert.equal(log[0].confirmations, 1);
  assert.ok(billPrecheckConfirmedFor(log, '2027-01'));
  assert.ok(!JSON.stringify(log).includes('Fake'));
  assert.match(billPrecheckCsv(log), /2027-01,1,3,1,1,1/);
  const backup = createJsonBackup({ version: 1, customers: [], expenses: [] }, new Date(), { billPrecheckLog: log });
  assert.equal(JSON.parse(backup).settings.billPrecheckLog[0].flagged, 3);
  const preview = previewJsonBackupMerge({ version: 1, customers: [], expenses: [] }, backup, {
    currentBillPrecheckLog: [], currentBillPrecheckLogStored: false,
  });
  assert.equal(preview.billPrecheckLog?.[0].confirmations, 1);
  const conflict = previewJsonBackupMerge({ version: 1, customers: [], expenses: [] }, backup, {
    currentBillPrecheckLog: [{ month: '2026-12', confirmations: 1 }], currentBillPrecheckLogStored: true,
  });
  assert.equal(conflict.billPrecheckLog, null);
  assert.ok(conflict.conflicts.some((c) => /pre-check/.test(c.field)));
  const pack = buildExportPack({ customers: [], expenses: [], exportDate: '2027-01-02', billPrecheckLog: normalizeBillPrecheckLog(log) });
  assert.equal(pack.billPrecheckCount, 1);
  assert.match(exportPackCsv(pack, 'billPrecheckLog'), /2027-01,1,3,1,1,1/);
});

test('wiring: gate generate se pehle, board, i18n parity', () => {
  const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  assert.match(app, /renderBillPrecheckBoard\(\)/);
  assert.match(app, /billPrecheckSection/);
  const gateAt = app.indexOf("t('precheck_blocked_toast')");
  assert.ok(gateAt > 0 && gateAt < app.indexOf('checkMonthlyBilling();', gateAt));
  assert.match(app, /pendingBackupPreview\.billPrecheckLog/);
  const keys = Object.keys(TRANSLATIONS.en).filter((k) => k.startsWith('precheck_'));
  assert.equal(keys.length, 30);
  for (const key of keys) assert.ok(TRANSLATIONS.ur[key], key);
  assert.ok(t('precheck_summary', 'ur', { month: '2027-01', flagged: 3, packageChange: 1, disconnect: 1, advance: 1 }).includes('3'));
});
