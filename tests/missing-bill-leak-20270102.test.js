// Chief Gemini HAAN 2027-01-02 (15:01): missing-bill leak board —
// active customer jin ka is mahine bill nahi bana, sirf aggregate
// area/package ginti. Pattern-fake sirf.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  buildMissingBillBoard, missingBillBoardWithPrevious,
  missingBillBoardHtml, missingBillCsv,
} from '../missing-bill-leak.js';
import { TRANSLATIONS, t } from '../nav-language.js';
import { buildExportPack, exportPackCsv } from '../export-pack.js';

const sched = (amount, effectiveMonth = '2026-01') => [{ amount, effectiveMonth }];
const state = {
  customers: [
    // Billed: priced bill mojood.
    { id: 'fake-1', name: 'Fake One', mohalla: 'Area A', packageSpeed: '10 Mbps', serviceStatus: 'active',
      monthlyPriceSchedule: sched(1500), bills: [{ month: '2027-01', dueAmount: 1500, payments: [] }] },
    // Leak: bill row hi nahi.
    { id: 'fake-2', name: 'Fake Two', mohalla: 'Area A', packageSpeed: '10 Mbps', serviceStatus: 'active',
      monthlyPriceSchedule: sched(1500), bills: [{ month: '2026-12', dueAmount: 1500, payments: [] }] },
    // Leak: unpriced bill row.
    { id: 'fake-3', name: 'Fake Three', mohalla: 'Area B', packageSpeed: '20 Mbps', serviceStatus: 'active',
      monthlySellingAmount: 2000, bills: [{ month: '2027-01', dueAmount: null, payments: [] }] },
    // Advance covered: Dec bill par zyada adaigi, credit Jan ko dhakta hai.
    { id: 'fake-4', name: 'Fake Four', mohalla: 'Area B', packageSpeed: '20 Mbps', serviceStatus: 'active',
      monthlyPriceSchedule: sched(2000),
      bills: [{ month: '2026-12', dueAmount: 2000, payments: [{ id: 'p4', date: '2026-12-05', amount: 4000, method: 'Cash' }] }] },
    // Bahar: archived / free / paused / offline / not started.
    { id: 'fake-5', name: 'Fake Five', archived: true, monthlyPriceSchedule: sched(1500), bills: [] },
    { id: 'fake-6', name: 'Fake Six', isFreeConnection: true, monthlyPriceSchedule: sched(1500), bills: [] },
    { id: 'fake-7', name: 'Fake Seven', paused: true, pauseStartDate: '2027-01-01', monthlyPriceSchedule: sched(1500), bills: [] },
    { id: 'fake-8', name: 'Fake Eight', serviceStatus: 'offline', monthlyPriceSchedule: sched(1500), bills: [] },
    { id: 'fake-9', name: 'Fake Nine', billingStartMonth: '2027-02', monthlyPriceSchedule: sched(1500), bills: [] },
    // Leak magar qeemat ghair-maloom; not-set status bhi eligible hai.
    { id: 'fake-10', name: 'Fake Ten', mohalla: 'Area A', packageSpeed: '', bills: [] },
    // Dohri id satar duplicate hisaab nahi.
    { id: 'fake-2', name: 'Fake Two Copy', mohalla: 'Area A', packageSpeed: '10 Mbps', serviceStatus: 'active',
      monthlyPriceSchedule: sched(1500), bills: [] },
  ],
};

test('board: eligible/billed/leak aur bahar wali qismein imaandaar', () => {
  const board = buildMissingBillBoard(state, '2027-01');
  assert.equal(board.eligible, 5);
  assert.equal(board.billed, 1);
  assert.equal(board.leak, 3);
  assert.equal(board.noBill, 2);
  assert.equal(board.unpricedBill, 1);
  assert.equal(board.advanceCovered, 1);
  assert.equal(board.unknownPrice, 1);
  assert.equal(board.leakExpectedCents, 350000);
  assert.equal(board.leakSharePercent, 60);
  assert.deepEqual(board.excluded, { archived: 1, free: 1, paused: 1, notStarted: 1, offline: 1 });
});

test('area/package aggregate, zaati data board par nahi', () => {
  const view = missingBillBoardWithPrevious(state, '2027-01');
  const areaA = view.current.byArea.find((row) => row.label === 'Area A');
  assert.equal(areaA.leak, 2);
  assert.equal(areaA.expectedCents, 150000);
  const pkg10 = view.current.byPackage.find((row) => row.label === '10 Mbps');
  assert.equal(pkg10.leak, 1);
  const html = missingBillBoardHtml(view, {});
  assert.match(html, /PKR 3,500/);
  assert.ok(!html.includes('Fake'));
  const csv = missingBillCsv(view);
  assert.match(csv, /2027-01,5,1,3,2,1,1,0,1,3500\.00,1,1,1,1,1/);
  assert.ok(!csv.includes('Fake'));
});

test('slash mahina wohi bill, kharab mahina khaali board', () => {
  const slash = { customers: [{ id: 'fake-1', serviceStatus: 'active', monthlyPriceSchedule: sched(1500),
    bills: [{ month: '2027/01', dueAmount: 1500, payments: [] }] }] };
  assert.equal(buildMissingBillBoard(slash, '2027-01').billed, 1);
  assert.equal(buildMissingBillBoard(state, '2027-13').eligible, 0);
  assert.equal(buildMissingBillBoard(null, '2027-01').leak, 0);
});

test('wiring: board Analytics mein duplicate guard ke baad, i18n parity', () => {
  const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  assert.match(app, /renderMissingBillBoard\(\)/);
  assert.match(app, /missingBillSection/);
  assert.match(app, /missingBillBoardWithPrevious\(state/);
  const keys = Object.keys(TRANSLATIONS.en).filter((k) => k.startsWith('missbill_'));
  assert.ok(keys.length >= 18, String(keys.length));
  for (const key of keys) assert.ok(TRANSLATIONS.ur[key], key);
  assert.ok(t('missbill_summary', 'en', { month: '2027-01', leak: 3, amount: 'PKR 3,500' }));
});

test('export pack: aggregate area/package satar, zaati data nahi', () => {
  const board = buildMissingBillBoard(state, '2027-01');
  const pack = buildExportPack({ customers: [], expenses: [], exportDate: '2027-01-02', missingBillBoard: board });
  assert.ok(pack.missingBillCount >= 3);
  const csv = exportPackCsv(pack, 'missingBillLeak');
  assert.match(csv, /2027-01,area,Area A,2,1500/);
  assert.ok(!csv.includes('Fake'));
});
