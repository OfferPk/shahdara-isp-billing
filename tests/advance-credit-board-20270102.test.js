// Chief Gemini HAAN 20:01: advance credit balance board aggregate.
// Pattern-fake sirf.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  buildAdvanceCreditBoard, advanceCreditBoardHtml, advanceCreditCsv,
} from '../advance-credit-board.js';
import { TRANSLATIONS, t } from '../nav-language.js';

const cust = (over) => ({
  id: 'fake-x', customerNumber: 1, name: 'Fake One', mohalla: 'Fake Mohalla',
  packageSpeed: '20 Mbps', archived: false, bills: [], ...over,
});
const alloc = (rows) => ({ byPaymentId: new Map(rows.map((r, i) => [`p${i}`, r])) });

test('area/package/target aggregate, zaati data board par nahi', () => {
  const state = { customers: [
    cust({ id: 'a' }),
    cust({ id: 'b', customerNumber: 2, name: 'Fake Two', packageSpeed: '10 Mbps' }),
    cust({ id: 'c', customerNumber: 3, name: 'Fake Three', mohalla: 'Doosra Mohalla', archived: true }),
  ] };
  const board = buildAdvanceCreditBoard(state, '2027-01', alloc([
    { customerId: 'a', unappliedCreditCents: 300000, targetMonth: '2027-02' },
    { customerId: 'a', unappliedCreditCents: 100000, targetMonth: null },
    { customerId: 'b', unappliedCreditCents: 200000, targetMonth: '2027-04' },
    { customerId: 'c', unappliedCreditCents: 900000, targetMonth: null },
  ]));
  assert.equal(board.holders, 2);
  assert.equal(board.totalCreditCents, 600000);
  assert.equal(board.dueNextCents, 300000);
  assert.equal(board.futureCents, 200000);
  assert.equal(board.untargetedCents, 100000);
  assert.equal(board.byArea[0].label, 'Fake Mohalla');
  assert.equal(board.byArea[0].holders, 2);
  assert.equal(board.byPackage[0].label, '20 Mbps');
  assert.equal(board.byTargetMonth.length, 3);
  const html = advanceCreditBoardHtml(board, {});
  assert.ok(!html.includes('Fake One') && !html.includes('Fake Two'));
  assert.match(advanceCreditCsv(board), /total,"2027-01",2,6000\.00/);
});

test('wiring: board aur i18n parity', () => {
  const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  assert.match(app, /renderAdvanceCreditBoard\(\)/);
  assert.match(app, /advanceCreditSection/);
  const keys = Object.keys(TRANSLATIONS.en).filter((k) => k.startsWith('advcredit_'));
  assert.equal(keys.length, 20);
  for (const key of keys) assert.ok(TRANSLATIONS.ur[key], key);
  assert.ok(t('advcredit_summary', 'ur', { holders: 2, amount: 'PKR 6,000' }).includes('2'));
});
