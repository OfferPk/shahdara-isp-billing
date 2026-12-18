// Slot 4 dashboard light contrast: the dark audits left
// .text-success on emerald because it passes in dark (6.36:1),
// but on the light card it read 2.54:1 — KPI values in the
// sim/ltv/kyc/audit modals. The three fs-action pills paired
// 12px text with its own 15% tint at 1.91-3.09:1 in light
// (scrub also 3.63:1 in dark). Flipping text tokens clear
// 4.5:1 in both themes: ds-success 5.02/9.96, ds-warning
// 4.65/9.18, info-strong 4.59/11.03, ds-success pill
// 4.56/8.45 (light/dark). The drop pill already passed
// (4.78:1 light) and stays untouched. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const css = strip(read('dashboard.css'));

function rule(sel) {
  const i = css.indexOf(sel + ' {');
  assert.ok(i >= 0, sel + ' present');
  return css.slice(i, css.indexOf('}', i));
}

test('slot4: .text-success rides the flipping ds-success token', () => {
  assert.ok(rule('.text-success').includes('color: var(--ds-success) !important;'));
  assert.ok(!css.includes('.text-success { color: var(--color-emerald)'));
});

test('slot4: fs-action pills use flipping text on a 10% tint', () => {
  const rate = rule('.fs-action-rate_limit_50m');
  assert.ok(rate.includes('color-mix(in srgb, var(--td-risk-moderate) 10%, transparent)'));
  assert.ok(rate.includes('color: var(--ds-warning);'));
  const scrub = rule('.fs-action-scrub_redirect');
  assert.ok(scrub.includes('color-mix(in srgb, var(--ds-strip-blue) 10%, transparent)'));
  assert.ok(scrub.includes('color: var(--color-info-strong);'));
  const dscp = rule('.fs-action-dscp_remark');
  assert.ok(dscp.includes('color-mix(in srgb, var(--color-emerald) 10%, transparent)'));
  assert.ok(dscp.includes('color: var(--ds-success);'));
});

test('slot4: drop pill and dark twins unchanged', () => {
  const drop = rule('.fs-action-drop');
  assert.ok(drop.includes('color-mix(in srgb, var(--td-risk-critical) 15%, transparent)'));
  assert.ok(drop.includes('color: var(--color-overdue);'));
  assert.ok(css.includes('[data-theme="dark"] .fs-action-drop { color: var(--ds-danger); }'));
});
