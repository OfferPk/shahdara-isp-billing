// Batch25 Dashboard (Chief 2026-12-30): orange Cash in Hand card
// khatam — deep teal, har lafz saaf, card chhota, dohra detail
// khatam. Saath Today/Dues/Active halka sira gehra taake chhota
// matan 4.5:1 contrast se oopar parha jaye. Pattern-fake only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderDashboardCashInHand } from '../dashboard-cash-in-hand.js';

const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');

function luminance(hex) {
  const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}
function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

test('B25 cash card orange nahi, deep teal, compact, matan contrast 4.5+', () => {
  const card = index.slice(index.indexOf('id="kpiCardCash"') - 200, index.indexOf('id="kpiCardCash"') + 900);
  assert.ok(!card.includes('#92400e') && !card.includes('#d97706') && !card.includes('#fef3c7'), 'orange baqi hai');
  assert.ok(card.includes('linear-gradient(135deg,#134e4a,#115e59)'));
  assert.ok(card.includes('padding:10px 12px'), 'card compact nahi');
  assert.ok(contrast('#115e59', '#ccfbf1') >= 4.5, `sub contrast ${contrast('#115e59', '#ccfbf1')}`);
  assert.ok(contrast('#115e59', '#ffffff') >= 4.5);
  assert.ok(app.includes("color:#ccfbf1;font-weight:600"), 'bridge satar rang saaf nahi');
});

test('B25 Today/Dues/Active sub contrast 4.5+', () => {
  assert.ok(index.includes('linear-gradient(135deg,#065f46,#047857)'));
  assert.ok(contrast('#047857', '#d1fae5') >= 4.5);
  assert.ok(index.includes('linear-gradient(135deg,#881337,#be123c)'));
  assert.ok(contrast('#be123c', '#ffe4e6') >= 4.5);
  assert.ok(index.includes('linear-gradient(135deg,#1e3a8a,#1d4ed8)'));
  assert.ok(contrast('#1d4ed8', '#dbeafe') >= 4.5);
});

test('B25 cash gintee + oldest ek satar, dohra detail nahi, rakam wahi', () => {
  const els = {};
  const doc = { getElementById: (id) => (els[id] ??= { textContent: '', hidden: false }) };
  renderDashboardCashInHand(doc, {
    amountCents: 490050, count: 3, oldestDate: '2026-12-27', oldestAgeDays: 3
  });
  assert.equal(els.cihCashTotal.textContent, 'PKR 4,900.50');
  assert.match(els.cihCashLine.textContent, /^3 payments in hand · Oldest 2026-12-27/);
  assert.equal(els.cihCashOldest.hidden, true);
  assert.equal(els.cihCashOldest.textContent, '');
  // Aaj ki cash par oldest satar nahi judti, gintee akeli saaf hai.
  renderDashboardCashInHand(doc, {
    amountCents: 10000, count: 1, oldestDate: '2026-12-30', oldestAgeDays: 0
  });
  assert.equal(els.cihCashLine.textContent, '1 payment in hand');
});
