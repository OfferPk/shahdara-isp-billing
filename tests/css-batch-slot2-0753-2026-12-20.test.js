import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const css = read('styles.css');
const index = read('index.html');
test('slot2 0753: QC amount cascade ID scope beats .modal input', () => {
  assert.ok(css.includes('#quickCollectModal .qc-amount-input {\n  font-size: 1.3rem;'));
  assert.ok(css.includes('#quickCollectModal .qos-amount-value {\n  flex: 1 1 auto;'));
});
test('slot2 0753: PnL/MoM window toggle swaps inline selected colours', () => {
  const pnl = read('dashboard-pnl.js');
  assert.ok(pnl.includes('paintPnlWindowButtons'));
  assert.ok(pnl.includes("btn.style.background = on ? 'var(--accent, #0e5b4d)' : 'var(--card-bg, #fff)'"));
  const mom = read('dashboard-mom-growth.js');
  assert.ok(mom.includes("b.style.background = on ? 'var(--accent, #0e5b4d)' : 'var(--card-bg, #fff)'"));
});
test('slot2 0753: dashboard KPI values use flipping tokens, no inline hex', () => {
  for (const id of ['areaCollectionsKpiBilled','areaCollectionsKpiCollected','areaCollectionsKpiOutstanding','packageRevenueKpiBilled','packageRevenueKpiCollected','packageRevenueKpiOutstanding','packageRevenueKpiArpu','pnlKpiIncome','pnlKpiExpenses','pnlKpiProfit','pnlKpiMargin','pnlKpiOer','momKpiSubscribers','momKpiBilled','momKpiCollected','momKpiProfit','modalTargetCollectedVal','modalTargetRemainingVal']) {
    const m = index.match(new RegExp(`id="${id}"[^>]*style="color:\\s*([^;"]+);"`));
    assert.ok(m, id);
    assert.ok(m[1].startsWith('var(--'), `${id} token colour, got ${m[1]}`);
  }
});
test('slot2 0753: KPI JS colours use tokens (print slips untouched)', () => {
  assert.ok(read('dashboard-pnl.js').includes("kpiProfit.style.color = pnlData.summary.totalNetProfit >= 0 ? 'var(--ds-success)' : 'var(--ds-danger)'"));
  assert.equal((read('dashboard-mom-growth.js').match(/style\.color = pct >= 0 \? 'var\(--ds-success\)' : 'var\(--ds-danger\)'/g) || []).length, 4);
  assert.ok(read('dashboard-area-collections.js').includes('color: var(--ds-success);">'));
  assert.ok(read('dashboard-package-revenue.js').includes('color:var(--qc-purple-text);">PKR ${(r.arpu'));
});
test('slot2 0753: expenses mobile card wraps long note/category, amount stays in', () => {
  assert.ok(css.includes('grid-template-columns: minmax(0, 1fr) auto;'));
  assert.ok(css.includes('th[scope="row"] {\n    grid-area: category;\n    white-space: normal;\n    overflow-wrap: anywhere;'));
  assert.ok(css.includes('td:nth-child(5) .expense-note-text {\n    display: inline-block;\n    max-width: 100%;'));
});
test('slot2 0753: target history table scrolls (Status reachable)', () => {
  assert.ok(index.includes('<div class="modal-table-scroll-wrapper">\n            <table class="target-history-table">'));
});
