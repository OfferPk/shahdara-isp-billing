// Chief Gemini HAAN 2027-01-02 (14:01): duplicate adaigi guard —
// wohi account/raqam/tareekh/tareeqa doosri entry par warning,
// roki gayi aggregate mahina ginti board. Pattern-fake sirf.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  findSameDayDuplicate, findDuplicatePayment, buildDuplicatePaymentConfirmOptions,
  normalizeDuplicateGuardLog, recordDuplicateGuardOutcome, duplicateGuardBoard,
  duplicateGuardBoardHtml, duplicateGuardCsv, duplicateGuardMethodGroup,
  loadDuplicateGuardLog, recordDuplicateGuardDecision,
} from '../duplicate-payment-guard.js';
import { createJsonBackup, previewJsonBackupMerge } from '../core.js';
import { buildExportPack, exportPackCsv } from '../export-pack.js';
import { TRANSLATIONS, t } from '../nav-language.js';

const state = {
  customers: [
    { id: 'fake-1', name: 'Fake One', bills: [
      { month: '2027-01', payments: [
        { id: 'p1', date: '2027-01-02', amount: 1500, method: 'Cash' },
        { id: 'p2', date: '2027-01-02', amount: 1500, method: 'Cash' },
        { id: 'p3', date: '2027-01-02', amount: 700, method: 'Easy Paisa' },
        { id: 'p4', date: '2027-01-02', amount: 900, method: 'Cash', voided: 'yes' },
        { id: 'p5', date: '2027-01-02', amount: -1500, method: 'Cash' },
      ] },
      { month: '2026-12', payments: [
        { id: 'p6', date: '2026-12-31', amount: 1500, method: 'Cash' },
      ] },
    ] },
    { id: 'fake-2', name: 'Fake Two', bills: [
      { month: '2027-01', payments: [{ id: 'p7', date: '2027-01-02', amount: 1500, method: 'Cash' }] },
    ] },
  ],
};

test('same-day finder: wohi account/raqam/tareekh/tareeqa, matchCount ke saath', () => {
  const dup = findSameDayDuplicate(state, { customerId: 'fake-1', amount: 1500, method: 'Cash', date: '2027-01-02' });
  assert.equal(dup.kind, 'sameday');
  assert.equal(dup.matchCount, 2);
  assert.equal(dup.billMonth, '2027-01');
  // Tareeqa respelling bhi wohi tareeqa hai.
  assert.ok(findSameDayDuplicate(state, { customerId: 'fake-1', amount: '700', method: 'Easypaisa', date: '2027-01-02' }));
  // Alag tareekh / raqam / tareeqa / account: warning nahi.
  assert.equal(findSameDayDuplicate(state, { customerId: 'fake-1', amount: 1500, method: 'Cash', date: '2027-01-03' }), null);
  assert.equal(findSameDayDuplicate(state, { customerId: 'fake-1', amount: 1501, method: 'Cash', date: '2027-01-02' }), null);
  assert.equal(findSameDayDuplicate(state, { customerId: 'fake-1', amount: 1500, method: 'JazzCash', date: '2027-01-02' }), null);
  assert.equal(findSameDayDuplicate(state, { customerId: 'fake-9', amount: 1500, method: 'Cash', date: '2027-01-02' }), null);
  // Date na ho ya kharab ho to andaza nahi lagta.
  assert.equal(findSameDayDuplicate(state, { customerId: 'fake-1', amount: 1500, method: 'Cash' }), null);
  assert.equal(findSameDayDuplicate(state, { customerId: 'fake-1', amount: 1500, method: 'Cash', date: '2027-02-30' }), null);
});

test('voided/reversal par ghalat warning nahi; excludePaymentId edit ko bachata hai', () => {
  // 900 wali entry voided hai — dobara likhna correction hai.
  assert.equal(findSameDayDuplicate(state, { customerId: 'fake-1', amount: 900, method: 'Cash', date: '2027-01-02' }), null);
  // Manfi reversal positive candidate se nahi milti, aur manfi candidate kabhi nahi.
  assert.equal(findSameDayDuplicate(state, { customerId: 'fake-1', amount: -1500, method: 'Cash', date: '2027-01-02' }), null);
  assert.equal(findSameDayDuplicate(state, { customerId: 'fake-2', amount: 1500, method: 'Cash', date: '2027-01-02', excludePaymentId: 'p7' }), null);
});

test('unified finder: double-tap pehle, warna same-day', () => {
  const recentState = { customers: [{ id: 'fake-1', bills: [{ month: '2027-01', payments: [
    { id: 'p1', date: '2027-01-01', amount: 1500, method: 'Cash', recordedAt: '2027-01-02T10:00:00.000Z' },
  ] }] }] };
  const dup = findDuplicatePayment(recentState,
    { customerId: 'fake-1', amount: 1500, method: 'Cash', date: '2027-01-02' },
    new Date('2027-01-02T10:02:00.000Z'));
  assert.equal(dup.kind, 'recent');
  const old = findDuplicatePayment(state,
    { customerId: 'fake-1', amount: 1500, method: 'Cash', date: '2026-12-31' },
    new Date('2027-01-02T10:02:00.000Z'));
  assert.equal(old.kind, 'sameday');
});

