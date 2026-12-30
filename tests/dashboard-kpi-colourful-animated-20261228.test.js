// Chief 2026-12-28 "Kpi ko mazeed clourfull animated bnaow":
// presentation only — har card apna gradient, count-up asal figure
// par land karta hai, reduced-motion par foran final, hisaab/ids same.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderDashboardCashInHand, setCashInHandValueAnimator } from '../dashboard-cash-in-hand.js';

const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');

// Har card ka apna rang (pattern-fake, asal number kahin nahi)
for (const grad of [
  'linear-gradient(135deg,#065f46,#047857)', // Today teal-green (Batch25 contrast)
  'linear-gradient(135deg,#064e3b,#047857)', // Month hero emerald (pin barqarar)
  'linear-gradient(135deg,#881337,#be123c)', // Dues rose-red (Batch25 contrast)
  'linear-gradient(135deg,#134e4a,#115e59)', // Cash deep teal (Batch25, Chief orange khatam)
  'linear-gradient(135deg,#1e3a8a,#1d4ed8)', // Active indigo-blue (Batch25 contrast)
  'linear-gradient(135deg,#4c1d95,#7c3aed)', // Wada violet
]) assert.ok(index.includes(grad), grad);
for (const id of ['kpiTodayCollection', 'kpiMonthCollectionBilled', 'kpiTotalDue',
  'cihCashTotal', 'dashboardActiveCustomers', 'wadaHomePercent',
  'kpiActiveBarFill', 'wadaHomeBarFill']) {
  assert.ok(index.includes(`id="${id}"`), id);
}

// Count-up helper: reduced-motion ehtaram, superseded render jeet-ta
// hai, final hamesha format(goal).
assert.ok(app.includes("matchMedia('(prefers-reduced-motion: reduce)')"));
assert.ok(app.includes('function kpiCountUp(el, target, format)'));
assert.ok(app.includes('el.textContent = format(goal);'));
assert.ok(app.includes('if (el._kpiAnimToken !== token) return;'));
assert.ok(app.includes('function kpiCardMotion(card)'));
assert.ok(app.includes("card.addEventListener('pointerdown', press);"));
assert.ok(app.includes('function kpiBarShimmer(fill, pct)'));
assert.ok(app.includes('iterations: 3')); // infinite shimmer nahi

// Har value site count-up se, hisaab wahi purana
assert.ok(app.includes('kpiCountUp(kpiTodayEl, todayPayments ? totals.todayCollection : 0'));
assert.ok(app.includes('kpiCountUp(kpiMonthEl, kpis.currentMonthCollection || 0'));
assert.ok(app.includes('kpiCountUp(kpiDuesEl, totals.totalDue'));
assert.ok(app.includes('kpiCountUp(activeSubscribersEl, kpis.activeSubscribers'));
assert.ok(app.includes('kpiCountUp(percentEl, summary.percentKept'));
// Khaali imaandari se khaali: not-set / dash text animation ke baghair
assert.ok(app.includes("kpiDuesEl.textContent = t('dash_not_set');"));
assert.ok(app.includes("percentEl.textContent = '—';"));

// Cash module: baghair adapter purana foran-write, adapter ke saath
// wohi asal raqam animator ko jati hai (figure nahi badalti).
const els = {};
const doc = { getElementById: (id) => (els[id] ??= { textContent: '', hidden: false }) };
renderDashboardCashInHand(doc, { amountCents: 123450, count: 2, oldestDate: null, oldestAgeDays: 0 });
assert.equal(els.cihCashTotal.textContent, 'PKR 1,234.50');
let animated = null;
setCashInHandValueAnimator((el, amount) => { animated = amount; el.textContent = `PKR ${amount}`; });
renderDashboardCashInHand(doc, { amountCents: 123450, count: 2, oldestDate: null, oldestAgeDays: 0 });
assert.equal(animated, 1234.5);
setCashInHandValueAnimator(null);
renderDashboardCashInHand(doc, { amountCents: 0, count: 0, oldestDate: null, oldestAgeDays: 0 });
assert.equal(els.cihCashTotal.textContent, 'PKR 0');

console.log('dashboard-kpi-colourful-animated: all pass');
