// CSS Phase 4 G14a — print pass A, dashboard part (dashboard.css only).
// Three grouped fixes inside the existing @media print block:
//  1. batch 30-3: briefing slip + KPI icon tiles opt into exact
//     print colour adjustment so status colour reaches paper.
//  2. batch 35-4: dashboard headings keep with the next line
//     (break-after avoid); p/li keep orphans/widows at 2.
//  3. batch 4h-2: dashboard cards that survive a plain print do
//     not split across pages (break-inside avoid).
// Fences: no new hex (distinct stays 2 (G42d hex tail, print slip only), plan581), no page:
// assignment, every new selector scoped so receipt/statement
// print flows in styles.css stay untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const css = root('dashboard.css');
const page = root('index.html');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');

// The one dashboard @media print block, brace-matched.
function printBlock() {
  const start = bare.indexOf('@media print');
  assert.ok(start > -1, 'dashboard print block exists');
  assert.equal(bare.indexOf('@media print', start + 1), -1, 'exactly one dashboard print block');
  let depth = 0;
  for (let i = bare.indexOf('{', start); i < bare.length; i++) {
    if (bare[i] === '{') depth++;
    if (bare[i] === '}' && --depth === 0) return bare.slice(start, i + 1);
  }
  throw new Error('unbalanced print block');
}
const print = printBlock();

test('G14a-1: briefing slip and KPI tiles print with exact colour adjustment', () => {
  const m = print.match(/([^{}]*)\{\s*print-color-adjust:\s*exact;\s*-webkit-print-color-adjust:\s*exact;\s*overflow-wrap:\s*anywhere;\s*\}/); // G13y9: print slip group also wraps long words
  assert.ok(m, 'exact colour rule with webkit twin exists in print block');
  for (const sel of [
    '.briefing-slip',
    '.briefing-slip .briefing-brand-name',
    '.briefing-slip .text-success',
    '.briefing-slip .text-warning',
    '.briefing-slip .text-danger',
    '#billingDashboard .home-kpi-card .ds-icon-tile',
  ]) {
    assert.ok(m[1].includes(sel), `exact-colour scope includes ${sel}`);
  }
  // No blanket exact: ink-saving default stays for everything else.
  assert.ok(!/(^|[,\s])\*\s*[,{]/.test(m[1]), 'no universal selector in exact-colour rule');
  assert.equal((print.match(/print-color-adjust/g) || []).length, 2, 'one rule, standard + webkit twin only');
});

test('G14a-2: dashboard headings are not stranded; text keeps 2-line orphans/widows', () => {
  assert.match(print, /#billingDashboard h2,\s*#billingDashboard h3,\s*#billingDashboard h4\s*\{\s*break-after:\s*avoid;\s*page-break-after:\s*avoid;\s*overflow-wrap:\s*anywhere;\s*\}/); // G13y9: print headings wrap long words
  assert.match(print, /#billingDashboard p,\s*#billingDashboard li\s*\{\s*orphans:\s*2;\s*widows:\s*2;\s*overflow-wrap:\s*anywhere;\s*\}/); // G13y9: print body text wraps long words
});

test('G14a-3: printing dashboard cards do not split across pages', () => {
  const m = print.match(/([^{}]*)\{\s*break-inside:\s*avoid;\s*page-break-inside:\s*avoid;\s*overflow-wrap:\s*anywhere;\s*\}/); // G13z8: print cards also wrap long words
  assert.ok(m, 'break-inside rule exists in print block');
  for (const card of [
    'home-kpi-card',
    'morning-briefing-card',
    'home-today-card',
    'recent-payments-card',
    'expired-holds-card',
    'power-outage-card',
  ]) {
    assert.ok(m[1].includes(`#billingDashboard .${card}`), `break scope includes ${card}`);
    assert.ok(page.includes(card), `${card} exists in index.html (selector reaches paper)`);
  }
  assert.ok(m[1].includes('.briefing-slip'), 'briefing slip does not split either');
  // Cards the print hide list strips need no break rule and get none.
  for (const hidden of ['summary-grid', 'dashboard-charts-region', 'provider-cost-breakdown', 'owner-command-panel']) {
    assert.ok(!m[1].includes(hidden), `${hidden} is print-hidden, not in break list`);
  }
});

test('G14a fences: scoped selectors only, no page:, hex distinct stays 2 (G42d hex tail, print slip only)', () => {
  // No bare heading/text selectors anywhere in the print block:
  // an unscoped h3/p rule would leak into receipt/statement flows.
  assert.ok(!/(^|[},])\s*h[1-6]\s*[,{]/.test(print), 'no bare heading selector in print block');
  assert.ok(!/(^|[},])\s*(p|li)\s*[,{]/.test(print), 'no bare p/li selector in print block');
  assert.ok(!/page\s*:/.test(print), 'no page: assignment (Plan 572 owns @page)');
  // Same counting as plan581: comments stripped first. (Raw count
  // including comments is 86 on base and after this PR alike — the
  // G14a rules and comments add no hex at all.)
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0, `dashboard.css distinct hex stays 0 (G13k2), got ${distinct.size}`); // G13k2: print ink respelled
});
