import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const index = read('index.html');
test('slot2 0840: QA ltv-kpi-val inline colours are flipping tokens, no hex (98 spans)', () => {
  assert.equal((index.match(/ltv-kpi-val" style="color: #/g) || []).length, 0);
  assert.equal((index.match(/ltv-kpi-val" style="color: var\(--ds-success\)/g) || []).length, 61);
  assert.equal((index.match(/ltv-kpi-val" style="color: var\(--green\)/g) || []).length, 5);
  assert.equal((index.match(/ltv-kpi-val" style="color: var\(--color-info-strong\)/g) || []).length, 20);
  assert.equal((index.match(/ltv-kpi-val" style="color: var\(--ds-warning\)/g) || []).length, 5);
  assert.equal((index.match(/ltv-kpi-val" style="color: var\(--qc-purple-text\)/g) || []).length, 6);
  assert.equal((index.match(/ltv-kpi-val" style="color: var\(--ds-danger-strong\)/g) || []).length, 1);
});
test('slot2 0840: QA JS KPI style.color uses ds-success token', () => {
  for (const f of ['dashboard-bfd.js','dashboard-micro-otdr.js','dashboard-mpls-te.js']) {
    assert.ok(read(f).includes("style.color = 'var(--ds-success)'"), f);
    assert.ok(!read(f).includes("style.color = '#10b981'"), f);
  }
});
test('slot2 0840: Daily Closing KPI values use tokens (light Net Cash card untouched)', () => {
  for (const [id,tok] of [['dcKpiTotal','--green'],['dcKpiCash','--ds-success'],['dcKpiDigital','--color-info-strong'],['dcKpiExpenses','--ds-danger'],['dcKpiNetBalance','--muted']]) {
    assert.ok(index.includes(`id="${id}" class="mom-kpi-value" style="color: var(${tok});"`), id);
  }
  assert.ok(index.includes('id="dcKpiNetCash" class="mom-kpi-value" style="color: #0e5b4d;"'));
});
test('slot2 0840: Daily Closing headings + JS table rows use tokens, print untouched', () => {
  assert.ok(index.includes('color: var(--green);">🏪'));
  assert.ok(index.includes('color: var(--ds-danger);">📋'));
  const dc = read('dashboard-daily-closing.js');
  const tail = dc.split('kpiNetCashEl.style.color')[1];
  assert.ok(!/color: #(64748b|b91c1c|0e5b4d|475569)/.test(tail));
  assert.ok(tail.includes('color: var(--muted);'));
  assert.ok(tail.includes('color: var(--ds-danger);'));
  assert.ok(dc.includes('.header-logo { font-size: 20px; font-weight: 800; color: #0e5b4d;'));
});
test('slot2 0840: bottom nav slider anchor is physical left (RTL highlight on active tab)', () => {
  const nav = read('nav.css');
  const seg = nav.slice(nav.indexOf('.nav-slider-indicator {'), nav.indexOf('.nav-slider-indicator {') + 200);
  assert.ok(seg.includes('left: 0;'));
  assert.ok(!seg.includes('inset-inline-start'));
});
test('slot2 0840: payment reminder textarea font floor 16px (no iPhone zoom)', () => {
  assert.ok(read('styles.css').includes('.reminder-textarea {\n  width: 100%;'));
  assert.ok(/\.reminder-textarea \{[^}]*font: 500 16px\/1\.5/.test(read('styles.css')));
});
