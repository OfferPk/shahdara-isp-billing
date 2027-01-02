// Chief Gemini HAAN No.7 (2027-01-02): din-band snapshot.
// Pattern-fake sirf, asal customer data nahi.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  validDinBandDate, normalizeDinBandSnapshot, normalizeDinBandList,
  buildDinBandSnapshot, closeDinBandDay, findDinBandSnapshot,
  dinBandDelta, dinBandSnapshotHtml, dinBandCsv, dinBandMoney,
} from '../din-band-snapshot.js';
import { calculateDailyClosingSummary } from '../dashboard-daily-closing.js';
import { createJsonBackup, previewJsonBackupMerge } from '../core.js';
import { buildExportPack, exportPackCsv } from '../export-pack.js';
import { TRANSLATIONS } from '../nav-language.js';

const DATE = '2027-01-02';
// Pattern-fake state: cash 1500 (Hassan shop 1000 + direct 500),
// JazzCash 700, Easypaisa 300, Bank 200, voided 999 bahar,
// reversal -200 cash net. Kul 2500, cash 1300, online 1200.
const state = {
  customers: [
    { id: 'fake-1', name: 'Fake One', mohalla: 'Fake Mohalla', bills: [{ month: '2027-01', dueAmount: 3000, payments: [
      { id: 'p1', date: DATE, amount: 1000, method: 'Cash at Hassan shop' },
      { id: 'p2', date: DATE, amount: 700, method: 'Jazz Cash' },
      { id: 'p3', date: DATE, amount: 999, method: 'Cash', voided: 'yes' },
    ] }] },
    { id: 'fake-2', name: 'Fake Two', mohalla: 'Fake Mohalla', bills: [{ month: '2027-01', dueAmount: 3000, payments: [
      { id: 'p4', date: DATE, amount: 500, method: 'Cash' },
      { id: 'p5', date: DATE, amount: 300, method: 'Easy Paisa' },
      { id: 'p6', date: DATE, amount: 200, method: 'Bank Transfer' },
      { id: 'p7', date: DATE, amount: -200, method: 'Cash', reversalLink: { reversesPaymentId: 'p4', date: DATE } },
    ] }] },
  ],
  expenses: [{ id: 'e1', date: DATE, amount: 100, category: 'Fake' }],
};

function snapshot() {
  const summary = calculateDailyClosingSummary(state, new Date(`${DATE}T12:00:00Z`), { selectedDate: DATE });
  return buildDinBandSnapshot({ summary, baqayaCents: 123400, closedAt: '2027-01-02T20:00:00.000Z' });
}

test('canonical hisaab: cash/online/JazzCash/Easypaisa alag, voided bahar, reversal net', () => {
  const snap = snapshot();
  assert.equal(snap.date, DATE);
  assert.equal(snap.cashCents, 130000);
  assert.equal(snap.jazzCashCents, 70000);
  assert.equal(snap.easypaisaCents, 30000);
  assert.equal(snap.otherOnlineCents, 20000);
  assert.equal(snap.onlineCents, 120000);
  assert.equal(snap.totalCents, 250000);
  assert.equal(snap.baqayaCents, 123400);
  assert.equal(snap.expensesCents, 10000);
  assert.equal(snap.netCashCents, 120000);
  assert.equal(snap.paymentCount, 5);
  assert.equal(snap.customerCount, 2);
  assert.ok(snap.shops.some((s) => s.name === 'Hassan Shop' && s.amountCents === 100000));
  // Zaati naam snapshot mein kahin nahi.
  assert.ok(!JSON.stringify(snap).includes('Fake One'));
  assert.ok(!JSON.stringify(snap).includes('fake-1'));
});

test('band/update imaandari: exists par overwrite nahi, confirm par revision+1', () => {
  const first = closeDinBandDay([], snapshot());
  assert.equal(first.status, 'created');
  assert.equal(first.snapshot.revision, 1);
  const changed = { ...snapshot(), cashCents: 140000, totalCents: 260000 };
  const again = closeDinBandDay(first.list, changed);
  assert.equal(again.status, 'exists');
  assert.equal(again.list[0].cashCents, 130000, 'purani tasveer barqarar');
  assert.equal(again.previous.totalCents, 250000);
  const updated = closeDinBandDay(first.list, changed, { confirmUpdate: true });
  assert.equal(updated.status, 'updated');
  assert.equal(updated.snapshot.revision, 2);
  assert.equal(updated.list.length, 1);
  assert.equal(findDinBandSnapshot(updated.list, DATE).cashCents, 140000);
  assert.equal(closeDinBandDay([], { date: '2027-02-30' }).status, 'invalid');
});

