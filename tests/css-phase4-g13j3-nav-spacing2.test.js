// CSS Phase 4 G13j3 — nav spacing tail 2. The gap family rode
// its tokens in G13i9; this slice takes the padding family:
// every literal 1/2/6px inside a padding declaration in
// nav.css now rides its half-step token, value-identical.
// Margin and offset literals stay for the next slice, and
// off-scale padding (5/7/14px) stays literal by design.
// No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const raw = fs.readFileSync(new URL('../nav.css', import.meta.url), 'utf8');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = fs.readFileSync(new URL('../tokens.css', import.meta.url), 'utf8');

function paddingDecls() {
  return [...css.matchAll(/(?<![-\w])padding(?:-[a-z]+)?\s*:\s*([^;{}]+);/g)]
    .map((m) => m[1]);
}

test('G13j3: half-step tokens carry the exact padding values', () => {
  assert.ok(tokens.includes('--space-0-25: 1px;'));
  assert.ok(tokens.includes('--space-0-5: 2px;'));
  assert.ok(tokens.includes('--space-1-5: 6px;'));
});

test('G13j3: no literal 1/2/6px remains inside a padding declaration', () => {
  for (const value of paddingDecls()) {
    const outside = value.replace(/var\([^()]*\)/g, '');
    assert.ok(!/(?<![\d.])(?:1px|2px|6px)(?![\d])/.test(outside), value);
  }
});

test('G13j3: token paddings replace the literals one for one', () => {
  const joined = paddingDecls().join(';');
  assert.equal((joined.match(/var\(--space-1-5\)/g) || []).length, 39);
  assert.equal((joined.match(/var\(--space-0-5\)/g) || []).length, 19);
  assert.equal((joined.match(/var\(--space-0-25\)/g) || []).length, 4);
});

test('G13j3: spacing census drops by the converted paddings', () => {
  const prop = /^\s*(margin|padding|gap|row-gap|column-gap|inset|top|right|bottom|left|margin-[a-z]+|padding-[a-z]+|inset-[a-z-]+|scroll-[a-z-]+|text-indent)\s*:\s*([^;]+);/;
  const scale = new Set([1, 2, 4, 6, 8, 10, 12, 16, 20, 24, 28, 32]);
  let total = 0; let convertible = 0;
  for (const line of css.split('\n')) {
    const m = prop.exec(line);
    if (!m) continue;
    const outside = m[2].replace(/var\([^()]*\)/g, '');
    for (const px of outside.matchAll(/(-?[\d.]+)px/g)) {
      total += 1;
      if (scale.has(Math.abs(Number(px[1])))) convertible += 1;
    }
  }
  // Was 218 spacing px / 89 convertible before this slice;
  // G13k1 then converted the margin/offset family (27 sites).
  assert.equal(total, 41); // G14i9: 8 off-scale gaps ride --nav-gap-3/5/7 // G14i4: pull-bar margin rides --btn-min-h-lg // G14g5: final 31 spacing components ride half steps // G14g3: 24 spacing components ride half steps // G14g0: 24 spacing components ride half steps
  assert.equal(convertible, 0);
});

test('G13j3: off-scale padding stays, CRLF preserved, no new hex', () => {
  for (const keep of ['padding: var(--space-0-25) 5px;', 'padding: var(--space-0-5) 7px;', 'padding: var(--space-1-5) var(--space-3-5);']) { // G14g0 ride
    assert.ok(css.includes(keep), keep);
  }
  assert.equal((raw.match(/\r\n/g) || []).length, 309);
  const hex = new Set([...css.matchAll(/#[0-9a-fA-F]{3,8}\b/g)].map((m) => m[0].toLowerCase()));
  assert.ok(hex.size <= 3, `nav hex census must not grow, got ${hex.size}`);
});