test('warning wording: same-day message dono zubanon mein, asal doosri adaigi ki gunjaish', () => {
  const dup = findSameDayDuplicate(state, { customerId: 'fake-1', amount: 1500, method: 'Cash', date: '2027-01-02' });
  const en = buildDuplicatePaymentConfirmOptions(dup, (v) => `PKR ${v}`, 'en');
  assert.match(en.message, /already has 2 payment/);
  assert.match(en.message, /separate payment/);
  assert.equal(en.confirmLabel, 'Record anyway');
  const ur = buildDuplicatePaymentConfirmOptions(dup, (v) => `PKR ${v}`, 'ur');
  assert.match(ur.message, /الگ ادائیگی/);
  assert.ok(!ur.message.includes('{'));
});

test('aggregate log: sirf ginti, zaati data kabhi nahi, mahina adaigi tareekh ka', () => {
  let log = recordDuplicateGuardOutcome([], {
    outcome: 'stopped',
    duplicate: { amount: 1500, method: 'Cash', date: '2027-01-02', kind: 'sameday', customerName: 'Fake One' },
  });
  log = recordDuplicateGuardOutcome(log, {
    outcome: 'confirmed',
    duplicate: { amount: 700, method: 'Easypaisa', date: '2027-01-20', kind: 'recent' },
  });
  log = recordDuplicateGuardOutcome(log, {
    outcome: 'stopped',
    duplicate: { amount: 500, method: 'Jazz Cash', date: '2026-12-15', kind: 'sameday' },
  });
  assert.equal(log.length, 2);
  assert.equal(log[0].month, '2027-01');
  assert.equal(log[0].stopped, 1);
  assert.equal(log[0].confirmed, 1);
  assert.equal(log[0].stoppedCents, 150000);
  assert.equal(log[0].cash, 1);
  assert.equal(log[0].easypaisa, 1);
  assert.equal(log[1].jazzcash, 1);
  assert.ok(!JSON.stringify(log).includes('Fake'));
  assert.equal(duplicateGuardMethodGroup('Cash at Hassan shop'), 'other');
  // Kharab satar bahar, dohri mahina satar jud jati hai.
  const cleaned = normalizeDuplicateGuardLog([
    { month: '2027-01', stopped: 2 }, { month: '2027-01', stopped: 3 }, { month: 'bad', stopped: 9 },
    { month: '2027-02', stopped: -1 },
  ]);
  assert.deepEqual(cleaned.map((r) => [r.month, r.stopped]), [['2027-01', 5]]);
});

test('storage decision: rokna aur save-anyway dono ginay jate hain', () => {
  const store = new Map();
  const storage = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, v),
  };
  recordDuplicateGuardDecision({ amount: 1500, method: 'Cash', date: '2027-01-02', kind: 'sameday' }, false, storage);
  recordDuplicateGuardDecision({ amount: 1500, method: 'Cash', date: '2027-01-02', kind: 'sameday' }, true, storage);
  const log = loadDuplicateGuardLog(storage);
  assert.equal(log[0].stopped, 1);
  assert.equal(log[0].confirmed, 1);
});

test('board: is mahina, pichla mahina, 6 mahine, share — sirf aggregate', () => {
  const log = [
    { month: '2027-01', stopped: 3, confirmed: 1, stoppedCents: 450000, cash: 2, easypaisa: 1, jazzcash: 1, other: 0, recent: 1, sameday: 3 },
    { month: '2026-12', stopped: 1, confirmed: 0, stoppedCents: 50000, cash: 1, easypaisa: 0, jazzcash: 0, other: 0, recent: 0, sameday: 1 },
  ];
  const board = duplicateGuardBoard(log, '2027-01');
  assert.equal(board.current.stopped, 3);
  assert.equal(board.previous.stopped, 1);
  assert.equal(board.stoppedDelta, 2);
  assert.equal(board.stoppedSharePercent, 75);
  assert.equal(board.last6.length, 6);
  assert.equal(board.last6[5].month, '2027-01');
  assert.equal(board.totals.stopped, 4);
  const html = duplicateGuardBoardHtml(board, {});
  assert.match(html, /PKR 4,500/);
  assert.ok(!html.includes('Fake'));
  const csv = duplicateGuardCsv(log);
  assert.match(csv, /2027-01,3,1,4500\.00,2,1,1,0,1,3/);
  assert.ok(!csv.includes('Fake'));
});

