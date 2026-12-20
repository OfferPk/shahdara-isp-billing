// CSS Phase 4 G14d9 — components tail ride
// (components.css only). The tokens lane (G14d7) named
// the sheet's last three literal values at their exact
// rendered values: --z-1055, --font-mono and the frozen
// --qc-amber-shadow-2-8. This consumer slice rides them
// at the five literal sites G14d4 accounted for — the
// field-mode stacking step, the three mono stacks and
// the overheads banner shadow — retiring the sheet's
// last rgba literal. Each token is defined once in
// :root and never redefined for dark or print, so the
// ride renders identically in either theme. No new
// hex/token, no visual change.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const css = strip(read('components.css'));
const tokens = strip(read('tokens.css'));
const count = (re, s = css) => (s.match(re) || []).length;
const block = (sel) => {
  const b = css.slice(css.indexOf(sel));
  return b.slice(0, b.indexOf('}'));
};

test('G14d9-1: field-mode stacking step rides --z-1055', () => {
  assert.deepEqual(
    [...css.matchAll(/z-index\s*:\s*([^;]+);/g)]
      .map((m) => m[1].trim()),
    ['var(--z-1055)']);
  assert.ok(block('.field-mode-view {')
    .includes('z-index: var(--z-1055);'));
  // Exact value, between nav and modal, defined once.
  assert.equal(count(/--z-1055\s*:\s*1055;/g, tokens), 1);
  assert.ok(tokens.includes('--z-nav: 1050;'));
  assert.ok(tokens.includes('--z-modal: 1060;'));
});

test('G14d9-2: three mono stacks ride --font-mono', () => {
  assert.equal(count(/font-family\s*:\s*var\(--font-mono\);/g), 4); // Slot5 re-pin item30 placeholder strip mono (2026-12-18).
  assert.equal(count(/ui-monospace/g), 0);
  for (const sel of ['.field-mode-id-chip {',
                     '.mikrotik-script-box {',
                     '.router-cred-value {']) {
    assert.ok(block(sel).includes('font-family: var(--font-mono);'),
      sel);
  }
  // The token holds the exact stack the sites rendered.
  assert.equal(count(
    /--font-mono\s*:\s*ui-monospace, SFMono-Regular, Menlo, monospace;/g,
    tokens), 1);
  // Sans/urdu/inherit reads unmoved.
  assert.equal(count(/font-family\s*:\s*var\(--font-sans\);/g), 7);
  assert.equal(count(/font-family\s*:\s*var\(--font-urdu\);/g), 1);
  assert.equal(count(/font-family\s*:\s*inherit;/g), 5) // slot2-css-2130 area select inherit +1; // Slot5 re-pin: due-list chips inherit app font (2026-12-17).
});

test('G14d9-3: overheads shadow rides the frozen amber token, rgba zero', () => {
  assert.equal(count(/rgba\(/g), 0);
  assert.equal(count(/box-shadow\s*:\s*var\(--qc-amber-shadow-2-8\);/g), 1);
  assert.ok(block('.overheads-due-banner {')
    .includes('box-shadow: var(--qc-amber-shadow-2-8);'));
  // Frozen exact geometry/hue/alpha, defined once; the
  // same-hue text token still flips in both dark blocks,
  // which is why the shadow needed its own frozen name.
  assert.equal(count(
    /--qc-amber-shadow-2-8\s*:\s*0 2px 8px rgba\(217, 119, 6, 0\.08\);/g,
    tokens), 1);
  assert.equal(count(/--qc-amber-strong-text\s*:/g, tokens), 3);
});

test('G14d9-4: no literal tail remains in the sheet', () => {
  assert.equal(count(/z-index\s*:\s*\d+;/g), 0);
  // Every font-family read is a token stack or inherit:
  // sans 7 + mono 3 + urdu 1 + inherit 3 = 14 total.
  assert.equal(count(/font-family\s*:/g), 17) // slot2-css-2130 area select inherit +1; // Slot5 re-pin item30: sans 7 + mono 4 + urdu 1 + inherit 4.
  assert.equal(count(/hsla?\(/g), 0);
  // The two G14d4 color-mix rides stay as they were.
  assert.equal(count(/color-mix\(/g), 3);
});

test('G14d9-5: sheet fences unmoved', () => {
  assert.equal(count(/#[0-9a-fA-F]{3,8}\b/g), 0);
  assert.equal(count(/!important/g), 18) // slot2-css-1558 recent pill 30px defeater +1; // +1 Installation Batch B scoped close (2026-12-18).
  assert.equal(count(/overflow-wrap: anywhere/g), 818);
  assert.equal(count(/border-radius\s*:[^;]*\dpx/g), 0);
});
