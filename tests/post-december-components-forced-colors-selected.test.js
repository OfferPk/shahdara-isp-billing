// Post-December components forced-colors selected-state tail.
// Census first: this sheet carries ten colour-only selected
// rules (green fill / tinted bg is the whole signal) but only
// two forced-colors Highlight rings (pressed ds-chip and
// roster pill). When the OS forces its palette the fills are
// overridden away and the chosen chip/tab/pill reads exactly
// like the rest. One grouped ring inside the existing G31d
// forced-colors block covers all ten; no new @media block,
// no hex/token/weight, normal light/dark themes untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const css = strip(read('components.css'));
const count = (re) => (css.match(re) || []).length;

const SELECTED = [
  '.ds-segmented__button[aria-selected="true"]',
  '.field-mode-toggle-btn.is-active',
  '.field-mode-zone-chip.is-active',
  '.field-mode-customer-btn.is-selected',
  '.field-mode-waada-chip.is-active',
  '.qc-remwaada-chip.is-active',
  '.qc-shop-chip.is-active',
  '.expense-source-chip.is-active',
  '.ticket-preset-btn.ticket-preset-active',
  '.shift-weekday-pill.is-on',
];

test('forced-colors: every colour-only selected rule takes the Highlight ring', () => {
  const blocks = [...css.matchAll(/@media \(forced-colors: active\) \{([\s\S]*?)\n\}/g)]
    .map((m) => m[1]).join('\n');
  for (const sel of SELECTED) {
    assert.ok(blocks.includes(sel), sel + ' missing from forced-colors blocks');
  }
  // The ten ride one grouped declaration, beside the two
  // pre-existing pressed rings (ds-chip, roster pill).
  assert.equal(count(/outline: 2px solid Highlight;/g), 3);
  assert.match(blocks, /\.shift-weekday-pill\.is-on \{\s*outline: 2px solid Highlight; outline-offset: 1px;\s*\}/);
});

test('forced-colors: census — no new media block, hex stays zero', () => {
  assert.equal(count(/@media \(forced-colors: active\)/g), 2);
  assert.equal(count(/#[0-9a-fA-F]{3,8}\b/g), 0);
  // Selected base rules keep their normal-theme fills.
  assert.match(css, /\.field-mode-toggle-btn\.is-active \{\s*background: var\(--green\);/);
  assert.match(css, /\.shift-weekday-pill\.is-on \{ background: var\(--color-success\);/);
  assert.match(css, /\.ds-segmented__button\[aria-selected="true"\] \{\s*border-color: var\(--ds-brand\);/);
});
