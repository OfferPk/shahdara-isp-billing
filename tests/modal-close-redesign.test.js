// Modal close-button redesign (user-ordered 2026-10-28): every modal, dialog
// and sheet close button is one unmistakable soft-slate circle with an SVG X
// icon, 34px tap target, theme tokens only — so the old white-box-in-
// dark-mode look cannot come back. The channel-remove button in
// nav-wdm-spectrum.js deliberately uses .wdm-remove-btn, not a close class.
// Global close-button sweep (2026-12-06, user decision "Bilkul sahi faisla
// hai"): the design SUPERSEDES the PR #453 red circle ↩ (48px,
// var(--color-overdue)) and the seven documented ✕ exceptions — all seven
// now carry the SVG X (help guide, Bulk Collect, Top Defaulters, Quick
// Collect, Pending Actions, network health, bottom-sheet picker). The
// separate phone close rule is deleted; the shared rule in components.css
// is the one source of truth at every width. The profile section sheet
// is no outlier any more (Connection & Installation strip, user decision
// 2026-12-07 — a 34px soft-slate circle with a 16px SVG X like the rest).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.dirname(fileURLToPath(new URL('../package.json', import.meta.url)));
const read = (rel) => readFileSync(path.join(root, rel), 'utf8');

const CLOSE_CLASSES = [
  'close-button',
  'modal-close-btn',
  'billing-modal-close',
  'modal-close',
  'close-btn',
  'field-tools-close-btn',
  'sheet-close-btn',
];
const CLOSE_CLASS_RE = new RegExp(`class="[^"]*(?:${CLOSE_CLASSES.join('|')})`);
const CLOSE_LABEL_RE = /aria-label="[^"]*[Cc]lose/;
// The inner may be an inline <svg> (static markup), so [^<]* cannot match
// it — capture the whole inner and test for the SVG below.
const BUTTON_RE = /<button\b[^>]*>([\s\S]*?)<\/button>/g;

function closeButtonsIn(source) {
  const found = [];
  for (const m of source.matchAll(BUTTON_RE)) {
    const full = m[0];
    const openTag = full.slice(0, full.indexOf('>') + 1);
    if (CLOSE_CLASS_RE.test(openTag) && CLOSE_LABEL_RE.test(openTag)) {
      const id = (openTag.match(/id="([^"]*)"/) || [])[1] || '';
      found.push({ inner: m[1], id });
    }
  }
  return found;
}
// The unified close is an SVG X icon: an inline <svg> in static markup,
// the dsIcon('X', 16) call in a JS template literal, or the
// data-ds-icon="X" hook (Fast Customer Search close — rendered as SVG at
// runtime by the ds-icon hook).
const hasSvgX = (inner) => inner.includes('<svg') || inner.includes("dsIcon('X'") || inner.includes('data-ds-icon="X"');

test('modal close redesign: one shared soft-slate rule covers every close class', () => {
  const css = read('components.css');
  for (const cls of CLOSE_CLASSES) assert.ok(css.includes(`.${cls}`), `components.css covers .${cls}`);
  const m = css.match(/\.close-button,[\s\S]*?\.sheet-close-btn \{([^}]*)\}/);
  assert.ok(m, 'shared close rule block found in components.css');
  const block = m[1];
  assert.ok(block.includes('background: var(--color-slate-100);'), 'close background uses the soft-slate token');
  assert.ok(block.includes('color: var(--color-slate-700);'), 'close glyph uses the slate-700 token');
  // G13y5: width rides var(--border-width), still exactly 1px.
  assert.ok(block.includes('border: var(--border-width) solid var(--ds-line);'), 'close has the 1px slate-line border');
  assert.ok(block.includes('border-radius: 50%;'), 'close button is a circle');
  assert.ok(block.includes('width: 34px;') && block.includes('height: 34px;'), 'close button is a 34px tap target');
  assert.ok(block.includes('font-size: 16px;'), 'close icon renders at 16px (the SVG is 16x16)');
  assert.ok(!block.includes('var(--color-overdue)'), 'shared rule carries no overdue-red');
});

test('modal close redesign: no separate phone close rule survives', () => {
  const css = read('styles.css');
  assert.ok(!css.includes('border-radius: 12px !important'), 'old 12px square close rule is gone');
  // The global close-button sweep DELETED the ≤640px rule that forced 48px
  // red with !important on every phone and beat the shared rule — the
  // shared rule in components.css is now the one source of truth at every
  // width, so none of its markers may remain.
  assert.ok(!css.includes('Universal 48px x 48px close touch target'), 'phone close rule comment is gone');
  assert.ok(!css.includes('background: var(--color-overdue) !important'), 'no red !important close rule remains');
  assert.ok(!css.includes('min-width: 48px !important'), 'no 48px !important close sizing remains');
});

test('modal close redesign: every dialog close button shows the SVG X', () => {
  const sources = [['index.html', read('index.html')]];
  for (const name of readdirSync(root).filter((f) => f.endsWith('.js'))) {
    sources.push([name, read(name)]);
  }
  let checked = 0;
  for (const [name, source] of sources) {
    for (const { inner, id } of closeButtonsIn(source)) {
      // No exceptions remain: the global close-button sweep converted
      // every documented ✕ close to the SVG X (help guide, Bulk
      // Collect, Top Defaulters, Quick Collect, Pending Actions,
      // network health, bottom-sheet picker), and the profile sheet,
      // Field Mode and Fast Customer Search closes already render the
      // SVG X (inline SVG, or the data-ds-icon="X" hook for Fast
      // Customer Search, which hasSvgX recognises as an SVG X). The
      // old 10-id skip list is deleted — a future bare-glyph close
      // fails here until it is unified or classified.
      checked += 1;
      assert.ok(hasSvgX(inner), `${name}: dialog close button #${id || '?'} must show the SVG X, found ${JSON.stringify(inner.slice(0, 80))}`);
    }
  }
  assert.ok(checked > 100, `expected 100+ dialog close buttons, found ${checked}`);
});

test('modal close redesign: the channel-remove button is not a close button', () => {
  const source = read('nav-wdm-spectrum.js');
  assert.ok(source.includes('class="wdm-remove-btn"'), 'remove button uses .wdm-remove-btn');
  assert.ok(!source.includes('class="close-button"'), 'no .close-button left in nav-wdm-spectrum.js');
});
