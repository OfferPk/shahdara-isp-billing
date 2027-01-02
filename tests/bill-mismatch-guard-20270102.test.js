// Chief Gemini HAAN 2027-01-02 (16:01): bill raqam-package
// mismatch guard — warning + aggregate mahina ginti. Pattern-fake.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  findBillAmountMismatch, buildBillMismatchConfirmOptions,
  normalizeBillMismatchLog, recordBillMismatchOutcome,
  billMismatchBoard, billMismatchBoardHtml, billMismatchCsv,
  loadBillMismatchLog, recordBillMismatchDecision,
} from '../bill-amount-mismatch.js';
import { createJsonBackup, previewJsonBackupMerge } from '../core.js';
import { buildExportPack, exportPackCsv } from '../export-pack.js';
import { TRANSLATIONS, t } from '../nav-language.js';

const customer = {
  id: 'fake-1', name: 'Fake One', serviceStatus: 'active',
  monthlyPriceSchedule: [{ amount: 1500, effectiveMonth: '2026-01' }],
  monthlySellingAmount: 1500, bills: [],
};

test('mismatch: kam aur zyada dono pakray jate hain, mail khaye to khamoshi', () => {
  const less = findBillAmountMismatch({ customer, month: '2027-01', dueAmount: 1200 });
  assert.equal(less.direction, 'less');
  assert.equal(less.diffCents, 30000);
  const more = findBillAmountMismatch({ customer, month: '2027-01', dueAmount: '1,800' });
  assert.equal(more.direction, 'more');
  assert.equal(findBillAmountMismatch({ customer, month: '2027-01', dueAmount: 1500 }), null);
  assert.equal(findBillAmountMismatch({ customer, month: '2027-01', dueAmount: null }), null);
  assert.equal(findBillAmountMismatch({ customer, month: 'bad', dueAmount: 1200 }), null);
  // Chuna gaya package price ek sach hai.
  assert.equal(findBillAmountMismatch({ customer, month: '2027-01', dueAmount: 2000, selectedPackagePrice: 2000 }), null);
});

test('ghalat warning nahi: zero/free, adjustment, prorata, package change', () => {
  assert.equal(findBillAmountMismatch({ customer, month: '2027-01', dueAmount: 0, isZeroPriced: true }), null);
  assert.equal(findBillAmountMismatch({ customer: { ...customer, isFreeConnection: true }, month: '2027-01', dueAmount: 500 }), null);
  const adjusted = findBillAmountMismatch({
    customer, month: '2027-01', dueAmount: 1200,
    existingBill: { month: '2027-01', concessionAmount: 300 },
  });
  assert.equal(adjusted, null);
  const prorata = { ...customer, billingStartMonth: '2027-01' };
  assert.equal(findBillAmountMismatch({ customer: prorata, month: '2027-01', dueAmount: 750 }), null);
  assert.ok(findBillAmountMismatch({ customer: prorata, month: '2027-01', dueAmount: 2000 }));
  const changed = { ...customer, monthlyPriceSchedule: [
    { amount: 1200, effectiveMonth: '2026-01' }, { amount: 1500, effectiveMonth: '2027-01' },
  ] };
  assert.equal(findBillAmountMismatch({ customer: changed, month: '2027-01', dueAmount: 1200 }), null);
});

test('warning wording dono zubanon mein, rokna/save dono raastay', () => {
  const mismatch = findBillAmountMismatch({ customer, month: '2027-01', dueAmount: 1200 });
  const en = buildBillMismatchConfirmOptions(mismatch, (v) => `PKR ${v}`, 'en');
  assert.match(en.message, /300 less/);
  assert.equal(en.confirmLabel, 'Save anyway');
  const ur = buildBillMismatchConfirmOptions(mismatch, (v) => `PKR ${v}`, 'ur');
  assert.match(ur.message, /کم/);
  assert.ok(!ur.message.includes('{'));
});

