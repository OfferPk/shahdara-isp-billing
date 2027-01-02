// Chief Gemini HAAN 2027-01-02 (17:01): band-mahina backdated
// entry guard — warning + aggregate mahina ginti. Pattern-fake.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  closedBoundary, findBackdatedEntry, buildBackdatedConfirmOptions,
  normalizeBackdatedEntryLog, recordBackdatedEntryOutcome,
  backdatedEntryBoard, backdatedEntryBoardHtml, backdatedEntryCsv,
  loadBackdatedEntryLog, recordBackdatedEntryDecision,
} from '../backdated-entry-guard.js';
import { createJsonBackup, previewJsonBackupMerge } from '../core.js';
import { buildExportPack, exportPackCsv } from '../export-pack.js';
import { TRANSLATIONS, t } from '../nav-language.js';

const dinBand = [{
  date: '2027-01-01', cashCents: 100000, jazzCashCents: 0, easypaisaCents: 0,
  otherOnlineCents: 0, baqayaCents: 50000, expensesCents: 0,
  paymentCount: 2, customerCount: 2, revision: 1, shops: [],
}];
const boundary = closedBoundary({
  dinBandSnapshots: dinBand,
  monthlyClosings: [{ month: '2026-12' }],
  monthSnapshots: [{ month: '2026-11', closeDate: '2026-12-01' }],
});

test('hadd: aakhri din-band tareekh aur band mahina ek sach', () => {
  assert.equal(boundary.lastDinBandDate, '2027-01-01');
  assert.equal(boundary.lastClosedMonth, '2026-12');
  assert.deepEqual(closedBoundary({}), { lastDinBandDate: null, lastClosedMonth: null });
});

test('backdated payment/bill pakra jata hai, hadd ke baad khamoshi', () => {
  const pay = findBackdatedEntry({ entryKind: 'payment', entryDate: '2027-01-01', boundary });
  assert.equal(pay.reason, 'din-band');
  assert.equal(findBackdatedEntry({ entryKind: 'payment', entryDate: '2026-12-31', boundary }).reason, 'din-band');
  assert.equal(findBackdatedEntry({ entryKind: 'payment', entryDate: '2027-01-02', boundary }), null);
  const bill = findBackdatedEntry({ entryKind: 'bill', entryMonth: '2026-12', boundary });
  assert.equal(bill.reason, 'month-close');
  assert.equal(findBackdatedEntry({ entryKind: 'bill', entryMonth: '2027-01', boundary }), null);
  // Koi snapshot na ho to warning nahi, andaza nahi.
  assert.equal(findBackdatedEntry({ entryKind: 'payment', entryDate: '2020-01-01', boundary: closedBoundary({}) }), null);
  assert.equal(findBackdatedEntry({ entryKind: 'payment', entryDate: 'bad', boundary }), null);
});

test('warning wording dono zubanon mein', () => {
  const warning = findBackdatedEntry({ entryKind: 'payment', entryDate: '2026-12-31', boundary });
  const en = buildBackdatedConfirmOptions(warning, 'en');
  assert.match(en.message, /already closed|closed date/);
  assert.equal(en.confirmLabel, 'Save anyway');
  const ur = buildBackdatedConfirmOptions(warning, 'ur');
  assert.match(ur.message, /بند/);
  assert.ok(!ur.message.includes('{'));
});

test('aggregate log/board/csv: sirf ginti, zaati data kabhi nahi', () => {
  let log = recordBackdatedEntryOutcome([], {
    outcome: 'stopped', mismatch: { month: '2027-01', entryKind: 'payment', customerName: 'Fake One' },
  });
  log = recordBackdatedEntryOutcome(log, {
    outcome: 'confirmed', mismatch: { month: '2027-01', entryKind: 'bill' },
  });
  log = recordBackdatedEntryOutcome(log, {
    outcome: 'stopped', mismatch: { month: '2026-12', entryKind: 'bill' },
  });
  assert.equal(log[0].stopped, 1);
  assert.equal(log[0].payment, 1);
  assert.equal(log[0].bill, 1);
  assert.ok(!JSON.stringify(log).includes('Fake'));
  const board = backdatedEntryBoard(log, '2027-01');
  assert.equal(board.stoppedSharePercent, 50);
  assert.equal(board.last6.length, 6);
  assert.ok(!backdatedEntryBoardHtml(board, {}).includes('Fake'));
  assert.match(backdatedEntryCsv(log), /2027-01,1,1,1,1/);
  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  recordBackdatedEntryDecision({ month: '2027-01', entryKind: 'bill' }, false, storage);
  assert.equal(loadBackdatedEntryLog(storage)[0].bill, 1);
});

test('backup/export: aggregate section, restore safe-merge', () => {
  const log = normalizeBackdatedEntryLog([
    { month: '2027-01', stopped: 2, confirmed: 1, payment: 2, bill: 1 },
  ]);
  const backup = createJsonBackup({ version: 1, customers: [], expenses: [] }, new Date(), { backdatedEntryLog: log });
  assert.equal(JSON.parse(backup).settings.backdatedEntryLog[0].stopped, 2);
  const preview = previewJsonBackupMerge({ version: 1, customers: [], expenses: [] }, backup, {
    currentBackdatedEntryLog: [], currentBackdatedEntryLogStored: false,
  });
  assert.equal(preview.backdatedEntryLog?.[0].stopped, 2);
  assert.equal(preview.counts.backdatedEntryLogRestored, 1);
  const conflict = previewJsonBackupMerge({ version: 1, customers: [], expenses: [] }, backup, {
    currentBackdatedEntryLog: [{ month: '2026-12', stopped: 1 }], currentBackdatedEntryLogStored: true,
  });
  assert.equal(conflict.backdatedEntryLog, null);
  assert.ok(conflict.conflicts.some((c) => /Backdated entry/.test(c.field)));
  const pack = buildExportPack({ customers: [], expenses: [], exportDate: '2027-01-02', backdatedEntryLog: log });
  assert.equal(pack.backdatedEntryCount, 1);
  assert.match(exportPackCsv(pack, 'backdatedEntryLog'), /2027-01,2,1,2,1/);
});

test('wiring: tamam interactive rastay, board, backup, i18n parity', () => {
  const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
  const app = read('app.js');
  assert.ok((app.match(/confirmNotBackdated\(/g) ?? []).length >= 5);
  assert.match(app, /renderBackdatedEntryBoard\(\)/);
  assert.match(app, /backdatedEntrySection/);
  assert.match(app, /pendingBackupPreview\.backdatedEntryLog/);
  assert.match(read('nav-quick-collect.js'), /findBackdatedEntry\(/);
  assert.match(read('field-mode.js'), /confirmNotBackdated\(/);
  assert.match(read('bulk-collect.js'), /confirmNotBackdated\(/);
  assert.match(read('suspense-payments.js'), /findBackdatedEntry\(/);
  const keys = Object.keys(TRANSLATIONS.en).filter((k) => k.startsWith('backdated'));
  assert.equal(keys.length, 18);
  for (const key of keys) assert.ok(TRANSLATIONS.ur[key], key);
  assert.ok(t('backdatedboard_summary', 'en', { month: '2027-01', stopped: 1, confirmed: 0 }));
});
