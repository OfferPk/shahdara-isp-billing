// Chief Gemini HAAN No.15: advance balance khatam-honay reminder.
// Pattern-fake sirf.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  buildAdvanceEnding, advanceEndingBoardHtml, advanceEndingPillHtml,
  advanceEndingCsv, nextMonthKey,
} from '../advance-ending.js';
import { TRANSLATIONS, t } from '../nav-language.js';

const cust = (over) => ({
  id: 'fake-x', customerNumber: 1, name: 'Fake One', packageSpeed: '20 Mbps',
  monthlySellingAmount: 3000, monthlyPriceSchedule: [], archived: false,
  serviceStatus: 'active', bills: [], ...over,
});
const alloc = (rows) => ({ byPaymentId: new Map(rows.map((r, i) => [`p${i}`, r])) });

test('ending/lastFull/safe/unknown alag ginti, shortfall saaf', () => {
  const state = { customers: [
    cust({ id: 'a' }), cust({ id: 'b', customerNumber: 2, name: 'Fake Two' }),
    cust({ id: 'c', customerNumber: 3, name: 'Fake Three' }),
    cust({ id: 'd', customerNumber: 4, name: 'Fake Four', monthlySellingAmount: null }),
    cust({ id: 'e', customerNumber: 5, name: 'Fake Five' }),
    cust({ id: 'f', customerNumber: 6, name: 'Fake Six', archived: true }),
  ] };
  const board = buildAdvanceEnding(state, '2027-01', alloc([
    { customerId: 'a', unappliedCreditCents: 100000, targetMonth: '2027-02' },
    { customerId: 'b', unappliedCreditCents: 300000, targetMonth: null },
    { customerId: 'c', unappliedCreditCents: 700000, targetMonth: null },
    { customerId: 'd', unappliedCreditCents: 50000, targetMonth: null },
    { customerId: 'e', unappliedCreditCents: 900000, targetMonth: '2027-03' },
    { customerId: 'f', unappliedCreditCents: 100000, targetMonth: null },
  ]));
  assert.equal(board.nextMonth, '2027-02');
  assert.equal(board.holders, 4); // e ka advance March ka, f archived
  assert.equal(board.ending, 1);
  assert.equal(board.endingShortfallCents, 200000);
  assert.equal(board.lastFull, 1);
  assert.equal(board.safe, 1);
  assert.equal(board.unknownPrice, 1);
  assert.equal(board.statusByCustomer.a.status, 'ending');
  assert.equal(nextMonthKey('2027-12'), '2028-01');
});

test('board aggregate zaati data nahi, pill rang haalat par', () => {
  const board = buildAdvanceEnding({ customers: [cust({ id: 'a' })] }, '2027-01',
    alloc([{ customerId: 'a', unappliedCreditCents: 100000, targetMonth: null }]));
  const html = advanceEndingBoardHtml(board, {});
  assert.ok(!html.includes('Fake One'));
  assert.ok(html.includes('20 Mbps'));
  assert.match(advanceEndingPillHtml('ending', {}), /adv-ending-pill/);
  assert.match(advanceEndingPillHtml('lastFull', {}), /adv-lastfull-pill/);
  assert.equal(advanceEndingPillHtml('safe', {}), '');
  assert.match(advanceEndingCsv(board), /2027-01,2027-02,1,1,0,0,0/);
});

test('wiring: board, dues strip, reminder pill, i18n parity', () => {
  const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  assert.match(app, /renderAdvanceEndingBoard\(\)/);
  assert.match(app, /advanceEndingSection/);
  assert.match(app, /advanceEndingDuesStrip/);
  assert.match(app, /advanceEndingPillHtml\(/);
  const keys = Object.keys(TRANSLATIONS.en).filter((k) => k.startsWith('advend_'));
  assert.equal(keys.length, 24);
  for (const key of keys) assert.ok(TRANSLATIONS.ur[key], key);
  assert.ok(t('advend_summary', 'ur', { month: '2027-02', ending: 2, amount: 'PKR 4,000' }).includes('2'));
});