test('aggregate log/board/csv: sirf ginti, zaati data kabhi nahi', () => {
  let log = recordBillMismatchOutcome([], {
    outcome: 'stopped',
    mismatch: { month: '2027-01', direction: 'less', diffCents: 30000, customerName: 'Fake One' },
  });
  log = recordBillMismatchOutcome(log, {
    outcome: 'confirmed', mismatch: { month: '2027-01', direction: 'more', diffCents: 50000 },
  });
  log = recordBillMismatchOutcome(log, {
    outcome: 'stopped', mismatch: { month: '2026-12', direction: 'less', diffCents: 10000 },
  });
  assert.equal(log[0].stopped, 1);
  assert.equal(log[0].confirmed, 1);
  assert.equal(log[0].less, 1);
  assert.equal(log[0].more, 1);
  assert.ok(!JSON.stringify(log).includes('Fake'));
  const board = billMismatchBoard(log, '2027-01');
  assert.equal(board.stoppedDelta, 0);
  assert.equal(board.stoppedSharePercent, 50);
  assert.equal(board.last6.length, 6);
  const html = billMismatchBoardHtml(board, {});
  assert.match(html, /PKR 300/);
  assert.ok(!html.includes('Fake'));
  assert.match(billMismatchCsv(log), /2027-01,1,1,1,1,300\.00/);
  const cleaned = normalizeBillMismatchLog([
    { month: '2027-01', stopped: 2 }, { month: '2027-01', stopped: 3 }, { month: 'bad', stopped: 9 },
  ]);
  assert.deepEqual(cleaned.map((r) => [r.month, r.stopped]), [['2027-01', 5]]);
  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  recordBillMismatchDecision({ month: '2027-01', direction: 'less', diffCents: 30000 }, false, storage);
  assert.equal(loadBillMismatchLog(storage)[0].stopped, 1);
});

test('backup/export: aggregate section, restore safe-merge', () => {
  const log = normalizeBillMismatchLog([
    { month: '2027-01', stopped: 2, confirmed: 1, less: 2, more: 1, stoppedDiffCents: 60000 },
  ]);
  const backup = createJsonBackup({ version: 1, customers: [], expenses: [] }, new Date(), { billMismatchLog: log });
  assert.equal(JSON.parse(backup).settings.billMismatchLog[0].stopped, 2);
  const preview = previewJsonBackupMerge({ version: 1, customers: [], expenses: [] }, backup, {
    currentBillMismatchLog: [], currentBillMismatchLogStored: false,
  });
  assert.equal(preview.billMismatchLog?.[0].stopped, 2);
  assert.equal(preview.counts.billMismatchLogRestored, 1);
  const conflict = previewJsonBackupMerge({ version: 1, customers: [], expenses: [] }, backup, {
    currentBillMismatchLog: [{ month: '2026-12', stopped: 1 }], currentBillMismatchLogStored: true,
  });
  assert.equal(conflict.billMismatchLog, null);
  assert.ok(conflict.conflicts.some((c) => /Bill mismatch/.test(c.field)));
  const pack = buildExportPack({ customers: [], expenses: [], exportDate: '2027-01-02', billMismatchLog: log });
  assert.equal(pack.billMismatchCount, 1);
  assert.match(exportPackCsv(pack, 'billMismatchLog'), /2027-01,2,1,2,1,600/);
});

test('wiring: bill save guard, board, backup, i18n parity', () => {
  const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  assert.match(app, /findBillAmountMismatch\(/);
  assert.match(app, /askBillMismatch\(billMismatch/);
  assert.match(app, /renderBillMismatchBoard\(\)/);
  assert.match(app, /billMismatchSection/);
  assert.match(app, /billMismatchLog: loadBillMismatchLog\(\)/);
  assert.match(app, /pendingBackupPreview\.billMismatchLog/);
  const keys = Object.keys(TRANSLATIONS.en).filter((k) => k.startsWith('billmis'));
  assert.equal(keys.length, 19);
  for (const key of keys) assert.ok(TRANSLATIONS.ur[key], key);
  assert.ok(t('billmisboard_summary', 'en', { month: '2027-01', stopped: 1, confirmed: 0 }));
});
