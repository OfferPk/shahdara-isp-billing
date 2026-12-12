// CSS Phase 4 G18 — simulator forms (styles.css only).
// Fixes: 40-3, 41-1, 41-3, 42-1 form-control. Nine classes used
// across simulator/migration screens had zero CSS rules anywhere:
// form-select, fdt-input, sim-control-group, sim-val-pill,
// sim-controls-grid, mig-form-row, form-row-two, mig-field-card,
// form-control. One pass gives them shared geometry from defined
// tokens only (no undefined-token references, no new hex).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const stylesCss = read('styles.css');
const indexHtml = read('index.html');

const G18_CLASSES = [
  'form-select', 'fdt-input', 'sim-control-group', 'sim-val-pill',
  'sim-controls-grid', 'mig-form-row', 'form-row-two',
  'mig-field-card', 'form-control',
];

// The G18 block is the appended section; scope assertions to it so
// unrelated rules elsewhere cannot satisfy them by accident.
const blockStart = stylesCss.indexOf('CSS Phase 4 G18');
assert.ok(blockStart > 0, 'G18 block present in styles.css');
const block = stylesCss.slice(blockStart);

test('G18: every simulator-form class now has a rule in styles.css', () => {
  for (const cls of G18_CLASSES) {
    assert.ok(
      new RegExp(`\\.${cls}\\b`).test(block),
      `.${cls} has a rule in the G18 block`,
    );
    // Census guard: the class is still used in markup, so the rule
    // is styling real elements, not dead CSS.
    assert.ok(
      new RegExp(`class="[^"]*\\b${cls}\\b`).test(indexHtml),
      `.${cls} still used in index.html`,
    );
  }
});

test('G18: shared input geometry keeps 44px floor and 16px font', () => {
  const rule = block.match(/\.form-select, \.fdt-input, \.form-control \{([^}]*)\}/);
  assert.ok(rule, 'shared input rule present');
  assert.match(rule[1], /min-height: 44px/);
  assert.match(rule[1], /font-size: 16px/);
  assert.match(rule[1], /width: 100%/);
  assert.match(rule[1], /border: 1px solid var\(--ds-input-border\)/);
  assert.match(rule[1], /background: var\(--ds-card\)/);
});

test('G18: focus state uses defined brand tokens', () => {
  assert.match(block, /\.form-select:focus, \.fdt-input:focus, \.form-control:focus \{/);
  assert.match(block, /border-color: var\(--ds-brand\)/);
  assert.match(block, /box-shadow: 0 0 0 3px var\(--ds-focus-ring\)/);
});

test('G18: controls grid and control-group label stack', () => {
  assert.match(block, /\.sim-controls-grid \{\s*display: grid;/);
  assert.match(block, /\.sim-control-group \{\s*display: flex;\s*flex-direction: column;/);
  assert.match(block, /\.sim-control-group > label \{/);
  assert.match(block, /color: var\(--ds-label\)/);
});

test('G18: value pill is a tabular chip on brand-soft', () => {
  const rule = block.match(/\.sim-val-pill \{([^}]*)\}/);
  assert.ok(rule, 'sim-val-pill rule present');
  assert.match(rule[1], /background: var\(--ds-brand-soft\)/);
  assert.match(rule[1], /border-radius: var\(--radius-pill\)/);
  assert.match(rule[1], /font-variant-numeric: tabular-nums/);
});

test('G18: migration rows and two-column form row stack on small screens', () => {
  assert.match(block, /\.mig-field-card \{/);
  assert.match(block, /\.mig-form-row \{\s*display: flex;\s*flex-direction: column;/);
  assert.match(block, /\.form-row-two \{\s*display: grid;\s*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/);
  assert.match(
    block,
    /@media \(max-width: 640px\) \{\s*\.form-row-two \{ grid-template-columns: minmax\(0, 1fr\); \}/,
  );
});

test('G18: block adds no hex and no undefined-token references', () => {
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(block), 'no hex literals in G18 block');
  for (const tok of ['--bg-card', '--bg-surface', '--border', '--bg)']) {
    assert.ok(!block.includes(`var(${tok}`), `no var(${tok} in G18 block`);
  }
});
