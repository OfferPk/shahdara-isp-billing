// Chief Gemini HAAN 19:01: installation fee baqi board mahina/area.
// Pattern-fake sirf, unknown ghara nahi.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  buildInstallFeeBalance, installFeeBalanceBoardHtml, installFeeBalanceCsv,
} from '../install-fee-balance.js';
import { TRANSLATIONS, t } from '../nav-language.js';

const cust = (over) => ({
  id: 'fake-x', customerNumber: 1, name: 'Fake One', mohalla: 'Fake Mohalla',
  connectionFee: 20000, connectionFeeCollected: 20000,
  connectionDate: '2027-01-03', archived: false, bills: [], ...over,
});

test('mahina/area wasool banam baqi, unknown alag imaandari se', () => {
  const state = { customers: [
    cust({ id: 'a' }),
    cust({ id: 'b', customerNumber: 2, name: 'Fake Two', connectionFeeCollected: 10000 }),
    cust({ id: 'c', customerNumber: 3, name: 'Fake Three', connectionFeeCollected: null, mohalla: 'Doosra Mohalla', connectionDate: '2026-12-15' }),
    cust({ id: 'd', customerNumber: 4, name: 'Fake Four', connectionFee: null, connectionFeeCollected: null, connectionDate: null }),
    cust({ id: 'e', customerNumber: 5, name: 'Fake Five', connectionFeeCollected: 0, connectionDate: null }),
    cust({ id: 'f', customerNumber: 6, name: 'Fake Six', archived: true, connectionFeeCollected: 0 }),
    cust({ id: 'b', customerNumber: 2, name: 'Fake Two duplicate', connectionFeeCollected: 10000 }),
  ] };
  const board = buildInstallFeeBalance(state, '2027-01');
  assert.equal(board.total.customers, 5);
  assert.equal(board.total.writtenCents, 8000000);
  assert.equal(board.total.collectedCents, 3000000);
  assert.equal(board.total.remainingCents, 3000000); // b 10k + e 20k
  assert.equal(board.total.remainingCount, 2);
  assert.equal(board.total.unknownCount, 1);
  assert.equal(board.total.unknownCents, 2000000);
  assert.equal(board.total.notWrittenCount, 1);
  assert.equal(board.thisMonth.remainingCents, 1000000);
  assert.equal(board.undated.remainingCents, 2000000);
  assert.equal(board.byMonth[0].label, '2027-01');
  assert.equal(board.byArea[0].label, 'Fake Mohalla');
  assert.equal(board.collectionPercent, 50);
});

test('board aggregate zaati data nahi, over-collected alag', () => {
  const board = buildInstallFeeBalance({ customers: [
    cust({ id: 'a', connectionFee: 10000, connectionFeeCollected: 12000 }),
  ] }, '2027-01');
  assert.equal(board.total.overCount, 1);
  assert.equal(board.total.remainingCents, 0);
  const html = installFeeBalanceBoardHtml(board, {});
  assert.ok(!html.includes('Fake One'));
  assert.ok(html.includes('Fake Mohalla'));
  assert.match(installFeeBalanceCsv(board), /total,"total",1,10000\.00,12000\.00/);
});

test('wiring: board aur i18n parity, Pending hissa achhoota', () => {
  const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  assert.match(app, /renderInstallFeeBalanceBoard\(\)/);
  assert.match(app, /installFeeBalanceSection/);
  const keys = Object.keys(TRANSLATIONS.en).filter((k) => k.startsWith('instfee_'));
  assert.equal(keys.length, 22);
  for (const key of keys) assert.ok(TRANSLATIONS.ur[key], key);
  assert.ok(t('instfee_summary', 'ur', { remaining: 2, amount: 'PKR 30,000' }).includes('2'));
});
