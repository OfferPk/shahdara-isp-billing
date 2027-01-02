// Chief Gemini HAAN 2027-01-02 (18:01): band-connection bill
// guard — warning + aggregate mahina ginti. Pattern-fake.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  findClosedConnectionBill, buildClosedBillConfirmOptions,
  normalizeClosedBillLog, recordClosedBillOutcome,
  closedBillBoard, closedBillBoardHtml, closedBillCsv,
  loadClosedBillLog, recordClosedBillDecision,
} from '../closed-connection-bill-guard.js';
import { createJsonBackup, previewJsonBackupMerge } from '../core.js';
import { buildExportPack, exportPackCsv } from '../export-pack.js';
import { TRANSLATIONS, t } from '../nav-language.js';

const base = { id: 'fake-1', archived: false, serviceStatus: 'active', bills: [] };

test('band haalat pakri jati hai: archived/paused/offline/free', () => {
  assert.equal(findClosedConnectionBill({
    customer: { ...base, archived: true, archivedAt: '2026-12-15' },
    month: '2027-01', dueAmount: 3000,
  }).reason, 'archived');
  assert.equal(findClosedConnectionBill({
    customer: { ...base, paused: true, pauseStartDate: '2026-12-01', pauseSkippedMonths: [] },
    month: '2027-01', dueAmount: 3000,
  }).reason, 'paused');
  assert.equal(findClosedConnectionBill({
    customer: { ...base, serviceStatus: 'offline' },
    month: '2027-01', dueAmount: 3000,
  }).reason, 'offline');
  assert.equal(findClosedConnectionBill({
    customer: { ...base, isFreeConnection: true },
    month: '2027-01', dueAmount: 3000,
  }).reason, 'free');
});

test('ghalat warning nahi: active, purana mahina, zero, mojooda bill islah', () => {
  assert.equal(findClosedConnectionBill({ customer: base, month: '2027-01', dueAmount: 3000 }), null);
  // Disconnect se pehle ka mahina purani islah hai.
  assert.equal(findClosedConnectionBill({
    customer: { ...base, archived: true, archivedAt: '2026-12-15' },
    month: '2026-11', dueAmount: 3000,
  }), null);
  // Pause se pehle ka mahina khamosh.
  assert.equal(findClosedConnectionBill({
    customer: { ...base, paused: true, pauseStartDate: '2027-01-01', pauseSkippedMonths: [] },
    month: '2026-12', dueAmount: 3000,
  }), null);
  assert.equal(findClosedConnectionBill({
    customer: { ...base, archived: true }, month: '2027-01', dueAmount: 0,
  }), null);
  assert.equal(findClosedConnectionBill({
    customer: { ...base, archived: true }, month: '2027-01', dueAmount: 3000, isZeroPriced: true,
  }), null);
  // Mojooda priced bill ki islah naya bill nahi.
  assert.equal(findClosedConnectionBill({
    customer: { ...base, archived: true, bills: [{ month: '2027-01', dueAmount: 3000, status: 'pending', payments: [] }] },
    month: '2027-01', dueAmount: 3500,
  }), null);
  // Unpriced satar priced hona naya bill hai — warning.
  assert.equal(findClosedConnectionBill({
    customer: { ...base, archived: true, bills: [{ month: '2027-01', dueAmount: null, status: 'pending', payments: [] }] },
    month: '2027-01', dueAmount: 3000,
  }).reason, 'archived');
});

test('warning wording dono zubanon mein, har wajah alag', () => {
  for (const reason of ['archived', 'paused', 'offline', 'free']) {
    const en = buildClosedBillConfirmOptions({ reason, billMonth: '2027-01' }, 'en');
    assert.ok(en.message.includes('2027-01') && !en.message.includes('{'));
    const ur = buildClosedBillConfirmOptions({ reason, billMonth: '2027-01' }, 'ur');
    assert.match(ur.message, /بل/);
    assert.ok(!ur.message.includes('{'));
  }
});

test('aggregate log/board/csv: sirf ginti, zaati data kabhi nahi', () => {
  let log = recordClosedBillOutcome([], {
    outcome: 'stopped', mismatch: { month: '2027-01', reason: 'paused', customerName: 'Fake One' },
  });
  log = recordClosedBillOutcome(log, {
    outcome: 'confirmed', mismatch: { month: '2027-01', reason: 'archived' },
  });
  log = recordClosedBillOutcome(log, {
    outcome: 'stopped', mismatch: { month: '2026-12', reason: 'offline' },
  });
  assert.equal(log[0].paused, 1);
  assert.equal(log[0].archived, 1);
  assert.ok(!JSON.stringify(log).includes('Fake'));
  const board = closedBillBoard(log, '2027-01');
  assert.equal(board.stoppedSharePercent, 50);
  assert.equal(board.last6.length, 6);
  assert.ok(!closedBillBoardHtml(board, {}).includes('Fake'));
  assert.match(closedBillCsv(log), /2027-01,1,1,1,1,0,0/);
  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  recordClosedBillDecision({ month: '2027-01', reason: 'free' }, false, storage);
  assert.equal(loadClosedBillLog(storage)[0].free, 1);
});

test('backup/export: aggregate section, restore safe-merge', () => {
  const log = normalizeClosedBillLog([
    { month: '2027-01', stopped: 2, confirmed: 1, archived: 1, paused: 1, offline: 1, free: 0 },
  ]);
  const backup = createJsonBackup({ version: 1, customers: [], expenses: [] }, new Date(), { closedBillLog: log });
  assert.equal(JSON.parse(backup).settings.closedBillLog[0].stopped, 2);
  const preview = previewJsonBackupMerge({ version: 1, customers: [], expenses: [] }, backup, {
    currentClosedBillLog: [], currentClosedBillLogStored: false,
  });
  assert.equal(preview.closedBillLog?.[0].stopped, 2);
  assert.equal(preview.counts.closedBillLogRestored, 1);
  const conflict = previewJsonBackupMerge({ version: 1, customers: [], expenses: [] }, backup, {
    currentClosedBillLog: [{ month: '2026-12', stopped: 1 }], currentClosedBillLogStored: true,
  });
  assert.equal(conflict.closedBillLog, null);
  assert.ok(conflict.conflicts.some((c) => /Closed-connection bill/.test(c.field)));
  const pack = buildExportPack({ customers: [], expenses: [], exportDate: '2027-01-02', closedBillLog: log });
  assert.equal(pack.closedBillCount, 1);
  assert.match(exportPackCsv(pack, 'closedBillLog'), /2027-01,2,1,1,1,1,0/);
});

test('wiring: bill save pehle check, board, backup, i18n parity', () => {
  const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  assert.match(app, /confirmNotClosedBill\(/);
  assert.ok(app.indexOf('confirmNotClosedBill') < app.indexOf('findBillAmountMismatch({'));
  assert.match(app, /renderClosedBillBoard\(\)/);
  assert.match(app, /closedBillSection/);
  assert.match(app, /pendingBackupPreview\.closedBillLog/);
  const keys = Object.keys(TRANSLATIONS.en).filter((k) => k.startsWith('closedbill'));
  assert.equal(keys.length, 22);
  for (const key of keys) assert.ok(TRANSLATIONS.ur[key], key);
  assert.ok(t('closedbillboard_summary', 'en', { month: '2027-01', stopped: 1, confirmed: 0 }));
});
