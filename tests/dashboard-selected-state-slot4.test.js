// Slot 4 dashboard selected-state visibility: census of every
// selected class the dashboard scripts toggle (is-active in
// dashboard.js / dashboard-charts.js, active in
// dashboard-worklists.js). Two families were invisible: the
// projection preset buttons toggle is-active + aria-pressed
// (dashboard.js applyPreset) but no rule styled
// .sim-preset-btn.is-active, so the chosen scenario rendered
// identical to the unchosen ones in both themes; and the
// worklist tab's active state rode background + shadow only,
// which forced-colors strips (G31f covers charts tab, hisaab
// toggle, chart range and heatmap, not this family).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = read('dashboard.css').replace(/\/\*[\s\S]*?\*\//g, '');
const js = read('dashboard.js');

test('slot4: the preset toggle the script flips now has a visual rule', () => {
  // The script really toggles this class on the preset buttons.
  assert.ok(js.includes("btn.classList.toggle('is-active', isActive)"),
    'applyPreset toggles is-active');
  assert.ok(js.includes("btn.setAttribute('aria-pressed'"),
    'aria-pressed already carried the state for AT');
  const rule = '.sim-preset-btn.is-active {\n' +
    '  background: var(--green);\n' +
    '  color: var(--surface);\n' +
    '  border-color: var(--green);\n' +
    '  font-weight: 700;\n}';
  assert.ok(css.includes(rule), 'light active pair (7.99:1)');
  const dark = '[data-theme="dark"] .sim-preset-btn.is-active {\n' +
    '  background: var(--color-emerald);\n' +
    '  color: var(--color-neutral-900);\n' +
    '  border-color: var(--color-emerald);\n}';
  assert.ok(css.includes(dark), 'dark active pair (5.67:1)');
});

test('slot4: both families keep a forced-colors edge', () => {
  const rule = '@media (forced-colors: active) {\n' +
    '  .sim-preset-btn.is-active,\n' +
    '  .worklist-tab-btn.active {\n' +
    '    outline: var(--border-width-2) solid Highlight;\n' +
    '    outline-offset: var(--space-0-25);\n  }\n}';
  assert.ok(css.includes(rule), 'Highlight outline, G31f pattern');
  // The families G31f already covered stay covered exactly once.
  assert.equal((css.match(/\.worklist-tab-btn\.active \{/g) || []).length, 3,
    'base + dark twin + forced outline only');
});

test('slot4: tail is flag/hex/weight-800 free, exceptions untouched', () => {
  const tail = css.slice(css.indexOf('.sim-preset-btn.is-active {'));
  assert.ok(!tail.includes('!important'), 'no flagged declaration');
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(tail), 'token colours only');
  assert.ok(!tail.includes('800'), 'weight-800 stays locked');
  assert.ok(!tail.includes('.modal-close-btn'), '34px close untouched');
});
