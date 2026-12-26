// Top Defaulters modal mobile layout fix (2026-12-17, user spec):
// 1) debt-concentration rows are 2-row flex (name ellipsis + amount
//    nowrap, metadata row, bar) so long names cannot collide with the
//    amount; 2) modal is a flex column with fixed header/footer and a
//    dedicated scrollable body, so scrolled content never leaks above
//    the header; 3) compact header (eyebrow/title/close only) with the
//    Urdu subtitle (dir=rtl) and balance strip at the top of the
//    scroll body, amount nowrap; 4) KPI values nowrap with the clamp
//    size so PKR amounts stay on one line in the 2x2 grid.
// Synthetic fixture only — no real names or figures.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { renderTopDefaultersSvg } from '../dashboard-top-defaulters.js';

const html = fs.readFileSync(path.resolve('./index.html'), 'utf-8');
const css = fs.readFileSync(path.resolve('./styles.css'), 'utf-8');
const js = fs.readFileSync(path.resolve('./dashboard-top-defaulters.js'), 'utf-8');

function modalSlice() {
  const start = html.indexOf('id="topDefaultersModal"');
  const end = html.indexOf('<dialog', start + 1);
  return html.slice(start, end === -1 ? undefined : end);
}
function rule(selector) {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = new RegExp(esc + '\\s*\\{([^}]*)\\}').exec(css);
  return m ? m[1] : '';
}

const chart = renderTopDefaultersSvg({
  accounts: [
    { id: 'CUST-B1', rank: 1, name: 'Very Long Synthetic Subscriber Name Example', area: 'Example Area', unpaidMonthsCount: 0, totalOutstanding: 3200, riskCategory: 'moderate' },
  ],
  metrics: { topConcentrationPercent: 7, topDefaultersDues: 3200, totalReceivablesDues: 44400 },
});

test('mobile fix 1: bar row is head flex + metadata row + bar, in that order', () => {
  const head = chart.indexOf('td-bar-head');
  const meta = chart.indexOf('td-bar-meta');
  const track = chart.indexOf('td-bar-track');
  assert.ok(head >= 0 && meta > head && track > meta, 'head, metadata, bar order');
  assert.ok(chart.includes('Example Area · 0m'), 'metadata carries area and age');
  assert.ok(chart.includes('>PKR 3,200</span>'), 'amount is its own element');
  const headCss = rule('.td-bar-head');
  assert.match(headCss, /display:\s*flex/);
  assert.match(headCss, /justify-content:\s*space-between/);
  assert.match(headCss, /align-items:\s*baseline/);
  assert.match(headCss, /gap:\s*var\(--space-2-5\)/); // 10px step token
  const nameCss = rule('.td-bar-name');
  assert.match(nameCss, /min-width:\s*0/);
  assert.match(nameCss, /flex:\s*1/);
  assert.match(nameCss, /overflow:\s*hidden/);
  assert.match(nameCss, /text-overflow:\s*ellipsis/);
  assert.match(nameCss, /white-space:\s*nowrap/);
  assert.match(rule('.td-bar-row'), /min-width:\s*0/, 'grid row must shrink so the amount is not clipped');
  const amountCss = rule('.td-bar-amount');
  assert.match(amountCss, /flex-shrink:\s*0/);
  assert.match(amountCss, /white-space:\s*nowrap/);
  assert.match(amountCss, /font-variant-numeric:\s*tabular-nums/);
});

test('mobile fix 2: modal flex column, fixed header/footer, scrollable body', () => {
  const shell = rule('#topDefaultersModal[open]');
  assert.match(shell, /display:\s*flex/);
  assert.match(shell, /flex-direction:\s*column/);
  assert.match(shell, /overflow:\s*hidden/);
  const body = rule('.top-defaulters-modal .billing-modal-body');
  assert.match(body, /flex:\s*1/);
  assert.match(body, /min-height:\s*0/);
  assert.match(body, /overflow-y:\s*auto/);
  const header = rule('#topDefaultersModal .billing-modal-header');
  assert.match(header, /flex:\s*0 0 auto/);
  assert.match(header, /position:\s*static/);
  const footer = rule('#topDefaultersModal .billing-modal-footer');
  assert.match(footer, /flex:\s*0 0 auto/);
  assert.match(footer, /position:\s*static/);
});

test('mobile fix 3: compact header; Urdu subtitle and balance strip in scroll body', () => {
  const modal = modalSlice();
  const headerEnd = modal.indexOf('</header>');
  const header = modal.slice(0, headerEnd);
  assert.ok(header.includes('HIGH-RISK RECEIVABLES'), 'eyebrow stays in header');
  assert.ok(header.includes('id="topDefaultersModalTitle"'), 'title stays in header');
  assert.ok(header.includes('id="closeTopDefaultersModalBtn"'), 'close stays in header');
  assert.ok(!header.includes('urdu-subtitle'), 'Urdu subtitle leaves the header');
  assert.ok(!header.includes('topDefaultersHeaderTotal'), 'balance leaves the header');
  const bodyAt = modal.indexOf('billing-modal-body');
  const introAt = modal.indexOf('td-modal-intro');
  const toolbarAt = modal.indexOf('defaulters-toolbar-container');
  assert.ok(introAt > bodyAt && introAt < toolbarAt, 'intro strip is at the top of the scroll body');
  assert.ok(modal.includes('<span class="urdu-subtitle" dir="rtl">'), 'Urdu subtitle is dir=rtl');
  assert.ok(modal.includes('data-i18n="qp_total_outstanding"'), 'balance label keeps its i18n key');
  assert.ok(modal.indexOf('td-balance-label') < modal.indexOf('id="topDefaultersHeaderTotal"'),
    'label left, amount right');
  const strip = rule('.td-balance-strip');
  assert.match(strip, /display:\s*flex/);
  assert.match(strip, /justify-content:\s*space-between/);
  const amount = rule('.td-balance-amount');
  assert.match(amount, /white-space:\s*nowrap/);
  assert.match(amount, /flex-shrink:\s*0/);
  assert.ok(js.includes("headerTotal.textContent = `PKR ${metrics.headerTotalDues.toLocaleString('en-PK')} · ${t('dash_today_dues_count', null, { count: metrics.totalDefaultersCount })}`"),
    'writer sets amount + account count, label is the strip element (batch8)');
});

test('mobile fix 4: KPI values nowrap with clamp size and tabular numbers', () => {
  const kpi = rule('.defaulter-kpi-value');
  assert.match(kpi, /white-space:\s*nowrap/);
  assert.match(kpi, /font-size:\s*clamp\(17px,\s*4\.8vw,\s*22px\)/);
  assert.match(kpi, /font-variant-numeric:\s*tabular-nums/);
});

test('mobile fix: new CSS and chart markup add no raw hex', () => {
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(chart), 'chart markup has no hex');
  for (const sel of ['.td-bar-head', '.td-bar-name', '.td-bar-amount', '.td-balance-strip',
    '.td-balance-amount', '.td-chart-card', '.td-chart-badge']) {
    assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(rule(sel)), `${sel} must use tokens only`);
  }
});
