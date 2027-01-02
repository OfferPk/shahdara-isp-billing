// Chief Gemini HAAN (10:01): package margin board billing roop.
// Pattern-fake sirf, ghara kharcha kabhi nahi.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  buildPackageMargin, packageMarginBoardHtml, packageMarginCsv,
} from '../package-margin.js';
import { TRANSLATIONS, t } from '../nav-language.js';

const cust = (over) => ({
  id: 'fake-x', customerNumber: 1, name: 'Fake One', packageSpeed: '20 Mbps',
  monthlySellingAmount: 3000, monthlyPurchaseCost: 1800, archived: false,
  serviceStatus: 'active', bills: [], ...over,
});
const bill = (payments) => ({ month: '2027-01', dueAmount: 3000, payments });

test('wasooli banam record cost, voided bahar, margin feesad', () => {
  const state = {
    customers: [
      cust({ id: 'a', bills: [bill([
        { amount: 3000, date: '2027-01-05' },
        { amount: 9999, date: '2027-01-06', voided: 'yes' },
        { amount: 500, date: '2026-12-20' },
      ])] }),
      cust({ id: 'b', customerNumber: 2, name: 'Fake Two', bills: [bill([{ amount: 1500, date: '2027-01-07' }])] }),
      cust({ id: 'c', customerNumber: 3, name: 'Fake Three', packageSpeed: '10 Mbps', monthlyPurchaseCost: null, bills: [{ month: '2027-01', dueAmount: 2000, payments: [{ amount: 2000, date: '2027-01-08' }] }] }),
      cust({ id: 'd', customerNumber: 4, name: 'Fake Four', archived: true, bills: [bill([{ amount: 3000, date: '2027-01-05' }])] }),
    ],
    expenses: [
      { amount: 5000, date: '2027-01-10' },
      { amount: 700, date: '2026-12-10' },
    ],
  };
  const board = buildPackageMargin(state, '2027-01');
  assert.equal(board.customers, 3);
  assert.equal(board.totalCollectedCents, 650000);
  assert.equal(board.totalBilledCents, 800000);
  assert.equal(board.totalCostCents, 360000);
  assert.equal(board.costUnknown, 1);
  // Ek cost ghair-maloom hai to kul margin ghara nahi banta.
  assert.equal(board.totalMarginCents, null);
  assert.equal(board.expensesCents, 500000);
  assert.equal(board.expenseCount, 1);
  const row20 = board.rows.find((r) => r.label === '20 Mbps');
  assert.equal(row20.marginCents, 450000 - 360000);
  assert.equal(row20.collectionPercent, 75);
  const row10 = board.rows.find((r) => r.label === '10 Mbps');
  assert.equal(row10.marginCents, null);
});

test('board aggregate zaati data nahi, khaali imaandari se', () => {
  const board = buildPackageMargin({ customers: [cust({ id: 'a', bills: [bill([{ amount: 3000, date: '2027-01-05' }])] })], expenses: [] }, '2027-01');
  const html = packageMarginBoardHtml(board, {});
  assert.ok(!html.includes('Fake One'));
  assert.ok(html.includes('20 Mbps'));
  assert.equal(board.totalMarginCents, 120000);
  assert.match(packageMarginCsv(board), /EXPENSES_RECORD_NOT_SPLIT/);
  const empty = buildPackageMargin({ customers: [], expenses: [] }, '2027-01');
  assert.equal(empty.rows.length, 0);
  assert.equal(empty.totalMarginCents, null);
  assert.ok(packageMarginBoardHtml(empty, {}).includes('PKR 0'));
});

test('wiring: board aur i18n parity', () => {
  const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  assert.match(app, /renderPackageMarginBoard\(\)/);
  assert.match(app, /packageMarginSection/);
  const keys = Object.keys(TRANSLATIONS.en).filter((k) => k.startsWith('pkgmargin_'));
  assert.equal(keys.length, 22);
  for (const key of keys) assert.ok(TRANSLATIONS.ur[key], key);
  assert.ok(t('pkgmargin_summary', 'ur', { month: '2027-01', collected: 'PKR 6,500', cost: 'PKR 3,600' }).includes('6,500'));
});
