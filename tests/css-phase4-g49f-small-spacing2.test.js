// CSS Phase 4 G49f — small spacing tail 2. G49a tokenized the
// exact-scale padding, margin, gap and radius literals; this
// slice takes the remaining exact-scale position offsets, calc
// addends, negative margins and the toast translate, all
// value-identical. Off-scale values, the radius with no token,
// and var() fallbacks stay literal. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const SMALL = ['bulk-collect.css', 'customer-import.css', 'dark-contrast.css',
  'field-view.css', 'new-customer-tag.css', 'payments-inbox.css',
  'payments-list.css', 'profile-ui.css', 'screen-router.css', 'ui-feedback.css'];
const SPACE = new Set(['4', '8', '10', '12', '16', '20', '24', '28', '32']);

test('G49f: no exact-scale spacing or offset literal remains in the small lane', () => {
  const decl = /(?<![a-z-])(padding|margin|gap|row-gap|column-gap|inset|top|right|bottom|left|translate)(?:-(?:top|right|bottom|left|inline|block)(?:-(?:start|end))?)?\s*:\s*([^;{}]+)/g;
  for (const f of SMALL) {
    const css = strip(read(f));
    for (const m of css.matchAll(decl)) {
      // Literals inside var()/env() fallbacks are not spacing values.
      const outside = m[2].replace(/(?:var|env)\([^)]*\)/g, '');
      for (const px of outside.matchAll(/(?<![\w.-])-?(\d+)px\b/g)) {
        assert.ok(!SPACE.has(px[1]), `${f}: ${m[1]} exact literal ${px[0]} in "${m[2].trim()}"`);
      }
    }
  }
});

test('G49f: search icons and sticky bars ride tokens', () => {
  // Item31: bulk-collect search icon is logical inset-inline-start now
  // (Urdu RTL mirror), same token value; new-customer-tag still physical.
  const bulk = strip(read('bulk-collect.css'));
  assert.ok(bulk.includes('inset-inline-start: var(--space-3);'), 'bulk-collect.css');
  assert.ok(bulk.includes('bottom: calc(-1 * var(--space-4));'), 'bulk-collect.css');
  const nct = strip(read('new-customer-tag.css'));
  assert.ok(nct.includes('left: var(--space-3);'), 'new-customer-tag.css');
  assert.ok(nct.includes('bottom: calc(-1 * var(--space-4));'), 'new-customer-tag.css');
});

test('G49f: profile sticky save offsets ride tokens', () => {
  const css = strip(read('profile-ui.css'));
  assert.ok(css.includes('left: var(--space-3); right: var(--space-3);'));
  assert.equal(css.split('calc(var(--bottom-nav-height, 60px) + var(--space-2))').length - 1, 2);
});

test('G49f: toast offsets, translate and negative margins ride tokens', () => {
  const css = strip(read('ui-feedback.css'));
  assert.ok(css.includes('calc(var(--bottom-nav-height, 64px) + var(--space-3) + env(safe-area-inset-bottom, 0px))'));
  assert.ok(css.includes('bottom: calc(var(--space-6) + env(safe-area-inset-bottom, 0px))'));
  assert.ok(css.includes('top: calc(var(--space-2) + env(safe-area-inset-top, 0px))'));
  assert.ok(css.includes('top: calc(var(--space-4) + env(safe-area-inset-top, 0px))'));
  assert.ok(css.includes('right: calc(var(--space-4) + env(safe-area-inset-right, 0px))'));
  assert.ok(css.includes('translate: 0 calc(-1 * var(--space-2));'));
  assert.ok(css.includes('margin: calc(-1 * var(--space-1)) 0 var(--space-0-5);')); // G13i7: 2px rides the half-step token, same value
  assert.ok(css.includes('margin: var(--space-3) calc(-1 * var(--space-1)) 0;'));
});

test('G49f: off-scale values and fallbacks stay literal', () => {
  assert.ok(strip(read('payments-inbox.css')).includes('border-radius: var(--radius-16);')); // G13l0: named token, same 16px value
  // G13h4: bulk-collect half-step gap now uses the space token (same value).
  assert.ok(strip(read('bulk-collect.css')).includes('gap: var(--space-1-5);'));
  assert.ok(strip(read('profile-ui.css')).includes('var(--bottom-nav-height, 60px)'));
  assert.ok(strip(read('ui-feedback.css')).includes('var(--bottom-nav-height, 64px)'));
});
