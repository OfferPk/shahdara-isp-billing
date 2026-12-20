// CSS Phase 4 G14d4 — components tail (components.css
// only). The sheet's last three rgba literals, its sole
// literal z-index and its three mono font stacks are
// accounted for site by site. Two rgba sites ride exact
// color-mix (black at 35 percent and white at 85 percent
// over transparent compute to the identical sRGB alpha
// colours); the overheads amber shadow stays rgba because
// its only same-hue token flips in dark mode, so riding it
// would change the dark shadow. The z step sits between
// the nav and modal tokens with no exact token of its
// own, and no mono font token exists to ride. No new
// hex/token, no visual change.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const css = strip(read('components.css'));
const tokens = strip(read('tokens.css'));
const count = (re, s = css) => (s.match(re) || []).length;

test('G14d4-1: two rgba sites ride exact color-mix', () => {
  assert.ok(css.includes(
    '.jc-swatch { width: 20px; height: 20px; ' +
    'border-radius: var(--radius-6); ' +
    'border: var(--border-width) solid var(--line); ' +
    'box-shadow: inset 0 0 0 1px ' +
    'color-mix(in srgb, black 35%, transparent); }'));
  assert.ok(css.includes(
    '.qr-scanner-frame { position: absolute; inset: 12%; ' +
    'border: var(--border-width-3) solid ' +
    'color-mix(in srgb, white 85%, transparent);'));
  assert.equal(count(/color-mix\(in srgb, black 35%, transparent\)/g), 1);
  assert.equal(count(/color-mix\(in srgb, white 85%, transparent\)/g), 1);
  // Plus the pre-existing success ring: three mixes total.
  assert.equal(count(/color-mix\(/g), 3);
});

test('G14d4-2: the one remaining rgba is the overheads shadow', () => {
  // G14d9 re-pin: the frozen --qc-amber-shadow-2-8 token
  // (named G14d7) is now ridden, so no rgba remains.
  assert.equal(count(/rgba\(/g), 0);
  assert.ok(css.includes(
    'box-shadow: var(--qc-amber-shadow-2-8);'));
  // Its same-hue token is redefined for dark, so it is not
  // a frozen exact ride: root plus both dark blocks.
  assert.equal(
    count(/--qc-amber-strong-text\s*:/g, tokens), 3);
});

test('G14d4-3: sole literal z sits between nav and modal', () => {
  assert.deepEqual(
    [...css.matchAll(/z-index\s*:\s*([^;]+);/g)]
      .map((m) => m[1].trim()),
    // G14d9 re-pin: the site rides --z-1055 (named G14d7).
    ['var(--z-1055)']);
  const fieldMode = css.slice(css.indexOf('.field-mode-view {'));
  assert.ok(fieldMode.slice(0, fieldMode.indexOf('}'))
    .includes('z-index: var(--z-1055);'));
  // Field mode covers the bottom nav but stays under
  // modals; no exact step token existed for it yet.
  // G14d7 re-pin: the tokens lane named --z-1055 at the
  // exact value; the literal site rides it next slice.
  assert.ok(tokens.includes('--z-nav: 1050;'));
  assert.ok(tokens.includes('--z-modal: 1060;'));
  assert.equal(count(/--z-1055\s*:/g, tokens), 1);
});

test('G14d4-4: three mono stacks, exact and accounted for', () => {
  // G14d9 re-pin: the three sites ride --font-mono
  // (named G14d7 at the exact stack).
  const stack = 'font-family: var(--font-mono);';
  assert.equal(count(new RegExp(
    stack.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')), 4); // Slot5 re-pin item30 placeholder strip mono (2026-12-18).
  for (const sel of ['.field-mode-id-chip {',
                     '.mikrotik-script-box {',
                     '.router-cred-value {']) {
    const block = css.slice(css.indexOf(sel));
    assert.ok(block.slice(0, block.indexOf('}')).includes(stack),
      sel);
  }
  // No mono token to ride yet; sans/urdu reads unmoved.
  // G14d7 re-pin: the tokens lane named --font-mono at
  // the exact stack; these sites ride it next slice.
  assert.equal(count(/--font-mono\s*:/g, tokens), 1);
  assert.equal(count(/font-family\s*:\s*var\(--font-sans\);/g), 7);
  assert.equal(count(/font-family\s*:\s*var\(--font-urdu\);/g), 1);
});

test('G14d4-5: sheet fences unmoved', () => {
  assert.equal(count(/#[0-9a-fA-F]{3,8}\b/g), 0);
  assert.equal(count(/!important/g), 18) // slot2-css-1558 recent pill 30px defeater +1; // +1 Installation Batch B scoped close (2026-12-18).
  assert.equal(count(/overflow-wrap: anywhere/g), 818);
  assert.equal(count(/border-radius\s*:[^;]*\dpx/g), 0);
});
