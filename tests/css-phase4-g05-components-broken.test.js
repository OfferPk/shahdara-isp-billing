// G35d re-pin: exact spacing/radius in token form (value-identical); labels at the 12px floor.
// CSS Phase 4 G05 — components broken group (components.css only).
// Five fixes: batch 36-6 (font:inherit killing the dispatch item size),
// batch 37-3a (billing-register wrappers display:contents), batch 37-6
// (shared fieldset base; groove box on the two borderless fieldsets),
// batch 34-2 (tap highlight on a/summary/label), batch 4j-4 (calendar
// picker indicator invisible in dark mode).
// Probe-measured before/after on base dde66c8c (synthetic panel, real
// classes, pattern-fake data): dispatch 16px -> 14px; wrappers
// contents -> flex at 768px with identical child geometry; bare and
// .opc-choice fieldsets 2px groove -> 1px solid token border; tap
// highlight grey -> transparent on a/summary/label; date indicator
// filter none -> invert(1) in dark.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const componentsCss = read('components.css');
const stylesCss = read('styles.css');
const indexHtml = read('index.html');

function ruleBody(css, selector) {
  const i = css.indexOf(selector);
  assert.notEqual(i, -1, `selector present: ${selector}`);
  const open = css.indexOf('{', i);
  const close = css.indexOf('}', open);
  return css.slice(open + 1, close);
}

test('36-6: field-dispatch-item keeps its --text-sm size (no font shorthand reset)', () => {
  const body = ruleBody(componentsCss, '.field-dispatch-item {');
  assert.ok(body.includes('font-size: var(--text-sm);'), 'size token declared');
  assert.ok(body.includes('font-family: inherit;'), 'family inherits only');
  const decls = body.replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(!/(^|[;\s])font\s*:/.test(decls), 'no font: shorthand to reset the size');
});

test('37-3a: billing-register wrappers are real flex boxes, not display:contents', () => {
  assert.ok(
    componentsCss.includes(
      // G13t4 clip83: billing-register actions row gained overflow-wrap anywhere.
      '.billing-register-select-row,\n.billing-register-actions { display: flex; flex-wrap: wrap; gap: var(--space-2-5); align-items: flex-end; overflow-wrap: anywhere; }',
    ),
    'desktop wrappers flex with the parent 10px gap',
  );
  assert.ok(!componentsCss.includes('display: contents'), 'no display:contents left in components.css');
  // The phone layout is untouched: one 2-column grid row each at <=700px.
  assert.ok(
    componentsCss.includes(
      '.billing-register-select-row,\n  .billing-register-actions { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--space-2); width: 100%; }',
    ),
    'phone grid row preserved',
  );
});

test('37-6: shared fieldset base kills the groove box, class rules still win', () => {
  const body = ruleBody(componentsCss, '\nfieldset {');
  assert.ok(body.includes('border: var(--border-width) solid var(--line);'), 'token border, not groove'); // G13z9: width rides exact token
  assert.ok(body.includes('border-radius: var(--radius-md);'), 'shared radius');
  assert.ok(body.includes('padding: var(--space-3);'), 'shared padding');
  assert.ok(body.includes('min-width: 0;'), 'fieldset cannot force overflow');
  assert.ok(!body.includes('display:'), 'no display set: [hidden] fieldsets stay hidden');
  const legend = ruleBody(componentsCss, 'fieldset > legend {');
  assert.ok(legend.includes('font-size: var(--text-sm);'), 'one legend size');
  assert.ok(legend.includes('font-weight: 700;'), 'one legend weight');
  // The two borderless fieldsets the base rescues both exist in markup.
  assert.ok(indexHtml.includes('<fieldset>\n            <legend>Connections (tick at least one)</legend>'),
    'classless Group Billing fieldset present (base styles it)');
  assert.ok(indexHtml.includes('class="opc-choice"'), 'Quick Collect extra-amount fieldset present');
  assert.ok(!ruleBody(stylesCss, '.opc-choice {').includes('border'),
    '.opc-choice itself still declares no border (the base supplies it)');
});

test('34-2: tap highlight transparent on links, summaries and labels too', () => {
  const body = ruleBody(componentsCss, 'a, summary, label {');
  assert.ok(body.includes('-webkit-tap-highlight-color: transparent;'), 'no grey flash');
  // Buttons keep their existing styles.css global rule (unchanged).
  assert.ok(stylesCss.includes('button, [role="button"], .btn {'),
    'button tap-highlight rule untouched in styles.css');
});

test('4j-4: calendar/clock indicator visible in dark mode', () => {
  for (const type of ['date', 'month', 'time', 'datetime-local']) {
    assert.ok(
      componentsCss.includes(`input[type="${type}"]::-webkit-calendar-picker-indicator`),
      `${type} indicator styled`,
    );
    assert.ok(
      componentsCss.includes(`[data-theme="dark"] input[type="${type}"]::-webkit-calendar-picker-indicator`),
      `${type} indicator inverted in dark`,
    );
  }
  const dark = ruleBody(
    componentsCss,
    '[data-theme="dark"] input[type="date"]::-webkit-calendar-picker-indicator,',
  );
  assert.ok(dark.includes('filter: invert(1);'), 'dark glyph inverted to light');
});

test('G05 stays token-only: no hex added to components.css', () => {
  const g05 = componentsCss.slice(componentsCss.indexOf('CSS Phase 4 G05'));
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(g05), 'no hex in the G05 block');
});