test('normalize: kharab tareekh/kul mismatch/manfi baqaya bahar, duplicate tareekh ek', () => {
  assert.equal(validDinBandDate('2027-02-29'), false);
  assert.equal(validDinBandDate('2028-02-29'), true);
  const good = snapshot();
  assert.equal(normalizeDinBandSnapshot({ ...good, totalCents: 1 }), null);
  assert.equal(normalizeDinBandSnapshot({ ...good, baqayaCents: -5 }), null);
  assert.equal(normalizeDinBandSnapshot({ ...good, cashCents: true }), null);
  assert.equal(normalizeDinBandList([good, good, null, { date: 'x' }]).length, 1);
  const older = { ...good, date: '2027-01-01', totalCents: 200000, cashCents: 80000 };
  const list = normalizeDinBandList([older, good]);
  assert.deepEqual(list.map((r) => r.date), [DATE, '2027-01-01']);
  const delta = dinBandDelta(list, DATE);
  assert.equal(delta.previousDate, '2027-01-01');
  assert.equal(delta.totalDeltaCents, 50000);
  assert.equal(dinBandDelta(list, '2027-01-01'), null);
});

test('html/csv aggregate: naam/number nahi, khaali imaandari', () => {
  const html = dinBandSnapshotHtml(snapshot(), {}, dinBandDelta([snapshot(), { ...snapshot(), date: '2027-01-01', totalCents: 200000, cashCents: 80000 }], DATE));
  assert.match(html, /PKR 2,500/);
  assert.match(html, /Hassan Shop/);
  assert.match(html, /JazzCash/);
  assert.ok(!/Fake One|fake-1/.test(html));
  assert.match(dinBandSnapshotHtml(null), /No day closed yet/);
  const csv = dinBandCsv([snapshot()]);
  assert.match(csv, /^date,closedAt,revision,cash,jazzCash,easypaisa/);
  assert.match(csv, /2027-01-02,.*,1300\.00,700\.00,300\.00,200\.00,1200\.00,2500\.00,1234\.00/);
  assert.ok(!/Fake/.test(csv));
  assert.equal(dinBandMoney(-150050), '−PKR 1,500.50');
});

test('backup/export: section jata hai, restore safe-merge, export pack satar', () => {
  const list = [snapshot()];
  const backup = createJsonBackup({ version: 1, customers: [], expenses: [] }, new Date(), { dinBandSnapshots: list });
  const doc = JSON.parse(backup);
  assert.equal(doc.settings.dinBandSnapshots.length, 1);
  assert.equal(doc.settings.dinBandSnapshots[0].totalCents, 250000);
  // Khaali device par restore adopt.
  const preview = previewJsonBackupMerge({ version: 1, customers: [], expenses: [] }, backup, {
    currentDinBandSnapshots: [], currentDinBandSnapshotsStored: false,
  });
  assert.equal(preview.dinBandSnapshots?.length, 1);
  assert.equal(preview.counts.dinBandSnapshotsRestored, 1);
  // Mukhtalif device record: conflict, device wala barqarar (null wapas).
  const other = [{ ...snapshot(), date: '2027-01-01' }];
  const conflict = previewJsonBackupMerge({ version: 1, customers: [], expenses: [] }, backup, {
    currentDinBandSnapshots: other, currentDinBandSnapshotsStored: true,
  });
  assert.equal(conflict.dinBandSnapshots, null);
  assert.ok(conflict.conflicts.some((c) => /Day-close snapshot/.test(c.field)));
  // Export pack aggregate satar + CSV section, counts achhootay.
  const pack = buildExportPack({ customers: [], expenses: [], exportDate: DATE, dinBandSnapshots: list });
  assert.equal(pack.dinBandCount, 1);
  assert.equal(pack.dinBandSnapshots[0].totalCollected, 2500);
  assert.equal(pack.counts.customers, 0);
  assert.match(exportPackCsv(pack, 'dinBandSnapshots'), /2027-01-02,.*,1300,700,300,200,1200,2500,1234/);
});

test('wiring/i18n: card, confirm, backup extras, 31 keys parity', () => {
  const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  assert.match(app, /renderDinBandSnapshot\(\)/);
  assert.match(app, /dinBandSection/);
  assert.match(app, /calculateDailyClosingSummary\(state, new Date\(\), \{ selectedDate: date \}\)/);
  assert.match(app, /dinBandSnapshots: loadDinBandSnapshots\(\)/);
  assert.match(app, /pendingBackupPreview\.dinBandSnapshots/);
  assert.match(app, /appConfirm\(/);
  const keys = Object.keys(TRANSLATIONS.en).filter((k) => k.startsWith('dinband_'));
  assert.equal(keys.length, 31);
  for (const key of keys) assert.ok(TRANSLATIONS.ur[key], `ur ${key}`);
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});