test('backup/export: aggregate section jata hai, restore safe-merge, export satar', () => {
  const log = normalizeDuplicateGuardLog([
    { month: '2027-01', stopped: 3, confirmed: 1, stoppedCents: 450000, cash: 2, easypaisa: 1, jazzcash: 1, other: 0, recent: 1, sameday: 3 },
  ]);
  const backup = createJsonBackup({ version: 1, customers: [], expenses: [] }, new Date(), { duplicateGuardLog: log });
  const doc = JSON.parse(backup);
  assert.equal(doc.settings.duplicateGuardLog[0].stopped, 3);
  const preview = previewJsonBackupMerge({ version: 1, customers: [], expenses: [] }, backup, {
    currentDuplicateGuardLog: [], currentDuplicateGuardLogStored: false,
  });
  assert.equal(preview.duplicateGuardLog?.[0].stopped, 3);
  assert.equal(preview.counts.duplicateGuardLogRestored, 1);
  const conflict = previewJsonBackupMerge({ version: 1, customers: [], expenses: [] }, backup, {
    currentDuplicateGuardLog: [{ month: '2026-12', stopped: 1 }], currentDuplicateGuardLogStored: true,
  });
  assert.equal(conflict.duplicateGuardLog, null);
  assert.ok(conflict.conflicts.some((c) => /Duplicate guard/.test(c.field)));
  const pack = buildExportPack({ customers: [], expenses: [], exportDate: '2027-01-02', duplicateGuardLog: log });
  assert.equal(pack.duplicateGuardCount, 1);
  assert.equal(pack.duplicateGuardLog[0].stoppedAmount, 4500);
  assert.match(exportPackCsv(pack, 'duplicateGuardLog'), /2027-01,3,1,4500,2,1,1,0,1,3/);
});

test('wiring: tamam interactive rastay ek hi guard, board aur backup jura hai', () => {
  const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
  const app = read('app.js');
  assert.match(app, /renderDuplicateGuardBoard\(\)/);
  assert.match(app, /duplicateGuardSection/);
  assert.match(app, /duplicateGuardLog: loadDuplicateGuardLog\(\)/);
  assert.match(app, /pendingBackupPreview\.duplicateGuardLog/);
  assert.ok((app.match(/findDuplicatePayment\(state/g) ?? []).length >= 6);
  assert.match(read('nav-quick-collect.js'), /leg2Duplicate = findDuplicatePayment/);
  assert.match(read('field-mode.js'), /findDuplicatePayment\(state/);
  assert.match(read('suspense-payments.js'), /recordDuplicateGuardDecision/);
  assert.match(read('bulk-collect.js'), /recordDuplicateGuardDecision/);
  const keys = Object.keys(TRANSLATIONS.en).filter((k) => k.startsWith('dupboard_'));
  assert.equal(keys.length, 19); // +dupboard_tid (21:01 TID guard)
  for (const key of keys) assert.ok(TRANSLATIONS.ur[key], key);
  assert.ok(t('dupguard_sameday_message', 'en', { count: 1, amount: 'x', method: 'Cash', date: '2027-01-02', month: '2027-01' }));
});

test('advance/split par ghalat warning nahi', () => {
  const advState = { customers: [{ id: 'fake-1', bills: [{ month: '2027-01', payments: [
    { id: 'a1', date: '2027-01-02', amount: 1500, method: 'Cash', kind: 'advance', targetMonth: '2027-02' },
    { id: 's1', date: '2027-01-02', amount: 750, method: 'Cash', splitGroupId: 'grp-1', splitLeg: 1 },
    { id: 's2', date: '2027-01-02', amount: 750, method: 'Cash', splitGroupId: 'grp-1', splitLeg: 2 },
  ] }] }] };
  // Mojooda advance satar aam candidate se nahi milti.
  assert.equal(findSameDayDuplicate(advState, { customerId: 'fake-1', amount: 1500, method: 'Cash', date: '2027-01-02' }), null);
  // Advance candidate par same-day warning nahi (double-tap recent guard alag hai).
  const normalState = { customers: [{ id: 'fake-1', bills: [{ month: '2027-01', payments: [
    { id: 'n1', date: '2027-01-02', amount: 1500, method: 'Cash' },
  ] }] }] };
  assert.equal(findSameDayDuplicate(normalState, { customerId: 'fake-1', amount: 1500, method: 'Cash', date: '2027-01-02', kind: 'advance' }), null);
  // Split jora ginti mein ek tender hai, do entry nahi.
  const splitDup = findSameDayDuplicate(advState, { customerId: 'fake-1', amount: 750, method: 'Cash', date: '2027-01-02' });
  assert.equal(splitDup.matchCount, 1);
  // Apni split leg ka jora warning nahi deta.
  assert.equal(findSameDayDuplicate(advState, { customerId: 'fake-1', amount: 750, method: 'Cash', date: '2027-01-02', splitGroupId: 'grp-1' }), null);
  // Wiring: advance surfaces kind nishan bhejte hain.
  const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  assert.equal((app.match(/kind: 'advance'/g) ?? []).length, 2);
});
