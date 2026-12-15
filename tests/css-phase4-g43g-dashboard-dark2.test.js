// CSS Phase 4 G43g — dashboard dark tail 2.
// Foreground text on non-flipping status tokens that dark-contrast
// section 8 does not cover (emerald-dark, brand-600, overdue) sat
// unreadable on the dark card, the info pill kept its light pair,
// and white sat on the flipped bright green active tab. Dark twins
// ride flipping tokens; light rules untouched. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const css = strip(read('dashboard.css'));
const tokens = strip(read('tokens.css'));
const defined = new Set([...tokens.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));

test('G43g: active charts tab takes surface text on flipped green in dark', () => {
  assert.ok(css.includes('[data-theme="dark"] .dashboard-charts-tab-button.is-active { color: var(--surface); }'));
  assert.ok(css.includes('.dashboard-charts-tab-button.is-active'));
});

test('G43g: emerald-dark foregrounds flip to ds-success in dark', () => {
  assert.ok(css.includes('[data-theme="dark"] .acquisition-roi-footer-rev { color: var(--ds-success); }'));
  assert.ok(css.includes('[data-theme="dark"] .dash-cell-emerald { color: var(--ds-success); }'));
});

test('G43g: brand-600 foregrounds flip to green in dark', () => {
  for (const sel of ['.acquisition-roi-empty-icon', '.staff-perf-kpi-val.highlight',
    '.collector-rank-tag', '.collector-role-badge.counter-till']) {
    assert.ok(css.includes(`[data-theme="dark"] ${sel} { color: var(--green); }`), sel);
  }
});

test('G43g: overdue drop action and info pill ride flipping pairs in dark', () => {
  assert.ok(css.includes('[data-theme="dark"] .fs-action-drop { color: var(--ds-danger); }'));
  assert.ok(css.includes('[data-theme="dark"] .dash-pill-info { background: var(--color-info-bg); color: var(--color-info-strong); }'));
});

test('G43g: tokens used stay defined and no new hex enters dashboard.css', () => {
  for (const t of ['--surface', '--ds-success', '--green', '--ds-danger',
    '--color-info-bg', '--color-info-strong']) {
    assert.ok(defined.has(t), `${t} must stay defined`);
  }
  const distinct = new Set((css.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || [])
    .map((h) => h.toLowerCase()));
  assert.deepEqual([...distinct].sort(), []); // G13k2: print ink respelled rgb()/black, dashboard hex census zero
});
